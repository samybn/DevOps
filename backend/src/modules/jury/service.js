import { TABLES, BUCKETS } from '../../config/schema.js';
import { getSupabaseClient } from '../../config/supabase.js';
import { creerUrlSignee, uploaderFichier } from '../../services/storage.js';
import { creerNotificationsPourPlusieurs } from '../../services/notifications.js';
import { enregistrerAudit } from '../../services/audit.js';
import { createHttpError } from '../../utils/httpError.js';

const rapportAvis = ['FAVORABLE', 'DEFAVORABLE', 'RESERVES'];
const client = (c) => c || getSupabaseClient();

export async function listerMesTheses(userId, supabaseClient) {
  const db = client(supabaseClient);
  const { data, error } = await db.from(TABLES.JURY_MEMBER)
    .select('id,these_id,membre_id,nom_complet,qualite,rapport_statut,rapport_appreciation,rapport_url,rapport_signe,rapport_depose_le,these:these!jury_member_these_id_fkey(id,numero_dossier,titre,doctorant_id,doctorant:profile!theses_doctorant_id_fkey(nom,prenom,email),soutenance:soutenance!soutenances_these_id_fkey(id,date_soutenance,heure_debut,statut,salle:salle!soutenances_salle_id_fkey(numero,bloc,localisation)))')
    .eq('membre_id', userId).order('created_at', { ascending: false });
  if (error) throw createHttpError(500, `Chargement des commissions impossible: ${error.message}`);
  const rows = data || [];
  const theseIds = [...new Set(rows.map(r => r.these_id))];
  let manuscrits = [];
  if (theseIds.length) {
    const res = await db.from(TABLES.MANUSCRIT).select('id,these_id,version,nom_fichier,chemin_stockage,sha256,nb_pages,created_at,statut,est_verrouille,date_fin_embargo').in('these_id', theseIds).eq('statut','valide').order('created_at',{ascending:false});
    if (res.error) throw createHttpError(500, 'Chargement des manuscrits impossible.');
    manuscrits = res.data || [];
  }
  return rows.map(row => ({ ...row, manuscrit: manuscrits.find(m => m.these_id === row.these_id) || null }));
}

export async function obtenirManuscrit(userId, juryMemberId, supabaseClient) {
  const db = client(supabaseClient);
  const { data: member, error } = await db.from(TABLES.JURY_MEMBER).select('id,these_id,qualite').eq('id',juryMemberId).eq('membre_id',userId).maybeSingle();
  if (error || !member) throw createHttpError(404, 'Commission introuvable pour cet utilisateur.');
  const { data: manuscript, error: mErr } = await db.from(TABLES.MANUSCRIT).select('*').eq('these_id',member.these_id).eq('statut','valide').order('created_at',{ascending:false}).limit(1).maybeSingle();
  if (mErr || !manuscript) throw createHttpError(404, 'Manuscrit validé introuvable.');
  if (manuscript.est_verrouille || (manuscript.date_fin_embargo && new Date(manuscript.date_fin_embargo) > new Date())) throw createHttpError(403, 'Ce manuscrit est verrouillé ou sous embargo.');
  const signed = await creerUrlSignee({bucket:BUCKETS.MANUSCRITS,chemin:manuscript.chemin_stockage,expiresInSeconds:60},db);
  return { manuscrit: {id:manuscript.id,nom_fichier:manuscript.nom_fichier,version:manuscript.version,sha256:manuscript.sha256,nb_pages:manuscript.nb_pages}, url:signed.url, expiresIn:60 };
}

