import JSZip from 'jszip';
import { getSupabaseClient } from '../../../config/supabase.js';
import { BUCKETS, COLUMNS, TABLES } from '../../../config/schema.js';
import { enregistrerAudit } from '../../../services/audit.js';
import {
    uploaderFichier,
    telechargerFichier,
    supprimerFichier,
    creerUrlSignee,
} from '../../../services/storage.js';
import { getTheseById, getThesesByStatut, updateThese } from '../../these/service.js';
import { createHttpError } from '../../../utils/httpError.js';
import { calculerSha256 } from '../../../utils/pdf.js';
import { getSoutenanceByThese } from '../../soutenance/service.js'
import { getAttestationByTheseId , genererAttestation} from '../../attestation/service.js'
import {getManuscritFinal} from '../../manuscrit/service.js'
import {getRapporteurs} from '../../jury/service.js'

const supabase = () => getSupabaseClient();


function sanitize(name, fallback = 'document.pdf') {
    const clean = String(name || fallback).replace(/[^a-zA-Z0-9._-]/g, '_');
    return clean.slice(0, 120) || fallback;
}

function packPath(numeroDossier) {
    const clean = String(numeroDossier || 'these').replace(/[^a-zA-Z0-9_-]/g, '_');
    return `${clean}/pack.zip`;
}

async function telechargerSiPresent(bucket, chemin) {
    if (!chemin) return null;
    try {
        return await telechargerFichier({ bucket, chemin });
    } catch {
        return null;
    }
}


export async function getArchiveByTheseId(theseId) {
    const { data, error } = await supabase()
        .from(TABLES.ARCHIVE)
        .select('*')
        .eq('these_id', theseId)
        .maybeSingle();
    return { data, error };
}

export async function getArchiveById(id) {
    const { data, error } = await supabase()
        .from(TABLES.ARCHIVE)
        .select(`
            *,
            these:these!archive_these_id_fkey (
                id, numero_dossier, titre,
                doctorant:profile!theses_doctorant_id_fkey (nom, prenom, email),
                directeur:profile!theses_directeur_id_fkey (nom, prenom)
            )
        `)
        .eq('id', id)
        .maybeSingle();
    return { data, error };
}

export async function createArchive(payload) {
    const { data, error } = await supabase()
        .from(TABLES.ARCHIVE)
        .insert(payload)
        .select()
        .single();
    return { data, error };
}

export async function updateCeristReference(id, ceristReference) {
    const { data, error } = await supabase()
        .from(TABLES.ARCHIVE)
        .update({ cerist_reference: ceristReference })
        .eq('id', id)
        .select()
        .maybeSingle();
    return { data, error };
}

