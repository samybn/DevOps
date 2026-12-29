import { COLUMNS, TABLES } from '../../config/schema.js';
import { getSupabaseClient } from '../../config/supabase.js';
import { enregistrerAudit } from '../../services/audit.js';
import {
    chargerManuscrits,
    chargerMembresJury,
    chargerProfils,
    chargerValidations,
    lire,
    resumerProfil,
} from '../../services/dossierThese.js';
import { notifierSansBloquer } from '../../services/notifications.js';
import { evaluerCompositionJury, getRegleJuryActive } from '../../services/reglesJury.js';
import { createHttpError } from '../../utils/httpError.js';
import { chargerTheseEncadree, estModifiable, evaluerPrerequis } from './service.js';

export const QUALITES_CHOISIES = Object.freeze(['PRESIDENT', 'RAPPORTEUR', 'EXAMINATEUR']);
export const GRADES = Object.freeze(['Professeur', 'MCA', 'MCB', 'Docteur', 'Autre']);

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const normaliser = (v) => String(v || '').trim().toLowerCase();
const cle = (m) => (m.membre_id ? `id:${m.membre_id}` : `email:${normaliser(m.email)}`);

async function chargerContexte(user, theseId, supabase) {
    const these = await chargerTheseEncadree(user, theseId, supabase);
    const [profils, membres, validations, regle] = await Promise.all([
        chargerProfils(
            [these.doctorant_id, these.directeur_id, these.co_directeur_id],
            supabase
        ),
        chargerMembresJury([these.id], supabase),
        chargerValidations([these.id], supabase),
        getRegleJuryActive(supabase),
    ]);
    return { these, profils, membres, validation: validations[0] || null, regle };
}

/** Comptes pouvant être désignés comme membres. */
async function chargerCandidats(supabase) {
    const profils = lire(
        await supabase
            .from(TABLES.PROFILE)
            .select('*')
            .in('role', ['jury', 'directeur'])
            .eq('actif', true),
        'Impossible de charger les enseignants.'
    );
    return (profils || []).map(resumerProfil);
}

const estExterne = (etablissement, directeur) =>
    normaliser(etablissement) !== normaliser(directeur?.etablissement);

/**
 * Transforme la saisie du directeur en lignes jury_member.
 * Le grade, l'HDR et le caractère externe sont déterminés par le serveur
 * dès que le membre possède un compte.
 */
function construireMembres(saisie, { these, profils }, candidats) {
    if (!Array.isArray(saisie) || saisie.length > 20) {
        throw createHttpError(400, 'La liste des membres est invalide.');
    }
    const directeur = profils.get(these.directeur_id);

    const ligne = (source, qualite) => ({
        these_id: these.id,
        membre_id: source.id,
        nom_complet: source.nom_complet,
        email: source.email,
        // grade et établissement sont obligatoires dans jury_member
        grade: source.grade || 'Autre',
        hdr: source.hdr,
        qualite,
        etablissement: source.etablissement || 'Non renseigné',
        est_externe: estExterne(source.etablissement, directeur),
    });

    const choisis = saisie.map((m) => {
        if (!QUALITES_CHOISIES.includes(m?.qualite)) {
            throw createHttpError(400, `Qualité invalide : ${QUALITES_CHOISIES.join(', ')}.`);
        }
        const compte = m.membre_id
            ? candidats.find((c) => c.id === m.membre_id)
            : candidats.find((c) => c.email && normaliser(c.email) === normaliser(m.email));
        if (compte) return ligne(compte, m.qualite);
        if (m.membre_id) {
            throw createHttpError(400, 'Membre interne introuvable ou inactif.');
        }

        const externe = {
            id: null,
            nom_complet: String(m.nom_complet || '').trim().slice(0, 150),
            email: normaliser(m.email).slice(0, 150),
            grade: m.grade,
            hdr: m.hdr === true,
            etablissement: String(m.etablissement || '').trim().slice(0, 200),
        };
        if (
            !externe.nom_complet ||
            !EMAIL.test(externe.email) ||
            !externe.etablissement ||
            !GRADES.includes(externe.grade)
        ) {
            throw createHttpError(
                400,
                'Membre externe : nom, e-mail valide, grade et établissement sont obligatoires.'
            );
        }
        return ligne(externe, m.qualite);
    });

    const encadrants = [
        [these.directeur_id, 'DIRECTEUR'],
        [these.co_directeur_id, 'CO_DIRECTEUR'],
    ]
        .filter(([id]) => profils.get(id))
        .map(([id, qualite]) => ligne(profils.get(id), qualite));

    return [...encadrants, ...choisis];
}

