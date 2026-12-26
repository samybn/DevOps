import { getSupabaseClient } from '../config/supabase.js';
import { BUCKETS } from '../config/schema.js';

export const SIGNED_URL_TTL_SECONDS = 60;

const BUCKETS_AUTORISES = new Set(Object.values(BUCKETS));

function validerBucket(bucket) {
    if (!bucket || !BUCKETS_AUTORISES.has(bucket)) {
        throw new Error(
            `Bucket Storage non autorisé : "${bucket}". Buckets valides : ${[...BUCKETS_AUTORISES].join(', ')}.`
        );
    }
}

function normaliserChemin(chemin) {
    if (!chemin || typeof chemin !== 'string') {
        throw new Error('Chemin de fichier Storage requis.');
    }
    const nettoye = chemin.trim().replaceAll('\\', '/').replace(/^\/+/, '');
    if (!nettoye || nettoye.split('/').some((part) => part === '..')) {
        throw new Error(`Chemin de fichier Storage invalide : "${chemin}".`);
    }
    return nettoye;
}

/**
 * Téléverse un fichier dans l'un des 5 buckets privés Supabase Storage.
 */
export async function uploaderFichier(
    { bucket, chemin, buffer, contentType = 'application/pdf', upsert = false },
    supabaseClient
) {
    validerBucket(bucket);
    const cheminValide = normaliserChemin(chemin);

    if (!buffer) {
        throw new Error('Le contenu binaire du fichier (buffer) est requis.');
    }

    const supabase = supabaseClient || getSupabaseClient();

    const { data, error } = await supabase.storage
        .from(bucket)
        .upload(cheminValide, buffer, {
            contentType,
            upsert,
        });

    if (error) {
        throw new Error(
            `Erreur upload Storage (${bucket}/${cheminValide}) : ${error.message}`
        );
    }

    return {
        bucket,
        path: data?.path || cheminValide,
    };
}

/**
 * Génère une URL signée temporaire (60 secondes par défaut) pour un fichier privé.
 */
export async function creerUrlSignee(
    { bucket, chemin, expiresInSeconds = SIGNED_URL_TTL_SECONDS },
    supabaseClient
) {
    validerBucket(bucket);
    const cheminValide = normaliserChemin(chemin);

    const ttl = Number(expiresInSeconds);
    if (!Number.isFinite(ttl) || ttl <= 0) {
        throw new Error("La durée d'expiration de l'URL signée doit être > 0.");
    }

    const supabase = supabaseClient || getSupabaseClient();

    const { data, error } = await supabase.storage
        .from(bucket)
        .createSignedUrl(cheminValide, ttl);

    if (error) {
        throw new Error(
            `Erreur génération URL signée (${bucket}/${cheminValide}) : ${error.message}`
        );
    }

    return {
        url: data.signedUrl,
        expiresIn: ttl,
    };
}

/**
 * Télécharge un fichier privé côté serveur (retourne un Buffer).
 */
export async function telechargerFichier({ bucket, chemin }, supabaseClient) {
    validerBucket(bucket);
    const cheminValide = normaliserChemin(chemin);

    const supabase = supabaseClient || getSupabaseClient();

    const { data, error } = await supabase.storage
        .from(bucket)
        .download(cheminValide);

    if (error) {
        throw new Error(
            `Erreur téléchargement Storage (${bucket}/${cheminValide}) : ${error.message}`
        );
    }

    const arrayBuffer = await data.arrayBuffer();
    return Buffer.from(arrayBuffer);
}

/**
 * Supprime un ou plusieurs fichiers dans un bucket privé.
 */
export async function supprimerFichier({ bucket, chemin }, supabaseClient) {
    validerBucket(bucket);
    const chemins = (Array.isArray(chemin) ? chemin : [chemin]).map(
        normaliserChemin
    );

    const supabase = supabaseClient || getSupabaseClient();

    const { data, error } = await supabase.storage.from(bucket).remove(chemins);

    if (error) {
        throw new Error(
            `Erreur suppression Storage (${bucket}) : ${error.message}`
        );
    }

    return data || [];
}
