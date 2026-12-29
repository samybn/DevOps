import { COLUMNS, TABLES } from '../config/schema.js';
import { createHttpError } from '../utils/httpError.js';

/** Fonctions de lecture partagées par les modules Direction et Département. */

export function lire({ data, error }, message) {
    if (error) {
        // 22P02 : identifiant mal formé (ex. UUID invalide dans l'URL)
        if (error.code === '22P02') {
            throw createHttpError(404, 'Élément introuvable.');
        }
        console.error(`${message} ${error.message}`);
        throw createHttpError(500, message);
    }
    return data;
}

export function resumerProfil(profile) {
    if (!profile) return null;
    return {
        id: profile.id,
        nom_complet: `${profile.prenom || ''} ${profile.nom || ''}`.trim(),
        email: profile.email || null,
        grade: profile.grade || null,
        hdr: Boolean(profile[COLUMNS.PROFILE_HDR]),
        etablissement: profile.etablissement || null,
        departement: profile.departement || null,
        laboratoire: profile.laboratoire || null,
    };
}

export async function chargerProfils(ids, supabase) {
    const uniques = [...new Set((ids || []).filter(Boolean))];
    if (uniques.length === 0) return new Map();
    const data = lire(
        await supabase.from(TABLES.PROFILE).select('*').in('id', uniques),
        'Impossible de charger les profils liés.'
    );
    return new Map((data || []).map((p) => [p.id, resumerProfil(p)]));
}

export async function chargerThese(theseId, supabase) {
    const these = lire(
        await supabase.from(TABLES.THESE).select('*').eq('id', theseId).maybeSingle(),
        'Impossible de charger la thèse.'
    );
    if (!these) throw createHttpError(404, 'Thèse introuvable.');
    return these;
}

export async function chargerManuscrits(theseIds, supabase) {
    if (theseIds.length === 0) return [];
    return (
        lire(
            await supabase
                .from(TABLES.MANUSCRIT)
                .select('*')
                .in('these_id', theseIds)
                .order('created_at', { ascending: false }),
            'Impossible de charger les manuscrits.'
        ) || []
    );
}

export async function chargerMembresJury(theseIds, supabase) {
    if (theseIds.length === 0) return [];
    return (
        lire(
            await supabase
                .from(TABLES.JURY_MEMBER)
                .select('*')
                .in('these_id', theseIds)
                .order('created_at', { ascending: true }),
            'Impossible de charger la composition du jury.'
        ) || []
    );
}

/** Soumissions de jury, la plus récente en premier. */
export async function chargerValidations(theseIds, supabase) {
    if (theseIds.length === 0) return [];
    return (
        lire(
            await supabase
                .from(TABLES.JURY_VALIDATION)
                .select('*')
                .in('these_id', theseIds)
                .order('created_at', { ascending: false }),
            'Impossible de charger les soumissions de jury.'
        ) || []
    );
}
