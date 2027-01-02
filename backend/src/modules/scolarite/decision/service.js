import crypto from 'node:crypto';
import { getSupabaseClient } from '../../../config/supabase.js';
import { BUCKETS, TABLES } from '../../../config/schema.js';
import { creerUrlSignee, supprimerFichier, uploaderFichier } from '../../../services/storage.js';
import { genererAttestationPdf } from '../../../utils/pdf.js';
import { getAppUrl } from '../../../config/auth.js';

const supabase = () => getSupabaseClient();

// La soutenance + sa these + le doctorant + attestation
const COLONNES = `
    *,
    these:these!soutenances_these_id_fkey (
        id, titre, regime, specialite, laboratoire, doctorant_id,
        doctorant:profile!theses_doctorant_id_fkey (nom, prenom, matricule, date_naissance, etablissement),
        attestation (numero_attestation, attestation_pdf_url)
    )
`;

export function calculerEcheance(soutenance) {
    if (soutenance.echeance_corrections){
        return soutenance.echeance_corrections
    } 

    const date = new Date(soutenance.date_soutenance)
    const jour = date.getUTCDate();

    date.setUTCMonth(date.getUTCMonth() + 3)

    if (date.getUTCDate() !== jour){
        date.setUTCDate(0) // fin de mois
    } 

    return date.toISOString().slice(0, 10)
}


export async function getAllDecisions() {
    const { data, error } = await supabase()
        .from(TABLES.SOUTENANCE)
        .select(COLONNES)
        .not('decision', 'is', null)
        .order('date_soutenance', { ascending: false });

    const aujourdhui = new Date().toISOString().slice(0, 10)

    const decisions = data?.map((s) => {
        if (s.decision !== 'ADMIS_AVEC_CORRECTIONS'){
            return s
        }
        const echeance = calculerEcheance(s)
        const enRetard = s.statut_corrections === 'EN_ATTENTE' && echeance < aujourdhui;
        return { ...s, echeance, enRetard }
    });

    return { data: decisions, error }
}

export async function getDecisionById(id) {
    const { data, error } = await supabase()
        .from(TABLES.SOUTENANCE)
        .select(COLONNES)
        .eq('id', id)
        .maybeSingle();

    return { data, error }
}

export async function validerCorrections(id, userId) {
    const { data, error } = await supabase()
        .from(TABLES.SOUTENANCE)
        .update({
            statut_corrections: 'VALIDE',
            corrections_validees_le: new Date().toISOString(),
            corrections_validees_par: userId,
        })
        .eq('id', id)
        .eq('statut_corrections', 'DEPOSE')
        .select()
        .maybeSingle();

    if (error || !data) {
        return { data, error };
    }

    // Promouvoir le dernier manuscrit corrigé au statut 'valide' afin que l'archive ZIP embarque la version finale
    const { data: dernierManuscrit, error: errLecture } = await supabase()
        .from(TABLES.MANUSCRIT)
        .select('id, statut')
        .eq('these_id', data.these_id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

    if (errLecture) {
        console.warn('Lecture du manuscrit corrigé impossible :', errLecture.message);
    } else if (dernierManuscrit && dernierManuscrit.statut !== 'valide') {
        const { error: errMaj } = await supabase()
            .from(TABLES.MANUSCRIT)
            .update({ statut: 'valide' })
            .eq('id', dernierManuscrit.id);
        if (errMaj) {
            console.warn('Statut du manuscrit corrigé non mis à jour :', errMaj.message);
        }
    }

    return { data, error: null };
}


export async function createAttestation(soutenance, userId) {
    const { these } = soutenance
    const annee = new Date().getFullYear()
    const code = () => crypto.randomBytes(4).toString('hex').toUpperCase()

    const attestation = {
        these_id: these.id,
        numero_attestation: `ATTEST-${annee}-${code()}`,
        code_verification: `DZ-UNIV-${annee}-${code()}`,
        date_delivrance: new Date().toISOString().slice(0, 10),
        delivree_par: userId,
        statut: 'VALIDE',
    };

    const pdf = await genererAttestationPdf({
        attestation,
        these,
        doctorant: these.doctorant,
        soutenance,
        verificationUrl: `${getAppUrl()}/verification/${attestation.code_verification}`,
    });

    const chemin = `attestations/${attestation.numero_attestation}.pdf`
    await uploaderFichier({ bucket: BUCKETS.DOCUMENTS_OFFICIELS, chemin, buffer: pdf });

    const { data, error } = await supabase()
        .from(TABLES.ATTESTATION)
        .insert({ ...attestation, attestation_pdf_url: chemin })
        .select()
        .single();

    if (error) {
        await supprimerFichier({ bucket: BUCKETS.DOCUMENTS_OFFICIELS, chemin }).catch(() => {});
    }

    return { data, error }
}

/** Reconstruit le PDF à partir de l'attestation enregistrée (même numéro, même code). */
async function regenererPdf(attestation, soutenance) {
    const pdf = await genererAttestationPdf({
        attestation,
        these: soutenance.these,
        doctorant: soutenance.these.doctorant,
        soutenance,
        verificationUrl: `${getAppUrl()}/verification/${attestation.code_verification}`,
    })

    const chemin = `attestations/${attestation.numero_attestation}.pdf`
    await uploaderFichier({ bucket: BUCKETS.DOCUMENTS_OFFICIELS, chemin, buffer: pdf, upsert: true })

    const { error } = await supabase()
        .from(TABLES.ATTESTATION)
        .update({ attestation_pdf_url: chemin })
        .eq('id', attestation.id)
    if (error) {
        throw error
    }
    return chemin
}

/** Lien temporaire de téléchargement de l'attestation d'une soutenance. */
export async function getUrlAttestation(soutenance) {
    if (!soutenance) return null

    const { data: attestation, error } = await supabase()
        .from(TABLES.ATTESTATION)
        .select('*')
        .eq('these_id', soutenance.these.id)
        .maybeSingle()
    if (error) {
        throw error
    }
    if (!attestation) return null

    const signer = (chemin) => creerUrlSignee({ bucket: BUCKETS.DOCUMENTS_OFFICIELS, chemin })

    if (attestation.attestation_pdf_url) {
        try {
            return await signer(attestation.attestation_pdf_url)
        } catch (err) {
            // Seul un fichier absent se répare ; les autres erreurs remontent
            if (!/object not found/i.test(err.message)) throw err
        }
    }

    return signer(await regenererPdf(attestation, soutenance))
}
