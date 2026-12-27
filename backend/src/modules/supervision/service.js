
import { TABLES } from '../../config/schema.js';
import { getSupabaseClient, testerConnexion } from '../../config/supabase.js';
import { createHttpError } from '../../utils/httpError.js';
import { creerNotification } from '../../services/notifications.js';
import { envoyerToutesConvocations } from '../convocations/service.js';

const JOBS = [
  'rappels-echeance',
  'envoi-convocations',
  'levee-embargo'
];

export async function lireSupervision(supabaseClient) {
  const db = supabaseClient || getSupabaseClient();

  const [jobs, audits, health] = await Promise.all([
    db.from(TABLES.SYSTEM_JOBS_LOG)
      .select('*')
      .order('executed_at', { ascending: false })
      .limit(50),

    db.from(TABLES.AUDIT_LOGS)
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50),

    testerConnexion()
  ]);

  if (jobs.error || audits.error) {
    throw createHttpError(
      500,
      'Impossible de charger les journaux de supervision.'
    );
  }

  return {
    api: { ok: true },
    supabase: health,
    jobs: jobs.data || [],
    audits: audits.data || [],
    jobsDisponibles: JOBS
  };
}

async function executeJob(nom, db, userId) {
  if (nom === 'rappels-echeance') {
    const { data: pending, error } = await db
      .from(TABLES.JURY_MEMBER)
      .select('these_id,membre_id,nom_complet,these:these_id(titre,soutenance:soutenance(date_soutenance))')
      .eq('qualite', 'RAPPORTEUR')
      .eq('rapport_statut', 'EN_ATTENTE');

    if (error) {
      throw new Error('Lecture des rapports en attente impossible.');
    }

    let sent = 0;

    for (const row of pending || []) {
      if (!row.membre_id) continue;

      await creerNotification({
        userId: row.membre_id,
        theseId: row.these_id,
        titre: 'Rappel : rapport d’expertise attendu',
        message: `Merci de déposer votre rapport pour la thèse « ${row.these?.titre || ''} ».`,
        type: 'warning',
        lien: '/jury/theses'
      }, db);

      sent++;
    }

    return `${sent} rappel(s) de rapport créé(s).`;
  }

  if (nom === 'envoi-convocations') {
    const { data: pending, error } = await db
      .from(TABLES.CONVOCATION)
      .select('soutenance_id')
      .in('statut_envoi', ['A_ENVOYER', 'ECHEC']);

    if (error) {
      throw new Error('Lecture des convocations en attente impossible.');
    }

    const ids = [
      ...new Set((pending || []).map(x => x.soutenance_id))
    ];

    let total = 0;
    let failed = 0;

    for (const id of ids) {
      const result = await envoyerToutesConvocations(
        id,
        userId,
        null,
        db
      );

      total += result.envoyees;
      failed += result.echecs;
    }

    return `${total} convocation(s) envoyée(s), ${failed} échec(s).`;
  }

  if (nom === 'levee-embargo') {
    const today = new Date().toISOString().slice(0, 10);

    const { data, error } = await db
      .from(TABLES.MANUSCRIT)
      .update({
        embargo: 'aucun',
        date_fin_embargo: null
      })
      .neq('embargo', 'aucun')
      .lte('date_fin_embargo', today)
      .select('id');

    if (error) {
      throw new Error('Levée des embargos impossible.');
    }

    return `${data?.length || 0} embargo(s) levé(s).`;
  }

  throw createHttpError(400, 'Tâche inconnue.');
}

export async function lancerJob(nom, userId, supabaseClient) {
  if (!JOBS.includes(nom)) {
    throw createHttpError(400, 'Tâche inconnue.');
  }

  const db = supabaseClient || getSupabaseClient();
  const started = Date.now();

  const { data: log, error: logErr } = await db
    .from(TABLES.SYSTEM_JOBS_LOG)
    .insert({
      nom_job: nom,
      statut: 'en_cours',
      duree_ms: 0,
      details: 'Exécution manuelle demandée.'
    })
    .select('*')
    .single();

  if (logErr) {
    throw createHttpError(
      500,
      'Impossible de créer le journal de tâche.'
    );
  }

  let statut = 'succes';
  let details = '';

  try {
    details = await executeJob(nom, db, userId);
  } catch (e) {
    statut = 'echec';
    details = e.message;
  }

  const duration = Date.now() - started;

  const { data: updated, error } = await db
    .from(TABLES.SYSTEM_JOBS_LOG)
    .update({
      statut,
      duree_ms: duration,
      details
    })
    .eq('id', log.id)
    .select('*')
    .single();

  if (error) {
    throw createHttpError(
      500,
      'Tâche exécutée mais journal non mis à jour.'
    );
  }

  if (statut === 'echec') {
    throw Object.assign(createHttpError(502, details), {
      job: updated
    });
  }

  return updated;
}