export async function searchArchives({ q = '', doctorantId = null, directeurId = null } = {}) {
    const { data, error } = await supabase()
        .from(TABLES.ARCHIVE)
        .select(`
            *,
            these:these!archive_these_id_fkey (
                id, numero_dossier, titre, doctorant_id, directeur_id,
                doctorant:profile!theses_doctorant_id_fkey (nom, prenom),
                directeur:profile!theses_directeur_id_fkey (nom, prenom)
            )
        `)
        .order('date_cloture', { ascending: false });

    if (error) return { data: null, error };

    const recherche = String(q).trim().toLowerCase();
    const resultats = (data || []).filter((a) => {
        if (doctorantId && a.these?.doctorant_id !== doctorantId) 
            return false;

        if (directeurId && a.these?.directeur_id !== directeurId) 
            return false;

        if (!recherche) 
            return true;

        const haystack = [
            a.these?.numero_dossier,
            a.these?.titre,
            a.these?.doctorant?.nom,
            a.these?.doctorant?.prenom,
            a.these?.directeur?.nom,
            a.these?.directeur?.prenom,
            a.cerist_reference,
        ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
        return haystack.includes(recherche);
    });

    return { data: resultats, error: null };
}




async function verifierPrerequisCloture(theseId) {
    const { data: these, error: errThese } = await getTheseById(theseId);
    if (errThese) 
        throw errThese;

    if (!these) 
        throw createHttpError(404, 'Thèse introuvable.');

    if (these.statut !== 'SOUTENU') {
        throw createHttpError(
            409,
            `La thèse n'est pas au statut SOUTENU (actuel : ${these.statut}).`
        );
    }

    const { data: existing, error: errArchive } = await getArchiveByTheseId(theseId);
    if (errArchive) 
        throw errArchive;

    if (existing) 
        throw createHttpError(409, 'Cette thèse est déjà archivée.');

    const { data: soutenance, error: errSout } = await getSoutenanceByThese(theseId)

    if (errSout) 
        throw errSout;

    if (!soutenance) 
        throw createHttpError(409, 'Aucune soutenance enregistrée.');

    const decisionOk =
        soutenance.decision === 'ADMIS' ||
        (soutenance.decision === 'ADMIS_AVEC_CORRECTIONS' &&
            soutenance.statut_corrections === 'VALIDE');
    if (!decisionOk) {
        throw createHttpError(
            409,
            'Décision non conforme : ADMIS ou ADMIS_AVEC_CORRECTIONS + corrections VALIDE requis.'
        );
    }

    if (!soutenance.pv_url) {
        throw createHttpError(409, 'PV signé non disponible.');
    }

    const { data: attestation, error: errAtt } = await getAttestationByTheseId(theseId);
    if (errAtt)
        throw errAtt;

    if (!attestation) 
        throw createHttpError(409, 'Attestation non délivrée.');

    if (attestation.statut !== 'VALIDE') {
        throw createHttpError(409, `Attestation non valide (statut : ${attestation.statut}).`);
    }

    const { data: manuscrit, error: errMan } = await getManuscritFinal(theseId);
    if (errMan) 
        throw errMan;

    if (!manuscrit) 
        throw createHttpError(409, 'Aucun manuscrit final validé.');

    const { data: rapporteurs, error: errRap } = await getRapporteurs(theseId);
    if (errRap) 
        throw errRap;

    return { these, soutenance, attestation, manuscrit, rapporteurs: rapporteurs || [] };
}

export async function getThesesACloturer() {
    const { data: theses, error: errThese } = await getThesesByStatut('SOUTENU');

    if (errThese) 
        return { data: null, error: errThese };

    if (!theses?.length) 
        return { data: [], error: null };

    const ids = theses.map((t) => t.id);
    const [sout, att, arc] = await Promise.all([
        supabase().from(TABLES.SOUTENANCE).select('id, these_id, decision, statut_corrections, pv_url').in('these_id', ids),
        supabase().from(TABLES.ATTESTATION).select('id, these_id, statut').in('these_id', ids),
        supabase().from(TABLES.ARCHIVE).select('id, these_id').in('these_id', ids),
    ]);

    if (sout.error) 
        return { data: null, error: sout.error };

    if (att.error) 
        return { data: null, error: att.error };

    if (arc.error) 
        return { data: null, error: arc.error };

    const sMap = new Map(sout.data.map((s) => [s.these_id, s]));
    const aMap = new Map(att.data.map((a) => [a.these_id, a]));
    const arcSet = new Set(arc.data.map((a) => a.these_id));

    const resultat = theses.filter((t) => {
        if (arcSet.has(t.id)) 
            return false;

        const s = sMap.get(t.id);

        if (!s) 
            return false;

        const decisionOk =
            s.decision === 'ADMIS' ||
            (s.decision === 'ADMIS_AVEC_CORRECTIONS' && s.statut_corrections === 'VALIDE');

        if (!decisionOk) 
            return false;

        if (!s.pv_url) 
            return false;

        const a = aMap.get(t.id);
        return a && a.statut === 'VALIDE';
    });

    return { data: resultat, error: null };
}


export async function cloturerThese(theseId, { userId, ipAddress = null, ceristReference = null } = {}) {
    const { these, soutenance, attestation, manuscrit, rapporteurs } =
        await verifierPrerequisCloture(theseId);

    const manuscritBuf = await telechargerSiPresent(
        BUCKETS.MANUSCRITS,
        manuscrit[COLUMNS.MANUSCRIT_STORAGE_PATH]
    );

    if (!manuscritBuf) {
        throw createHttpError(409, 'Manuscrit final introuvable dans le stockage.');
    }

    const pvBuf = await telechargerSiPresent(BUCKETS.PROCES_VERBAUX, soutenance.pv_url);
    if (!pvBuf) {
        throw createHttpError(409, 'PV signé introuvable dans le stockage.');
    }

    let attestationBuf = await telechargerSiPresent(
        BUCKETS.DOCUMENTS_OFFICIELS,
        attestation.attestation_pdf_url
    );

    if (!attestationBuf) {
        attestationBuf = await genererAttestation(attestation, these, soutenance);
    }

    const rapportsBuf = [];
    for (const r of rapporteurs) {
        if (!r.rapport_url) 
            continue;

        const buf = await telechargerSiPresent(BUCKETS.RAPPORTS_JURY, r.rapport_url);

        if (buf) 
            rapportsBuf.push({ nom: r.nom_complet, buffer: buf });
    }
    if (rapportsBuf.length < 2) {
        throw createHttpError(409, 'Rapports du jury incomplets ou introuvables.');
    }

    const zip = new JSZip();
    zip.file(`manuscrit_${sanitize(manuscrit.version || 'final', 'final.pdf')}.pdf`, manuscritBuf);

    rapportsBuf.forEach((r, i) => {
        zip.file(`rapport_${i + 1}_${sanitize(r.nom, `rapport_${i + 1}.pdf`)}.pdf`, r.buffer);
    });

    zip.file('pv_signe.pdf', pvBuf);
    zip.file(`attestation_${sanitize(attestation.numero_attestation, 'attestation.pdf')}.pdf`, attestationBuf);

    zip.file(
        'manifest.json',
        JSON.stringify(
            {
                numero_dossier: these.numero_dossier,
                titre: these.titre,
                doctorant: `${these.doctorant?.prenom || ''} ${these.doctorant?.nom || ''}`.trim(),
                date_soutenance: soutenance.date_soutenance,
                decision: soutenance.decision,
                mention: soutenance.mention,
                numero_attestation: attestation.numero_attestation,
                code_verification: attestation.code_verification,
                contenu: ['manuscrit', 'rapports_jury', 'pv_signe', 'attestation'],
            },
            null,
            2
        )
    );

    const zipBuffer = await zip.generateAsync({
        type: 'nodebuffer',
        compression: 'DEFLATE',
        compressionOptions: { level: 6 },
    });

    const sha256 = calculerSha256(zipBuffer);
    const taille = zipBuffer.length;

    const chemin = packPath(these.numero_dossier);
    await uploaderFichier({
        bucket: BUCKETS.ARCHIVES,
        chemin,
        buffer: zipBuffer,
        contentType: 'application/zip',
        upsert: false,
    });

    let archive;
    try {
        const { data, error } = await createArchive({
            these_id: theseId,
            cerist_reference: ceristReference || null,
            pack_zip_url: chemin,
            pack_taille: String(taille),
            pack_sha256: sha256,
            cloture_par: userId,
        });
        if (error) 
            throw error;

        archive = data;
    } catch (err) {
        await supprimerFichier({ bucket: BUCKETS.ARCHIVES, chemin }).catch(() => { });
        throw err;
    }


    try {
        const { error } = await updateThese(theseId, { statut: 'CLOS' });
        if (error) 
            throw error;

    } catch (err) {
        await supabase().from(TABLES.ARCHIVE).delete().eq('id', archive.id);
        await supprimerFichier({ bucket: BUCKETS.ARCHIVES, chemin }).catch(() => { });
        throw err;
    }

    await enregistrerAudit({
        userId,
        action: 'CLOTURE_THESE',
        entite: TABLES.ARCHIVE,
        entiteId: archive.id,
        details: {
            these_id: theseId,
            sha256,
            taille,
            cerist_reference: ceristReference,
        },
        ipAddress,
    });

    return { data: archive, error: null };
}

export async function telechargerPack(archiveId) {

    const { data: archive, error } = await getArchiveById(archiveId);
    if (error) 
        return { data: null, error };

    if (!archive) 
        return { data: null, error: createHttpError(404, 'Archive introuvable.') };

    if (!archive.pack_zip_url) {
        return { data: null, error: createHttpError(404, 'Pack ZIP non disponible.') };
    }

    try {
        const signed = await creerUrlSignee({
            bucket: BUCKETS.ARCHIVES,
            chemin: archive.pack_zip_url,
            expiresInSeconds: 60,
        });
        return {
            data: {
                url: signed.url,
                expiresIn: signed.expiresIn,
                filename: `pack_${sanitize(archive.these?.numero_dossier || archive.id, 'archive')}.zip`,
            },
            error: null,
        };
    } catch (err) {
        if (/object not found/i.test(err.message)) {
            return {
                data: null,
                error: createHttpError(404, 'Le pack ZIP est absent du stockage.'),
            };
        }
        return { data: null, error: createHttpError(500, `Génération URL signée impossible : ${err.message}`) };
    }
}