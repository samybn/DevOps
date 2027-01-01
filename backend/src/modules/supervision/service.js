import { TABLES } from '../../config/schema.js';
import { getSupabaseClient, testerConnexion } from '../../config/supabase.js';
import { createHttpError } from '../../utils/httpError.js';
import { creerNotification } from '../../services/notifications.js';
import { getRegleJuryActive } from '../../services/reglesJury.js';
import { envoyerToutesConvocations } from '../convocations/service.js';

const JOBS = ['rappels-echeance', 'envoi-convocations', 'levee-embargo'];
const TITRE_RAPPEL_RAPPORT = 'Rappel : rapport d’expertise attendu';
const FENETRE_ANTI_DOUBLON_MS = 7 * 24 * 60 * 60 * 1000; // 7 jours
const JOUR_MS = 24 * 60 * 60 * 1000;

export const JOBS_DISPONIBLES = Object.freeze([...JOBS]);

function rapportEstARelancer(row, delaiJours, nowMs) {
    const soutenanceRaw = row.these?.soutenance;
    const soutenance = Array.isArray(soutenanceRaw) ? soutenanceRaw[0] : soutenanceRaw;

    if (soutenance?.date_soutenance) {
        const dateSoutenanceMs = Date.parse(soutenance.date_soutenance);
        if (!Number.isNaN(dateSoutenanceMs)) {
            const joursRestants = (dateSoutenanceMs - nowMs) / JOUR_MS;
            return joursRestants <= delaiJours;
        }
    }

    if (row.created_at) {
        const createdMs = Date.parse(row.created_at);
        if (!Number.isNaN(createdMs)) {
            const joursDepuisAffectation = (nowMs - createdMs) / JOUR_MS;
            return joursDepuisAffectation >= delaiJours;
        }
    }

    return false;
}

export async function lireSupervision(supabaseClient) {
    const db = supabaseClient || getSupabaseClient();

    const [jobs, audits, health] = await Promise.all([
        db
            .from(TABLES.SYSTEM_JOBS_LOG)
            .select('*')
            .order('executed_at', { ascending: false })
            .limit(50),
        db
            .from(TABLES.AUDIT_LOGS)
            .select('*')
            .order('created_at', { ascending: false })
            .limit(50),
        testerConnexion(),
    ]);

    if (jobs.error || audits.error) {
        throw createHttpError(500, 'Impossible de charger les journaux de supervision.');
    }

    return {
        api: { ok: true },
        supabase: health,
        jobs: jobs.data || [],
        audits: audits.data || [],
        jobsDisponibles: JOBS,
    };
}

async function executeJob(nom, db, userId, { ipAddress = null, now = new Date() } = {}) {
    if (nom === 'rappels-echeance') {
        const [regle, pendingRes, recentesRes] = await Promise.all([
            getRegleJuryActive(db),
            db
                .from(TABLES.JURY_MEMBER)
                .select(
                    'these_id,membre_id,nom_complet,created_at,these:these_id(titre,soutenance:soutenance(date_soutenance))'
                )
                .eq('qualite', 'RAPPORTEUR')
                .eq('rapport_statut', 'EN_ATTENTE'),
            db
                .from(TABLES.NOTIFICATION)
                .select('user_id,these_id,titre,created_at')
                .eq('titre', TITRE_RAPPEL_RAPPORT),
        ]);

        if (pendingRes.error) {
            throw new Error('Lecture des rapports en attente impossible.');
        }

        const nowMs = now.getTime();
        const delaiJours = Number(regle?.delai_rapports_jours) || 30;
        const dejaNotifies = new Set(
            (recentesRes.data || [])
                .filter((n) => {
                    const createdMs = Date.parse(n.created_at);
                    return Number.isNaN(createdMs) || nowMs - createdMs < FENETRE_ANTI_DOUBLON_MS;
                })
                .map((n) => `${n.user_id}::${n.these_id}`)
        );

        let sent = 0;
        let ignores = 0;

        for (const row of pendingRes.data || []) {
            if (!row.membre_id) continue;
            const cle = `${row.membre_id}::${row.these_id}`;
            if (!rapportEstARelancer(row, delaiJours, nowMs) || dejaNotifies.has(cle)) {
                ignores++;
                continue;
            }

            await creerNotification(
                {
                    userId: row.membre_id,
                    theseId: row.these_id,
                    titre: TITRE_RAPPEL_RAPPORT,
                    message: `Merci de déposer votre rapport pour la thèse « ${row.these?.titre || ''} ».`,
                    type: 'warning',
                    lien: '/jury/theses',
                },
                db
            );
            dejaNotifies.add(cle);
            sent++;
        }

        return `${sent} rappel(s) de rapport créé(s), ${ignores} ignoré(s) (hors échéance ou déjà rappelé).`;
    }

    if (nom === 'envoi-convocations') {
        const { data: pending, error } = await db
            .from(TABLES.CONVOCATION)
            .select('soutenance_id')
            .in('statut_envoi', ['A_ENVOYER', 'ECHEC']);

        if (error) {
            throw new Error('Lecture des convocations en attente impossible.');
        }

        const ids = [...new Set((pending || []).map((x) => x.soutenance_id))];

        let total = 0;
        let failed = 0;
        const erreurs = [];

        for (const id of ids) {
            const result = await envoyerToutesConvocations(id, userId, ipAddress, db);
            total += result.envoyees;
            failed += result.echecs;
            for (const r of result.results || []) {
                if (!r.ok && r.error && erreurs.length < 3) {
                    erreurs.push(r.error);
                }
            }
        }

        const resume = `${total} convocation(s) envoyée(s), ${failed} échec(s).`;
        return erreurs.length ? `${resume} Exemples : ${erreurs.join(' | ')}` : resume;
    }

    if (nom === 'levee-embargo') {
        const today = now.toISOString().slice(0, 10);

        const { data, error } = await db
            .from(TABLES.MANUSCRIT)
            .update({
                embargo: 'aucun',
                date_fin_embargo: null,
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

export async function lancerJob(
    nom,
    userId,
    supabaseClient,
    { ipAddress = null, declencheur = 'manuel', now = new Date() } = {}
) {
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
            details:
                declencheur === 'auto'
                    ? 'Exécution automatique planifiée.'
                    : 'Exécution manuelle demandée.',
        })
        .select('*')
        .single();

    if (logErr) {
        throw createHttpError(500, 'Impossible de créer le journal de tâche.');
    }

    let statut = 'succes';
    let details = '';

    try {
        details = await executeJob(nom, db, userId, { ipAddress, now });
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
            details,
        })
        .eq('id', log.id)
        .select('*')
        .single();

    if (error) {
        throw createHttpError(500, 'Tâche exécutée mais journal non mis à jour.');
    }

    if (statut === 'echec') {
        throw Object.assign(createHttpError(502, details), {
            job: updated,
        });
    }

    return updated;
}
