import { ROLE_HOME_PATHS } from '../../config/auth.js';
import { TABLES } from '../../config/schema.js';
import { getSupabaseClient } from '../../config/supabase.js';
import { mapProfileToUser, signSessionToken } from '../../middlewares/auth.js';
import { enregistrerAudit } from '../../services/audit.js';
import { createHttpError } from '../../utils/httpError.js';
import { hashPassword, verifyPassword } from '../../utils/password.js';
import {
    PASSWORD_LINK_PURPOSES,
    envoyerLienMotDePasse,
} from '../../utils/passwordLink.js';

function normaliserEmail(email) {
    return String(email || '').trim().toLowerCase();
}

export async function loginUser(
    { email, password, ipAddress = null },
    deps = {}
) {
    const cleanEmail = normaliserEmail(email);
    if (!cleanEmail || typeof password !== 'string' || !password) {
        throw createHttpError(
            400,
            'Adresse e-mail et mot de passe requis.'
        );
    }

    const supabase = deps.supabaseClient || getSupabaseClient();

    const { data: userRow, error: userErr } = await supabase
        .from(TABLES.USERS)
        .select('id, email, password_hash')
        .eq('email', cleanEmail)
        .maybeSingle();

    if (userErr) {
        throw createHttpError(
            500,
            'Erreur serveur lors de la vérification des identifiants.'
        );
    }

    if (!userRow) {
        throw createHttpError(401, 'Adresse e-mail ou mot de passe incorrect.');
    }

    if (!userRow.password_hash) {
        throw createHttpError(
            403,
            "Ce compte n'est pas encore activé. Utilisez le lien reçu par e-mail ou demandez-en un nouveau."
        );
    }

    const { valid, needsRehash } = verifyPassword(
        password,
        userRow.password_hash
    );
    if (!valid) {
        throw createHttpError(401, 'Adresse e-mail ou mot de passe incorrect.');
    }

    const { data: profileRow, error: profErr } = await supabase
        .from(TABLES.PROFILE)
        .select('*')
        .eq('id', userRow.id)
        .maybeSingle();

    if (profErr) {
        throw createHttpError(
            500,
            'Erreur serveur lors du chargement du profil.'
        );
    }
    if (!profileRow) {
        throw createHttpError(401, 'Profil utilisateur introuvable.');
    }
    if (!profileRow.actif) {
        throw createHttpError(
            403,
            'Votre compte a été désactivé par l’administration.'
        );
    }

    // Migration transparente d'un ancien hash SHA-256 vers scrypt salé
    if (needsRehash) {
        const newHash = hashPassword(password);
        const { error: rehashErr } = await supabase
            .from(TABLES.USERS)
            .update({ password_hash: newHash })
            .eq('id', userRow.id);
        if (rehashErr) {
            console.warn(
                'Migration scrypt reportée pour',
                userRow.id,
                rehashErr.message
            );
        }
    }

    const user = mapProfileToUser(profileRow);
    const token = signSessionToken(user, { secret: deps.jwtSecret });

    await enregistrerAudit(
        {
            userId: user.id,
            action: 'CONNEXION',
            entite: TABLES.USERS,
            entiteId: user.id,
            details: { role: user.role },
            ipAddress,
        },
        supabase
    );

    return {
        token,
        user,
        redirectTo: ROLE_HOME_PATHS[user.role] || '/profil',
    };
}

export async function envoyerLienActivationPourAdmin(
    { userId = null, email = null, adminId = null, ipAddress = null },
    deps = {}
) {
    if (!userId && !email) {
        throw createHttpError(
            400,
            'Veuillez fournir userId ou email pour envoyer le lien d’activation.'
        );
    }

    const supabase = deps.supabaseClient || getSupabaseClient();

    let userQuery = supabase
        .from(TABLES.USERS)
        .select('id, email, password_hash');

    if (userId) {
        userQuery = userQuery.eq('id', userId);
    } else {
        userQuery = userQuery.eq('email', normaliserEmail(email));
    }

    const { data: userRow, error: userErr } = await userQuery.maybeSingle();
    if (userErr) {
        throw createHttpError(
            500,
            "Impossible de rechercher l'utilisateur."
        );
    }
    if (!userRow) {
        throw createHttpError(404, 'Utilisateur introuvable.');
    }

    const { data: profileRow, error: profErr } = await supabase
        .from(TABLES.PROFILE)
        .select('nom, prenom, actif')
        .eq('id', userRow.id)
        .maybeSingle();

    if (profErr) {
        throw createHttpError(500, 'Impossible de charger le profil.');
    }
    if (profileRow && !profileRow.actif) {
        throw createHttpError(
            400,
            "Impossible d'envoyer un lien à un compte désactivé."
        );
    }

    const result = await envoyerLienMotDePasse(
        {
            id: userRow.id,
            email: userRow.email,
            password_hash: userRow.password_hash,
            nom: profileRow?.nom || '',
            prenom: profileRow?.prenom || '',
        },
        PASSWORD_LINK_PURPOSES.ACTIVATION,
        deps.emailOptions || {}
    );

    await enregistrerAudit(
        {
            userId: adminId,
            action: 'ENVOI_ACTIVATION',
            entite: TABLES.USERS,
            entiteId: userRow.id,
            details: {
                email: userRow.email,
                expiresIn: result.expiresIn,
                provider: result.emailResult?.provider,
            },
            ipAddress,
        },
        supabase
    );

    return {
        ok: true,
        userId: userRow.id,
        email: userRow.email,
        expiresIn: result.expiresIn,
        provider: result.emailResult?.provider || 'mock',
    };
}