export async function deposerRapport({userId,juryMemberId,avis,appreciation,pdfBuffer,pdfName,ipAddress},supabaseClient) {
  if (!rapportAvis.includes(avis)) throw createHttpError(400, 'Avis invalide. Valeurs acceptées: FAVORABLE, DEFAVORABLE, RESERVES.');
  if (typeof appreciation !== 'string' || appreciation.trim().length < 10) throw createHttpError(400, 'Une appréciation détaillée est obligatoire (10 caractères minimum).');
  const db = client(supabaseClient);
  const {data:member,error} = await db.from(TABLES.JURY_MEMBER).select('id,these_id,qualite').eq('id',juryMemberId).eq('membre_id',userId).maybeSingle();
  if(error || !member) throw createHttpError(404,'Commission introuvable.');
  if(member.qualite !== 'RAPPORTEUR') throw createHttpError(403,'Seuls les rapporteurs peuvent déposer un rapport.');
  let rapportUrl = null;
  if (pdfBuffer) {
    if (pdfBuffer.subarray(0,5).toString() !== '%PDF-') throw createHttpError(400,'Le fichier joint doit être un PDF valide.');
    const safeName = String(pdfName || 'rapport.pdf').replace(/[^\w.-]/g,'_');
    const path = `${member.these_id}/${member.id}/${Date.now()}-${safeName}`;
    const uploaded = await uploaderFichier({bucket:BUCKETS.RAPPORTS_JURY,chemin:path,buffer:pdfBuffer,contentType:'application/pdf'},db);
    rapportUrl = uploaded.path;
  }
  const update = {rapport_statut:avis,rapport_appreciation:appreciation.trim(),rapport_signe:Boolean(pdfBuffer),rapport_depose_le:new Date().toISOString(),updated_at:new Date().toISOString()};
  if(rapportUrl) update.rapport_url=rapportUrl;
  const {data,error:updateError}=await db.from(TABLES.JURY_MEMBER).update(update).eq('id',member.id).select('*').single();
  if(updateError) throw createHttpError(500,'Enregistrement du rapport impossible.');
  const {data:rapporteurs,error:readError}=await db.from(TABLES.JURY_MEMBER).select('membre_id,rapport_statut,qualite').eq('these_id',member.these_id).eq('qualite','RAPPORTEUR');
  if(!readError && rapporteurs?.length && rapporteurs.every(r=>['FAVORABLE','DEFAVORABLE','RESERVES'].includes(r.rapport_statut))) {
    const ids = rapporteurs.map(r=>r.membre_id).filter(Boolean);
    const {data:thesis}=await db.from(TABLES.THESE).select('directeur_id,co_directeur_id,doctorant_id,titre').eq('id',member.these_id).maybeSingle();
    if(thesis) await creerNotificationsPourPlusieurs([thesis.doctorant_id,thesis.directeur_id,thesis.co_directeur_id,...ids],{theseId:member.these_id,titre:'Rapports d’expertise reçus',message:`Les deux rapports de la thèse « ${thesis.titre} » ont été déposés.`,type:'success',lien:'/scolarite/convocations'},db);
  }
  await enregistrerAudit({userId,action:'DEPOT_RAPPORT_JURY',entite:TABLES.JURY_MEMBER,entiteId:member.id,details:{avis,pdf:!!pdfBuffer},ipAddress},db);
  return data;
}

export async function obtenirSeance(userId, juryMemberId, supabaseClient) {
  const db=client(supabaseClient);
  const {data:member,error}=await db.from(TABLES.JURY_MEMBER).select('these_id').eq('id',juryMemberId).eq('membre_id',userId).maybeSingle();
  if(error || !member) throw createHttpError(404,'Commission introuvable.');
  const {data,error:se}=await db.from(TABLES.SOUTENANCE).select('*,salle:salle_id(numero,bloc,localisation,visioconference)').eq('these_id',member.these_id).maybeSingle();
  if(se) throw createHttpError(500,'Chargement de la séance impossible.');
  return data;
}





export async function getRapporteurs(theseId) {
  const db = () => getSupabaseClient()

  const { data, error } = await db()
    .from(TABLES.JURY_MEMBER)
    .select('id, nom_complet, rapport_url, rapport_statut')
    .eq('these_id', theseId)
    .eq('qualite', 'RAPPORTEUR');
    
  return { data, error };
}