const evaluer = (membres, regle, these) =>
    evaluerCompositionJury(membres, regle, {
        directeurId: these.directeur_id,
        coDirecteurId: these.co_directeur_id,
    });

export async function getCompositionJury(user, theseId, supabaseClient) {
    const supabase = supabaseClient || getSupabaseClient();
    const contexte = await chargerContexte(user, theseId, supabase);
    const { these, profils, membres, validation, regle } = contexte;
    const encadrants = [these.directeur_id, these.co_directeur_id];

    // Un jury pas encore enregistré contient déjà les encadrants
    const composition = membres.length ? membres : construireMembres([], contexte, []);
    const candidats = (await chargerCandidats(supabase)).filter(
        (c) => !encadrants.includes(c.id)
    );

    return {
        these: {
            id: these.id,
            numero_dossier: these.numero_dossier,
            titre: these.titre,
            doctorant: profils.get(these.doctorant_id)?.nom_complet || null,
        },
        membres: composition.map((m) => ({
            membre_id: m.membre_id || null,
            nom_complet: m.nom_complet,
            email: m.email || null,
            grade: m.grade || null,
            hdr: Boolean(m.hdr),
            qualite: m.qualite,
            etablissement: m.etablissement || null,
            est_externe: Boolean(m.est_externe),
        })),
        candidats,
        grades: GRADES,
        evaluation: evaluer(composition, regle, these),
        validation: validation
            ? { statut: validation.statut, motif: validation.observations || null }
            : null,
        modifiable: estModifiable(user, these, validation),
    };
}

/** Évaluation à blanc, pour le contrôle d'éligibilité en direct. */
export async function simulerJury(user, theseId, { membres } = {}, supabaseClient) {
    const supabase = supabaseClient || getSupabaseClient();
    const contexte = await chargerContexte(user, theseId, supabase);
    const lignes = construireMembres(membres, contexte, await chargerCandidats(supabase));
    return evaluer(lignes, contexte.regle, contexte.these);
}

function exigerModifiable(user, { these, validation }) {
    if (!estModifiable(user, these, validation)) {
        throw createHttpError(
            409,
            'La composition ne peut plus être modifiée (jury soumis ou validé, ou vous êtes co-directeur).'
        );
    }
}

