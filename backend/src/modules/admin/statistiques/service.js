import { getSupabaseClient } from '../../../config/supabase.js';
import { TABLES, VIEWS } from '../../../config/schema.js';
import { deballer } from '../../../utils/resultat.js';

const supabase = () => getSupabaseClient();
const JOUR_MS = 24 * 60 * 60 * 1000;

const lire = async (table, colonnes) => deballer(await supabase().from(table).select(colonnes)) || [];

/** Moyenne en jours entre des paires [début, fin] ; null s'il n'y a aucune donnée. */
export function moyenneJours(paires) {
    const durees = paires
        .filter(([debut, fin]) => debut && fin)
        .map(([debut, fin]) => (Date.parse(fin) - Date.parse(debut)) / JOUR_MS)
        .filter((d) => d >= 0);

    if (!durees.length) return null;
    return Math.round(durees.reduce((total, d) => total + d, 0) / durees.length);
}

/** Première date (la plus ancienne) d'une colonne, regroupée par une clé. */
function premiereDate(lignes, cle, colonne) {
    const resultat = new Map();
    for (const ligne of lignes) {
        const date = ligne[colonne];
        if (date && (!resultat.has(ligne[cle]) || date < resultat.get(ligne[cle]))) {
            resultat.set(ligne[cle], date);
        }
    }
    return resultat;
}

export async function getStatistiques(maintenant = new Date()) {
    const [globales, seances, manuscrits, validations, membres, convocations, attestations] =
        await Promise.all([
            supabase().from(VIEWS.STATISTIQUES_GLOBALES).select('*').maybeSingle(),
            lire(TABLES.SOUTENANCE, 'id, these_id, date_soutenance, statut, decision, mention'),
            lire(TABLES.MANUSCRIT, 'these_id, created_at'),
            lire(TABLES.JURY_VALIDATION, 'these_id, statut, created_at, valide_le'),
            lire(TABLES.JURY_MEMBER, 'these_id, qualite, rapport_depose_le'),
            lire(TABLES.CONVOCATION, 'soutenance_id, date_envoi'),
            lire(TABLES.ATTESTATION, 'these_id, date_delivrance'),
        ]);

    const tenues = seances.filter((s) => s.statut === 'SOUTENUE');
    const decidees = seances.filter((s) => s.decision);

    const repartition = new Map();
    for (const { decision, mention } of decidees) {
        const cle = `${decision}|${mention ?? ''}`;
        const ligne = repartition.get(cle) ?? { decision, mention: mention ?? null, total: 0 };
        ligne.total += 1;
        repartition.set(cle, ligne);
    }

    const depot = premiereDate(manuscrits, 'these_id', 'created_at');
    const envoi = premiereDate(convocations, 'soutenance_id', 'date_envoi');
    const juryValide = new Map(
        validations.filter((v) => v.statut === 'VALIDE').map((v) => [v.these_id, v.valide_le])
    );
    const dateSeance = new Map(tenues.map((s) => [s.these_id, s.date_soutenance]));

    const admis = decidees.filter((s) => s.decision === 'ADMIS').length;

    return {
        globales: deballer(globales),
        annee: maintenant.getUTCFullYear(),
        soutenancesAnnee: tenues.filter((s) =>
            s.date_soutenance.startsWith(String(maintenant.getUTCFullYear()))
        ).length,
        // La vue SQL divise par toutes les thèses : on calcule sur les seules décisions
        tauxReussiteDirect: decidees.length ? Math.round((admis / decidees.length) * 100) : null,
        repartition: [...repartition.values()].map((r) => ({
            ...r,
            pourcentage: Math.round((r.total / decidees.length) * 100),
        })),
        delais: {
            validationJury: moyenneJours(
                validations.filter((v) => v.statut === 'VALIDE').map((v) => [v.created_at, v.valide_le])
            ),
            rapports: moyenneJours(
                membres
                    .filter((m) => m.qualite === 'RAPPORTEUR')
                    .map((m) => [juryValide.get(m.these_id), m.rapport_depose_le])
            ),
            convocationSeance: moyenneJours(
                tenues.map((s) => [envoi.get(s.id), s.date_soutenance])
            ),
            depotSoutenance: moyenneJours(
                tenues.map((s) => [depot.get(s.these_id), s.date_soutenance])
            ),
            seanceAttestation: moyenneJours(
                attestations.map((a) => [dateSeance.get(a.these_id), a.date_delivrance])
            ),
        },
    };
}

/** Protège une cellule CSV, y compris contre l'injection de formules dans Excel. */
export function celluleCsv(valeur) {
    let texte = String(valeur ?? '');
    if (/^[=+\-@\t\r]/.test(texte)) texte = `'${texte}`;
    return `"${texte.replaceAll('"', '""')}"`;
}

export async function exporterCsv() {
    const theses = await lire(
        TABLES.THESE,
        `numero_dossier, titre, specialite, statut,
         doctorant:profile!theses_doctorant_id_fkey (nom, prenom),
         soutenance!soutenances_these_id_fkey (date_soutenance, decision, mention)`
    );

    const entetes = [
        'Dossier', 'Doctorant', 'Titre', 'Spécialité', 'Statut',
        'Date de soutenance', 'Décision', 'Mention',
    ];
    const lignes = theses.map((t) => {
        const s = [t.soutenance].flat()[0];
        return [
            t.numero_dossier,
            `${t.doctorant?.prenom ?? ''} ${t.doctorant?.nom ?? ''}`.trim(),
            t.titre,
            t.specialite,
            t.statut,
            s?.date_soutenance,
            s?.decision,
            s?.mention,
        ];
    });

    // BOM + « ; » pour une ouverture directe dans Excel en français
    return `\uFEFF${[entetes, ...lignes].map((l) => l.map(celluleCsv).join(';')).join('\r\n')}`;
}
