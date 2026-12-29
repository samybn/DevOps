import { getSupabaseClient } from '../config/supabase.js';
import { TABLES } from '../config/schema.js';

export const REGLES_JURY_DEFAUT = Object.freeze({
    id: null,
    version: 'DEFAUT',
    nom: 'Règlement standard (valeurs par défaut)',
    min_membres: 4,
    max_membres: 8,
    nb_rapporteurs: 2,
    president_doit_etre_professeur: true,
    hdr_obligatoire_rapporteurs: true,
    part_min_externe: 40,
    equilibre_genre: false,
    delai_rapports_jours: 30,
});

function normaliserQualite(qualite) {
    return String(qualite || '').trim().toUpperCase();
}

function normaliserGrade(grade) {
    return String(grade || '').trim().toLowerCase();
}

function estGradeProfesseur(grade) {
    return normaliserGrade(grade) === 'professeur';
}

function identifiantMembre(membre) {
    if (membre.membre_id) return `id:${String(membre.membre_id).trim()}`;
    if (membre.email) return `email:${String(membre.email).trim().toLowerCase()}`;
    // Membre externe saisi sans compte ni e-mail : on compare le nom complet
    const nom = String(membre.nom_complet || '').trim().toLowerCase();
    return nom ? `nom:${nom.replace(/\s+/g, ' ')}` : null;
}

/**
 * Contrôle la cohérence des paramètres d'une version de règles avant enregistrement.
 * Retourne la liste des erreurs (vide si les paramètres sont valides).
 */
export function validerParametresRegle(regle = {}) {
    const erreurs = [];
    const entier = (cle, libelle, min, max) => {
        const valeur = regle[cle];
        if (!Number.isInteger(valeur) || valeur < min || valeur > max) {
            erreurs.push(`${libelle} : un entier entre ${min} et ${max} est requis.`);
        }
    };

    entier('min_membres', 'Taille minimale du jury', 3, 20);
    entier('max_membres', 'Taille maximale du jury', 1, 20);
    entier('nb_rapporteurs', 'Nombre de rapporteurs', 1, 10);
    entier('delai_rapports_jours', 'Délai de remise des rapports (jours)', 1, 365);

    const part = regle.part_min_externe;
    if (typeof part !== 'number' || !Number.isFinite(part) || part < 0 || part > 100) {
        erreurs.push('Part minimale de membres externes : un nombre entre 0 et 100 est requis.');
    }

    for (const cle of [
        'president_doit_etre_professeur',
        'hdr_obligatoire_rapporteurs',
        'equilibre_genre',
    ]) {
        if (typeof regle[cle] !== 'boolean') {
            erreurs.push(`Le paramètre ${cle} doit être un booléen.`);
        }
    }

    if (regle.min_membres > regle.max_membres) {
        erreurs.push('La taille minimale ne peut pas dépasser la taille maximale.');
    }
    // Un président + les rapporteurs doivent tenir dans le jury
    if (regle.nb_rapporteurs + 1 > regle.max_membres) {
        erreurs.push('La taille maximale doit permettre un président et tous les rapporteurs.');
    }

    return erreurs;
}

/**
 * Récupère la règle de jury actuellement active dans Supabase.
 * Renvoie les valeurs par défaut si aucune règle active n'est trouvée.
 */
