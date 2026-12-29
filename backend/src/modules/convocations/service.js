import { TABLES, BUCKETS } from '../../config/schema.js';
import { getSupabaseClient } from '../../config/supabase.js';
import { envoyerEmail } from '../../services/email.js';
import { uploaderFichier, creerUrlSignee } from '../../services/storage.js';
import { enregistrerAudit } from '../../services/audit.js';
import { creerPdfTexte } from '../../utils/pdf.js';
import { createHttpError } from '../../utils/httpError.js';
const dbOf = c => c || getSupabaseClient();

async function chargerSoutenance(soutenanceId, db) {
 const {data,error}=await db.from(TABLES.SOUTENANCE).select('id,date_soutenance,heure_debut,statut,these:these!soutenances_these_id_fkey(id,numero_dossier,titre,doctorant_id,directeur_id,co_directeur_id,doctorant:profile!theses_doctorant_id_fkey(id,nom,prenom,email),directeur:profile!theses_directeur_id_fkey(id,nom,prenom,email),co_directeur:profile!theses_co_directeur_id_fkey(id,nom,prenom,email)),salle:salle!soutenances_salle_id_fkey(numero,bloc,localisation)').eq('id',soutenanceId).maybeSingle();
 if(error || !data) throw createHttpError(404,'Soutenance introuvable.'); return data;
}

export async function listerSoutenancesSansConvocation(supabaseClient){
 const db=dbOf(supabaseClient);
 const {data,error}=await db.from(TABLES.SOUTENANCE).select('id,date_soutenance,heure_debut,statut,these:these!soutenances_these_id_fkey(id,numero_dossier,titre,doctorant:profile!theses_doctorant_id_fkey(nom,prenom)),salle:salle!soutenances_salle_id_fkey(numero,bloc,localisation)').in('statut',['PLANIFIEE','CONVOQUEE']).order('date_soutenance',{ascending:true});
 if(error) throw createHttpError(500,'Chargement des soutenances planifiées impossible.');
 const {data:existing,error:exError}=await db.from(TABLES.CONVOCATION).select('soutenance_id');
 if(exError) throw createHttpError(500,'Vérification des convocations impossible.');
 const ids=new Set((existing||[]).map(r=>r.soutenance_id));
 return (data||[]).filter(s=>!ids.has(s.id));
}

