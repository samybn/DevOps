import { getSupabaseClient } from "../../config/supabase.js";
import { getAppUrl } from "../../config/auth.js";
import { TABLES } from "../../config/schema.js";
import { genererAttestationPdf } from "../../utils/pdf.js";

const supabase = () => getSupabaseClient()


export async function getAttestationByTheseId(theseId) {
    const { data, error } = await supabase()
        .from(TABLES.ATTESTATION)
        .select('*')
        .eq('these_id', theseId)
        .maybeSingle();
    return { data, error };
}


export async function genererAttestation(attestation, these, soutenance) {

    const { data: doctorant } = await supabase()
        .from(TABLES.PROFILE)
        .select('nom, prenom, matricule, date_naissance, etablissement')
        .eq('id', these.doctorant_id)
        .maybeSingle();

    const baseUrl = getAppUrl();
    const verificationUrl = `${baseUrl}/verification/${attestation.code_verification}`;

    return genererAttestationPdf({
        attestation,
        these,
        doctorant,
        soutenance,
        verificationUrl,
    });
}