export async function getRegleJuryActive(supabaseClient) {
    const supabase = supabaseClient || getSupabaseClient();

    const { data, error } = await supabase
        .from(TABLES.REGLE_JURY)
        .select('*')
        .eq('est_active', true)
        .order('promulguee_le', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

    if (error) {
        throw new Error(
            `Impossible de charger la règle de jury active : ${error.message}`
        );
    }

    return data || { ...REGLES_JURY_DEFAUT };
}

/**
 * Évalue la conformité d'une composition de jury selon une règle donnée.
 *
 * Vérifie :
 * - effectif entre min_membres et max_membres
 * - exactement 1 président (de grade Professeur si exigé)
 * - exactement nb_rapporteurs rapporteurs (HDR ou Professeur si exigé)
 * - pourcentage minimal de membres externes
 * - directeur et co-directeur exclus de la présidence et du rôle de rapporteur
 * - absence de doublons d'identité
 */
export function evaluerCompositionJury(
    membres = [],
    regleInput = REGLES_JURY_DEFAUT,
    options = {}
) {
    const liste = Array.isArray(membres) ? membres : [];
    const regle = { ...REGLES_JURY_DEFAUT, ...(regleInput || {}) };
    const partMinExterne = Number(regle.part_min_externe);

    const minMembres = Number(regle.min_membres);
    const maxMembres = Number(regle.max_membres);
    const nbRapporteursAttendus = Number(regle.nb_rapporteurs);

    const totalMembres = liste.length;
    const presidents = liste.filter(
        (m) => normaliserQualite(m.qualite) === 'PRESIDENT'
    );
    const rapporteurs = liste.filter(
        (m) => normaliserQualite(m.qualite) === 'RAPPORTEUR'
    );
    const directeurs = liste.filter((m) =>
        ['DIRECTEUR', 'CO_DIRECTEUR'].includes(normaliserQualite(m.qualite))
    );
    const externes = liste.filter((m) => Boolean(m.est_externe));

    const idsDirecteurs = new Set(
        directeurs.map(identifiantMembre).filter(Boolean)
    );
    if (options.directeurId) {
        idsDirecteurs.add(`id:${String(options.directeurId).trim()}`);
    }
    if (options.coDirecteurId) {
        idsDirecteurs.add(`id:${String(options.coDirecteurId).trim()}`);
    }

    const doublons = [];
    const vus = new Set();
    for (const m of liste) {
        const key = identifiantMembre(m);
        if (!key) continue;
        if (vus.has(key)) {
            doublons.push(m.nom_complet || m.email || key);
        } else {
            vus.add(key);
        }
    }

    const effectifValide =
        totalMembres >= minMembres && totalMembres <= maxMembres;

    const president = presidents.length === 1 ? presidents[0] : null;
    const presidentValide =
        presidents.length === 1 &&
        (!regle.president_doit_etre_professeur ||
            estGradeProfesseur(president.grade));

    const rapporteursHabilites = rapporteurs.filter(
        (m) => Boolean(m.hdr) || estGradeProfesseur(m.grade)
    );
    const rapporteursValides =
        rapporteurs.length === nbRapporteursAttendus &&
        (!regle.hdr_obligatoire_rapporteurs ||
            rapporteursHabilites.length === rapporteurs.length);

    const proportionExterne =
        totalMembres > 0
            ? Math.round((externes.length / totalMembres) * 10000) / 100
            : 0;
    const externesValides = proportionExterne >= partMinExterne;

    const presidentEstDirecteur = presidents.some((p) => {
        const key = identifiantMembre(p);
        return key !== null && idsDirecteurs.has(key);
    });
    const rapporteurEstDirecteur = rapporteurs.some((r) => {
        const key = identifiantMembre(r);
        return key !== null && idsDirecteurs.has(key);
    });
    const directeurExcluPresidenceRapport =
        !presidentEstDirecteur && !rapporteurEstDirecteur;

    const sansDoublon = doublons.length === 0;

    const erreurs = [];
    if (!effectifValide) {
        erreurs.push(
            `Effectif invalide : ${totalMembres} membre(s) (requis entre ${minMembres} et ${maxMembres}).`
        );
    }
    if (presidents.length !== 1) {
        erreurs.push(
            `Le jury doit comporter exactement 1 président (trouvé : ${presidents.length}).`
        );
    } else if (
        regle.president_doit_etre_professeur &&
        !estGradeProfesseur(president.grade)
    ) {
        erreurs.push(
            `Le président doit avoir le grade Professeur (constaté : ${president.grade || 'non renseigné'}).`
        );
    }
    if (rapporteurs.length !== nbRapporteursAttendus) {
        erreurs.push(
            `Le jury doit comporter exactement ${nbRapporteursAttendus} rapporteur(s) (trouvé : ${rapporteurs.length}).`
        );
    } else if (
        regle.hdr_obligatoire_rapporteurs &&
        rapporteursHabilites.length !== rapporteurs.length
    ) {
        erreurs.push(
            `Tous les rapporteurs doivent être titulaires de l'HDR ou Professeur (${rapporteursHabilites.length}/${rapporteurs.length} éligible(s)).`
        );
    }
    if (!externesValides) {
        erreurs.push(
            `Part de membres externes insuffisante : ${proportionExterne}% (minimum requis : ${partMinExterne}%).`
        );
    }
    if (presidentEstDirecteur) {
        erreurs.push(
            'Le directeur ou co-directeur de thèse ne peut pas assurer la présidence du jury.'
        );
    }
    if (rapporteurEstDirecteur) {
        erreurs.push(
            'Le directeur ou co-directeur de thèse ne peut pas être rapporteur de la thèse.'
        );
    }
    if (!sansDoublon) {
        erreurs.push(
            `Membre(s) en doublon dans la composition : ${doublons.join(', ')}.`
        );
    }

    const conforme = erreurs.length === 0;

    return {
        conforme,
        regleId: regle.id || null,
        regleVersion: regle.version || 'DEFAUT',
        regles: {
            effectif: {
                ok: effectifValide,
                total: totalMembres,
                min: minMembres,
                max: maxMembres,
            },
            president: {
                ok: presidentValide,
                count: presidents.length,
                professeurRequis: Boolean(regle.president_doit_etre_professeur),
                grade: president ? president.grade : null,
            },
            rapporteurs: {
                ok: rapporteursValides,
                count: rapporteurs.length,
                attendus: nbRapporteursAttendus,
                hdrRequis: Boolean(regle.hdr_obligatoire_rapporteurs),
                habilites: rapporteursHabilites.length,
            },
            externes: {
                ok: externesValides,
                count: externes.length,
                pourcentage: proportionExterne,
                minimum: partMinExterne,
            },
            directeurExclu: {
                ok: directeurExcluPresidenceRapport,
                presidentEstDirecteur,
                rapporteurEstDirecteur,
            },
            sansDoublon: {
                ok: sansDoublon,
                doublons,
            },
        },
        erreurs,
        stats: {
            totalMembres,
            nbPresidents: presidents.length,
            nbRapporteurs: rapporteurs.length,
            nbExternes: externes.length,
            proportionExterne,
        },
    };
}

/**
 * Charge la règle active depuis Supabase et évalue la composition fournie.
 */
export async function verifierCompositionJuryActive(
    membres,
    options = {},
    supabaseClient
) {
    const regle = await getRegleJuryActive(supabaseClient);
    return evaluerCompositionJury(membres, regle, options);
}