/** Enregistre le brouillon en conservant les rapports des membres maintenus. */
export async function enregistrerJury(
    user,
    theseId,
    { membres } = {},
    { ipAddress = null } = {},
    supabaseClient
) {
    const supabase = supabaseClient || getSupabaseClient();
    const contexte = await chargerContexte(user, theseId, supabase);
    exigerModifiable(user, contexte);
    const lignes = construireMembres(membres, contexte, await chargerCandidats(supabase));

    if (new Set(lignes.map(cle)).size !== lignes.length) {
        throw createHttpError(400, 'Une même personne apparaît plusieurs fois dans le jury.');
    }

    const existants = new Map(contexte.membres.map((m) => [cle(m), m]));
    const conserves = new Set();
    const nouveaux = [];
    const erreur = "Impossible d'enregistrer la composition du jury.";

    for (const ligne of lignes) {
        const existant = existants.get(cle(ligne));
        // Seuls les rapporteurs ont un rapport attendu ; un avis déjà rendu est conservé
        const rendu = ['FAVORABLE', 'RESERVES', 'DEFAVORABLE'].includes(existant?.rapport_statut);
        const rapport_statut =
            ligne.qualite !== 'RAPPORTEUR'
                ? 'NON_APPLICABLE'
                : rendu
                  ? existant.rapport_statut
                  : 'EN_ATTENTE';
        if (!existant) {
            nouveaux.push({ ...ligne, rapport_statut });
            continue;
        }
        conserves.add(existant.id);
        lire(
            await supabase
                .from(TABLES.JURY_MEMBER)
                .update({ ...ligne, rapport_statut, updated_at: new Date().toISOString() })
                .eq('id', existant.id),
            erreur
        );
    }

    if (nouveaux.length) {
        lire(await supabase.from(TABLES.JURY_MEMBER).insert(nouveaux), erreur);
    }
    const retires = contexte.membres.filter((m) => !conserves.has(m.id)).map((m) => m.id);
    if (retires.length) {
        lire(await supabase.from(TABLES.JURY_MEMBER).delete().in('id', retires), erreur);
    }

    await enregistrerAudit(
        {
            userId: user.id,
            action: 'COMPOSITION_JURY',
            entite: TABLES.JURY_MEMBER,
            entiteId: contexte.these.id,
            details: { membres: lignes.map((l) => ({ nom: l.nom_complet, qualite: l.qualite })) },
            ipAddress,
        },
        supabase
    );

    return { ok: true, evaluation: evaluer(lignes, contexte.regle, contexte.these) };
}

export async function soumettreJury(user, theseId, { ipAddress = null } = {}, supabaseClient) {
    const supabase = supabaseClient || getSupabaseClient();
    const contexte = await chargerContexte(user, theseId, supabase);
    exigerModifiable(user, contexte);
    const { these, profils, membres, regle } = contexte;

    const [manuscrit] = await chargerManuscrits([these.id], supabase);
    if (!evaluerPrerequis(these, manuscrit).complet) {
        throw createHttpError(409, 'Les prérequis de la thèse ne sont pas tous validés.');
    }
    if (!['FAVORABLE', 'RESERVES'].includes(these.avis_directeur)) {
        throw createHttpError(409, 'Émettez un avis favorable (ou avec réserves) avant de soumettre.');
    }
    const evaluation = evaluer(membres, regle, these);
    if (!evaluation.conforme) {
        throw createHttpError(422, `Jury non conforme. ${evaluation.erreurs.join(' ')}`);
    }

    // Une ligne par soumission : l'historique des refus est conservé
    lire(
        await supabase.from(TABLES.JURY_VALIDATION).insert({
            these_id: these.id,
            statut: 'EN_ATTENTE',
            soumis_par: user.id,
            conformite_reglementaire: true,
            version_regles_id: regle.id || null,
        }),
        'Impossible de soumettre le jury.'
    );
    if (these.statut === 'REJETE') {
        lire(
            await supabase
                .from(TABLES.THESE)
                .update({ statut: 'PROPOSE', updated_at: new Date().toISOString() })
                .eq('id', these.id),
            'Impossible de mettre à jour le statut de la thèse.'
        );
    }

    const departement = profils.get(these.directeur_id)?.departement;
    const responsables = lire(
        await supabase
            .from(TABLES.PROFILE)
            .select(`id, departement, ${COLUMNS.PROFILE_HDR}`)
            .eq('role', 'departement')
            .eq('actif', true)
            .eq('departement', departement),
        'Impossible de trouver le responsable de département.'
    );
    await notifierSansBloquer(
        (responsables || []).map((r) => r.id),
        {
            theseId: these.id,
            titre: 'Proposition de jury à valider',
            message: `Jury proposé pour ${profils.get(these.doctorant_id)?.nom_complet} (${these.numero_dossier}).`,
            type: 'info',
            lien: `/departement/validations/${these.id}`,
        },
        supabase
    );
    await enregistrerAudit(
        {
            userId: user.id,
            action: 'SOUMISSION_JURY',
            entite: TABLES.JURY_VALIDATION,
            entiteId: these.id,
            details: { regle_version: evaluation.regleVersion },
            ipAddress,
        },
        supabase
    );
    return { ok: true };
}
