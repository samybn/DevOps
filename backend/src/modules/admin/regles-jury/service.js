import { TABLES } from '../../../config/schema.js';
import { getSupabaseClient } from '../../../config/supabase.js';
import { enregistrerAudit } from '../../../services/audit.js';
import { lire } from '../../../services/dossierThese.js';
import {
    REGLES_JURY_DEFAUT,
    validerParametresRegle,
} from '../../../services/reglesJury.js';
import { createHttpError } from '../../../utils/httpError.js';

const PARAMETRES = [
    'min_membres',
    'max_membres',
    'nb_rapporteurs',
    'president_doit_etre_professeur',
    'hdr_obligatoire_rapporteurs',
    'part_min_externe',
    'equilibre_genre',
    'delai_rapports_jours',
];

async function chargerVersions(supabase) {
    return (
        lire(
            await supabase
                .from(TABLES.REGLE_JURY)
                .select('*')
                .order('promulguee_le', { ascending: false })
                .order('created_at', { ascending: false }),
            'Impossible de charger les règles de jury.'
        ) || []
    );
}

/** Une version ayant servi à une soumission de jury ne doit plus changer. */
async function versionsUtilisees(supabase) {
    const lignes = lire(
        await supabase.from(TABLES.JURY_VALIDATION).select('version_regles_id'),
        "Impossible de vérifier l'utilisation des règles."
    );
    return new Set((lignes || []).map((l) => l.version_regles_id));
}

function construireRegle(payload, base) {
    const regle = {};
    for (const cle of PARAMETRES) regle[cle] = payload?.[cle] ?? base[cle];
    // PostgreSQL peut renvoyer une colonne numeric sous forme de texte
    if (payload?.part_min_externe === undefined) {
        regle.part_min_externe = Number(base.part_min_externe);
    }
    const erreurs = validerParametresRegle(regle);
    if (erreurs.length) throw createHttpError(400, erreurs.join(' '));
    return regle;
}

function texte(valeur, libelle, max) {
    const propre = String(valeur || '').trim();
    if (!propre || propre.length > max) {
        throw createHttpError(400, `${libelle} est obligatoire (${max} caractères maximum).`);
    }
    return propre;
}

const auditer = (user, action, entiteId, details, ipAddress, supabase) =>
    enregistrerAudit(
        { userId: user.id, action, entite: TABLES.REGLE_JURY, entiteId, details, ipAddress },
        supabase
    );

export async function listerRegles(supabaseClient) {
    const supabase = supabaseClient || getSupabaseClient();
    const [versions, utilisees] = await Promise.all([
        chargerVersions(supabase),
        versionsUtilisees(supabase),
    ]);
    return {
        active: versions.find((v) => v.est_active) || { ...REGLES_JURY_DEFAUT },
        versions: versions.map((v) => ({ ...v, utilisee: utilisees.has(v.id) })),
    };
}

async function activer(id, versions, supabase) {
    const precedentes = versions.filter((v) => v.est_active && v.id !== id).map((v) => v.id);
    const erreur = "Impossible d'activer la version.";
    if (precedentes.length) {
        lire(
            await supabase
                .from(TABLES.REGLE_JURY)
                .update({ est_active: false })
                .in('id', precedentes),
            erreur
        );
    }
    const { error } = await supabase
        .from(TABLES.REGLE_JURY)
        .update({
            est_active: true,
            
            updated_at: new Date().toISOString(),
        })
        .eq('id', id);
    if (error) {
        // On rétablit l'ancienne version pour ne pas rester sans règle active
        if (precedentes.length) {
            await supabase
                .from(TABLES.REGLE_JURY)
                .update({ est_active: true })
                .in('id', precedentes);
        }
        throw createHttpError(500, erreur);
    }
}

export async function creerVersion(
    user,
    payload = {},
    { ipAddress = null } = {},
    supabaseClient
) {
    const supabase = supabaseClient || getSupabaseClient();
    const versions = await chargerVersions(supabase);
    const version = texte(payload.version, 'Le numéro de version', 30);
    if (versions.some((v) => String(v.version) === version)) {
        throw createHttpError(409, `La version ${version} existe déjà.`);
    }
    const base = versions.find((v) => v.est_active) || REGLES_JURY_DEFAUT;
    const regle = {
        ...construireRegle(payload, base),
        version,
        nom: texte(payload.nom, 'Le nom', 200),
        est_active: false,
    };

    const creee = lire(
        await supabase.from(TABLES.REGLE_JURY).insert(regle).select('*').single(),
        'Impossible de créer la version.'
    );
    if (payload.activer === true) await activer(creee.id, versions, supabase);
    await auditer(user, 'CREATION_REGLE_JURY', creee.id, regle, ipAddress, supabase);
    return { ok: true, id: creee.id };
}

async function chargerVersion(id, supabase) {
    const versions = await chargerVersions(supabase);
    const version = versions.find((v) => String(v.id) === String(id));
    if (!version) throw createHttpError(404, 'Version introuvable.');
    return { version, versions };
}

export async function modifierVersion(
    user,
    id,
    payload = {},
    { ipAddress = null } = {},
    supabaseClient
) {
    const supabase = supabaseClient || getSupabaseClient();
    const { version } = await chargerVersion(id, supabase);
    if ((await versionsUtilisees(supabase)).has(version.id)) {
        throw createHttpError(
            409,
            'Cette version a déjà été appliquée à un jury : publiez une nouvelle version.'
        );
    }
    const changements = {
        ...construireRegle(payload, { ...REGLES_JURY_DEFAUT, ...version }),
        nom: texte(payload.nom ?? version.nom, 'Le nom', 200),
        updated_at: new Date().toISOString(),
    };
    lire(
        await supabase.from(TABLES.REGLE_JURY).update(changements).eq('id', version.id),
        'Impossible de modifier la version.'
    );
    await auditer(user, 'MODIFICATION_REGLE_JURY', version.id, changements, ipAddress, supabase);
    return { ok: true };
}

export async function activerVersion(user, id, { ipAddress = null } = {}, supabaseClient) {
    const supabase = supabaseClient || getSupabaseClient();
    const { version, versions } = await chargerVersion(id, supabase);
    await activer(version.id, versions, supabase);
    await auditer(
        user,
        'ACTIVATION_REGLE_JURY',
        version.id,
        { version: version.version },
        ipAddress,
        supabase
    );
    return { ok: true };
}