export async function listerConvocations(supabaseClient){
 const db=dbOf(supabaseClient);
 const {data,error}=await db.from(TABLES.CONVOCATION).select('*,soutenance:soutenance!convocation_soutenance_id_fkey(id,date_soutenance,heure_debut,statut,these:these!soutenances_these_id_fkey(id,numero_dossier,titre,doctorant:profile!theses_doctorant_id_fkey(nom,prenom)),salle:salle!soutenances_salle_id_fkey(numero,bloc,localisation))').order('created_at',{ascending:false});
 if(error) throw createHttpError(500,'Chargement des convocations impossible.');
 const grouped=new Map();
 for(const row of data||[]){const sid=row.soutenance_id; if(!grouped.has(sid)) grouped.set(sid,{soutenance:row.soutenance,convocations:[]}); grouped.get(sid).convocations.push(row);}
 return [...grouped.values()];
}
export async function genererConvocations(soutenanceId,userId,ipAddress,supabaseClient){
 const db=dbOf(supabaseClient); const s=await chargerSoutenance(soutenanceId,db); const t=s.these;
 const recipients=[];
 const add=(p,role)=>{if(p?.id && p.email) recipients.push({soutenance_id:s.id,destinataire_id:p.id,destinataire_nom:`${p.prenom||''} ${p.nom||''}`.trim(),destinataire_email:p.email,role_destinataire:role,statut_envoi:'A_ENVOYER'});};
 add(t.doctorant,'DOCTORANT'); add(t.directeur,'DIRECTEUR'); add(t.co_directeur,'CO_DIRECTEUR');
 const {data:members,error}=await db.from(TABLES.JURY_MEMBER).select('membre_id,nom_complet,email,qualite').eq('these_id',t.id);
 if(error) throw createHttpError(500,'Chargement du jury impossible.');
 for(const m of members||[]){if(m.email) recipients.push({soutenance_id:s.id,destinataire_id:m.membre_id||null,destinataire_nom:m.nom_complet,destinataire_email:m.email,role_destinataire:m.qualite,statut_envoi:'A_ENVOYER'}); else if(m.membre_id){const {data:p}=await db.from(TABLES.PROFILE).select('id,nom,prenom,email').eq('id',m.membre_id).maybeSingle();add(p,m.qualite);}}
 if(!recipients.length) throw createHttpError(400,'Aucun destinataire avec adresse e-mail disponible.');
 const {data:existing,error:exErr}=await db.from(TABLES.CONVOCATION).select('destinataire_email').eq('soutenance_id',s.id);
 if(exErr) throw createHttpError(500,'Vérification des convocations impossible.');
 const known=new Set((existing||[]).map(x=>x.destinataire_email.toLowerCase()));
 const fresh=recipients.filter(r=>!known.has(r.destinataire_email.toLowerCase()));
 if(fresh.length){const {error:insErr}=await db.from(TABLES.CONVOCATION).insert(fresh);if(insErr) throw createHttpError(500,'Création des convocations impossible.');}
 await enregistrerAudit({userId,action:'GENERATION_CONVOCATIONS',entite:TABLES.CONVOCATION,entiteId:s.id,details:{created:fresh.length},ipAddress},db);
 return {created:fresh.length,alreadyExisting:recipients.length-fresh.length};
}
function lignesConvocation(s,c){const t=s.these;return [`Numero de dossier: ${t.numero_dossier}`,`Doctorant: ${t.doctorant?.prenom||''} ${t.doctorant?.nom||''}`,`Sujet: ${t.titre}`,`Destinataire: ${c.destinataire_nom}`,`Qualite: ${c.role_destinataire}`,`Date: ${s.date_soutenance}`,`Heure: ${s.heure_debut}`,`Salle: ${s.salle?`${s.salle.numero} - ${s.salle.bloc} (${s.salle.localisation})`:'A preciser'}`,'Veuillez assister a la soutenance de these selon les informations ci-dessus.'];}
export async function envoyerConvocation(id,userId,ipAddress,supabaseClient){
 const db=dbOf(supabaseClient); const {data:c,error}=await db.from(TABLES.CONVOCATION).select('*').eq('id',id).maybeSingle(); if(error||!c) throw createHttpError(404,'Convocation introuvable.');
 const s=await chargerSoutenance(c.soutenance_id,db); const pdf=creerPdfTexte('CONVOCATION A UNE SOUTENANCE DE THESE',lignesConvocation(s,c));
 const path=`${s.id}/${c.id}.pdf`; await uploaderFichier({bucket:BUCKETS.DOCUMENTS_OFFICIELS,chemin:path,buffer:pdf,contentType:'application/pdf',upsert:true},db);
 try {await envoyerEmail({to:c.destinataire_email,subject:`Convocation à la soutenance - ${s.these.numero_dossier}`,text:`Bonjour ${c.destinataire_nom},\nVeuillez trouver votre convocation en pièce jointe.`,attachments:[{filename:`convocation-${c.id}.pdf`,content:pdf.toString('base64')} ]});}
 catch(err){await db.from(TABLES.CONVOCATION).update({statut_envoi:'ECHEC',lettre_convocation_url:path}).eq('id',id);throw createHttpError(502,`Échec d'envoi à ${c.destinataire_email}: ${err.message}`);}
 const {data:updated,error:updateError}=await db.from(TABLES.CONVOCATION).update({statut_envoi:'ENVOYEE',date_envoi:new Date().toISOString(),lettre_convocation_url:path}).eq('id',id).select('*').single();
 if(updateError) throw createHttpError(500,'E-mail envoyé mais mise à jour du statut impossible.');
 await enregistrerAudit({userId,action:'ENVOI_CONVOCATION',entite:TABLES.CONVOCATION,entiteId:id,details:{email:c.destinataire_email},ipAddress},db); return updated;
}
export async function envoyerToutesConvocations(soutenanceId,userId,ipAddress,supabaseClient){const db=dbOf(supabaseClient);const {data,error}=await db.from(TABLES.CONVOCATION).select('id').eq('soutenance_id',soutenanceId).in('statut_envoi',['A_ENVOYER','ECHEC']);if(error)throw createHttpError(500,'Lecture de la file impossible.');const results=[];for(const row of data||[]){try{results.push({id:row.id,ok:true,convocation:await envoyerConvocation(row.id,userId,ipAddress,db)});}catch(e){results.push({id:row.id,ok:false,error:e.message});}}return {total:results.length,envoyees:results.filter(r=>r.ok).length,echecs:results.filter(r=>!r.ok).length,results};}
export async function telechargerConvocation(id,supabaseClient){const db=dbOf(supabaseClient);const {data:c,error}=await db.from(TABLES.CONVOCATION).select('id,soutenance_id,lettre_convocation_url').eq('id',id).maybeSingle();if(error||!c?.lettre_convocation_url)throw createHttpError(404,'PDF de convocation introuvable.');return creerUrlSignee({bucket:BUCKETS.DOCUMENTS_OFFICIELS,chemin:c.lettre_convocation_url,expiresInSeconds:60},db);}
