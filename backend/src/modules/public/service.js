import { TABLES, VIEWS } from '../../config/schema.js';
import { getSupabaseClient } from '../../config/supabase.js';
import { createHttpError } from '../../utils/httpError.js';

function formaterSalle(row) {
    const parts = [];
    if (row.num_salle !== null && row.num_salle !== undefined) {
        parts.push(`Salle ${row.num_salle}`);
    }
    if (row.bloc_salle) {
        parts.push(`Bloc ${row.bloc_salle}`);
    }
    if (row.salle_localisation) {
        parts.push(row.salle_localisation);
    }
    return parts.join(' · ') || 'Salle à préciser';
}

/**
 * Liste les soutenances publiques depuis la vue `vue_agenda_public`.
 * Supporte un filtre texte optionnel `?q=` (titre, doctorant, directeur, laboratoire, spécialité, salle).
 */
export async function listerAgendaPublic({ q = '' } = {}, supabaseClient) {
    const supabase = supabaseClient || getSupabaseClient();

    const { data, error } = await supabase
        .from(VIEWS.AGENDA_PUBLIC)
        .select('*')
        .order('date_soutenance', { ascending: false });

    if (error) {
        throw createHttpError(
            500,
            "Impossible de charger l'agenda public des soutenances."
        );
    }

    const items = (data || []).map((row) => ({
        soutenance_id: row.soutenance_id,
        these_id: row.these_id,
        titre: row.titre,
        specialite: row.specialite,
        laboratoire: row.laboratoire,
        doctorant: row.doctorant,
        directeur: row.directeur,
        date_soutenance: row.date_soutenance,
        heure: row.heure,
        num_salle: row.num_salle,
        bloc_salle: row.bloc_salle,
        salle_localisation: row.salle_localisation,
        salle_label: formaterSalle(row),
        statut: row.statut,
    }));

    const search = String(q || '').trim().toLowerCase();
    const filtered = search
        ? items.filter((item) =>
              `${item.titre} ${item.doctorant} ${item.directeur} ${item.laboratoire} ${item.specialite} ${item.salle_label}`
                  .toLowerCase()
                  .includes(search)
          )
        : items;

    return { soutenances: filtered, total: filtered.length };
}

/**
 * Vérifie publiquement l'authenticité d'une attestation à partir de son code (QR code).
 * Ne renvoie que les données académiques publiques minimales (aucun e-mail, téléphone ou chemin Storage).
 */
export async function verifierAttestationPublique(code, supabaseClient) {
    const cleanCode = String(code || '').trim();
    if (!cleanCode || cleanCode.length > 100) {
        throw createHttpError(400, 'Code de vérification invalide.');
    }

    const supabase = supabaseClient || getSupabaseClient();

    const { data: att, error: attErr } = await supabase
        .from(TABLES.ATTESTATION)
        .select(
            'id, these_id, code_verification, numero_attestation, date_delivrance, statut'
        )
        .eq('code_verification', cleanCode)
        .maybeSingle();

    if (attErr) {
        throw createHttpError(
            500,
            "Impossible de vérifier cette attestation pour le moment."
        );
    }

    if (!att) {
        throw createHttpError(
            404,
            'Aucune attestation trouvée pour ce code de vérification.'
        );
    }

    const [{ data: theseRow }, { data: soutenanceRow }] = await Promise.all([
        supabase
            .from(TABLES.THESE)
            .select('id, titre, specialite, laboratoire, doctorant_id')
            .eq('id', att.these_id)
            .maybeSingle(),
        supabase
            .from(TABLES.SOUTENANCE)
            .select('date_soutenance, mention')
            .eq('these_id', att.these_id)
            .maybeSingle(),
    ]);

    let doctorantRow = null;
    if (theseRow?.doctorant_id) {
        const { data } = await supabase
            .from(TABLES.PROFILE)
            .select('prenom, nom, etablissement')
            .eq('id', theseRow.doctorant_id)
            .maybeSingle();
        doctorantRow = data || null;
    }

    return {
        valide: att.statut === 'VALIDE',
        statut: att.statut,
        code_verification: att.code_verification,
        numero_attestation: att.numero_attestation,
        date_delivrance: att.date_delivrance,
        doctorant: doctorantRow
            ? `${doctorantRow.prenom} ${doctorantRow.nom}`.trim()
            : null,
        etablissement: doctorantRow?.etablissement || null,
        specialite: theseRow?.specialite || null,
        laboratoire: theseRow?.laboratoire || null,
        titre_these: theseRow?.titre || null,
        date_soutenance: soutenanceRow?.date_soutenance || null,
        mention: soutenanceRow?.mention || null,
    };
}
