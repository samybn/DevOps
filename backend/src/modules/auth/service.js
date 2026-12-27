import { ROLE_HOME_PATHS, ROLES_VALIDES } from '../../config/auth.js';
import { COLUMNS, TABLES } from '../../config/schema.js';
import { getSupabaseClient } from '../../config/supabase.js';
import { mapProfileToUser, signSessionToken } from '../../middlewares/auth.js';
import { enregistrerAudit } from '../../services/audit.js';
import { creerNotificationsPourPlusieurs } from '../../services/notifications.js';
import { createHttpError } from '../../utils/httpError.js';
import {
    hashPassword,
    validatePasswordStrength,
    verifyPassword,
} from '../../utils/password.js';
import {
    PASSWORD_LINK_PURPOSES,
    decoderTokenMotDePasse,
    envoyerLienMotDePasse,
    verifierTokenMotDePasse,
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

    if (
        profileRow &&
        !profileRow.actif &&
        profileRow.preferences?.demande_compte?.statut === 'EN_ATTENTE'
    ) {
        throw createHttpError(
            403,
            'Votre demande de compte est en attente de validation par l’administrateur.'
        );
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

    const provider = result.emailResult?.provider || 'mock';
    return {
        ok: true,
        userId: userRow.id,
        email: userRow.email,
        expiresIn: result.expiresIn,
        provider,
        ...(provider === 'mock' ? { activationUrl: result.url } : {}),
    };
}

const ROLES_DEMANDABLES = ROLES_VALIDES.filter((r) => r !== 'admin');
const GRADES_VALIDES = ['Professeur', 'MCA', 'MCB', 'Docteur', 'Autre'];
const DATE_ISO_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Enregistre une demande de création de compte (sans authentification).
 * - Crée `users` (password_hash = null) + `profile` (actif = false, preferences.demande_compte = EN_ATTENTE).
 * - Interdit formellement de demander le rôle `admin`.
 * - Notifie tous les administrateurs actifs.
 */
export async function requestAccount(payload = {}, ipAddress = null, deps = {}) {
    const email = normaliserEmail(payload.email);
    const nom = String(payload.nom || '').trim();
    const prenom = String(payload.prenom || '').trim();
    const role = String(payload.role || '').trim().toLowerCase();
    const etablissement = String(payload.etablissement || '').trim();
    const departement = String(payload.departement || '').trim();
    const laboratoire = String(payload.laboratoire || '').trim() || null;
    const matricule = String(payload.matricule || '').trim();
    const dateNaissance = String(payload.date_naissance || '').trim();
    const telephone = String(payload.telephone || '').trim() || null;
    const motif = String(payload.motif || '').trim() || null;
    const grade = payload.grade ? String(payload.grade).trim() : null;
    const hdr = Boolean(payload.hdr);

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw createHttpError(400, 'Veuillez fournir une adresse e-mail valide.');
    }
    if (!nom || !prenom) {
        throw createHttpError(400, 'Le nom et le prénom sont requis.');
    }
    if (role === 'admin') {
        throw createHttpError(
            403,
            "Il n'est pas possible de demander un compte administrateur."
        );
    }
    if (!ROLES_DEMANDABLES.includes(role)) {
        throw createHttpError(
            400,
            `Rôle invalide. Rôles autorisés : ${ROLES_DEMANDABLES.join(', ')}.`
        );
    }
    if (grade && !GRADES_VALIDES.includes(grade)) {
        throw createHttpError(
            400,
            `Grade invalide. Valeurs autorisées : ${GRADES_VALIDES.join(', ')}.`
        );
    }
    if (!etablissement || !departement) {
        throw createHttpError(
            400,
            "L'établissement et le département sont requis."
        );
    }
    if (!matricule) {
        throw createHttpError(400, 'Le matricule est requis.');
    }
    if (!DATE_ISO_REGEX.test(dateNaissance)) {
        throw createHttpError(
            400,
            'La date de naissance doit être au format AAAA-MM-JJ.'
        );
    }

    const supabase = deps.supabaseClient || getSupabaseClient();

    const { data: existingUser, error: exErr } = await supabase
        .from(TABLES.USERS)
        .select('id')
        .eq('email', email)
        .maybeSingle();

    if (exErr) {
        throw createHttpError(
            500,
            "Erreur serveur lors de la vérification de l'adresse e-mail."
        );
    }
    if (existingUser) {
        throw createHttpError(
            409,
            'Un compte ou une demande existe déjà avec cette adresse e-mail.'
        );
    }

    const { data: createdUser, error: userInsertErr } = await supabase
        .from(TABLES.USERS)
        .insert({
            email,
            password_hash: null,
        })
        .select('id, email')
        .single();

    if (userInsertErr || !createdUser) {
        throw createHttpError(
            userInsertErr?.code === '23505' ? 409 : 500,
            userInsertErr?.code === '23505'
                ? 'Un compte ou une demande existe déjà avec cette adresse e-mail.'
                : 'Impossible d’enregistrer la demande de compte.'
        );
    }

    const nowIso = new Date().toISOString();
    const { data: createdProfile, error: profInsertErr } = await supabase
        .from(TABLES.PROFILE)
        .insert({
            id: createdUser.id,
            email,
            nom,
            prenom,
            role,
            grade,
            [COLUMNS.PROFILE_HDR]: hdr,
            etablissement,
            departement,
            laboratoire,
            matricule,
            date_naissance: dateNaissance,
            telephone,
            actif: false,
            preferences: {
                notifications: true,
                langue: 'fr',
                theme: 'clair',
                demande_compte: {
                    statut: 'EN_ATTENTE',
                    date: nowIso,
                    ...(motif ? { motif } : {}),
                },
            },
            updated_at: nowIso,
        })
        .select('id, email, nom, prenom, role')
        .single();

    if (profInsertErr) {
        // Rollback de la ligne users si l'insertion profile échoue
        await supabase.from(TABLES.USERS).delete().eq('id', createdUser.id);
        throw createHttpError(
            profInsertErr?.code === '23505' ? 409 : 500,
            profInsertErr?.code === '23505'
                ? 'Un profil avec cet e-mail ou ce matricule existe déjà.'
                : 'Impossible d’enregistrer le profil de la demande.'
        );
    }

    // Notifier les administrateurs actifs (non bloquant en cas d'échec mineur)
    try {
        const { data: admins } = await supabase
            .from(TABLES.PROFILE)
            .select('id')
            .eq('role', 'admin')
            .eq('actif', true);

        const adminIds = (admins || []).map((a) => a.id);
        if (adminIds.length > 0) {
            await creerNotificationsPourPlusieurs(
                adminIds,
                {
                    titre: 'Nouvelle demande de compte',
                    message: `${prenom} ${nom} (${role}) a demandé la création d’un compte (${email}).`,
                    type: 'info',
                    lien: '/admin/utilisateurs',
                },
                supabase
            );
        }
    } catch (notifErr) {
        console.warn('Notification admin ignorée :', notifErr.message);
    }

    await enregistrerAudit(
        {
            userId: null,
            action: 'DEMANDE_COMPTE',
            entite: TABLES.PROFILE,
            entiteId: createdUser.id,
            details: { email, role, etablissement, departement },
            ipAddress,
        },
        supabase
    );

    return {
        ok: true,
        demande: createdProfile,
        message:
            'Votre demande de compte a bien été enregistrée. L’administrateur va la vérifier et vous transmettre vos accès.',
    };
}

const FORGOT_PASSWORD_NEUTRAL_MESSAGE =
    'Si cette adresse correspond à un compte actif, un lien vient de vous être envoyé.';

/**
 * Demande de lien de mot de passe (répond toujours de façon neutre pour éviter l'énumération d'e-mails).
 * - Si le compte n'est pas encore activé (password_hash === null) -> lien d'activation 48 h.
 * - Sinon -> lien de réinitialisation 30 min.
 */
export async function requestPasswordReset({ email, ipAddress = null }, deps = {}) {
    const cleanEmail = normaliserEmail(email);
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        throw createHttpError(400, 'Veuillez fournir une adresse e-mail valide.');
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
            'Erreur serveur lors de la demande de réinitialisation.'
        );
    }

    if (!userRow) {
        return { ok: true, message: FORGOT_PASSWORD_NEUTRAL_MESSAGE };
    }

    const { data: profileRow, error: profErr } = await supabase
        .from(TABLES.PROFILE)
        .select('nom, prenom, actif')
        .eq('id', userRow.id)
        .maybeSingle();

    if (profErr) {
        throw createHttpError(
            500,
            'Erreur serveur lors du chargement du profil.'
        );
    }

    if (!profileRow || !profileRow.actif) {
        return { ok: true, message: FORGOT_PASSWORD_NEUTRAL_MESSAGE };
    }

    const purpose = userRow.password_hash
        ? PASSWORD_LINK_PURPOSES.RESET
        : PASSWORD_LINK_PURPOSES.ACTIVATION;

    const result = await envoyerLienMotDePasse(
        {
            id: userRow.id,
            email: userRow.email,
            password_hash: userRow.password_hash,
            nom: profileRow.nom || '',
            prenom: profileRow.prenom || '',
        },
        purpose,
        deps.emailOptions || {}
    );

    await enregistrerAudit(
        {
            userId: userRow.id,
            action:
                purpose === PASSWORD_LINK_PURPOSES.ACTIVATION
                    ? 'DEMANDE_ACTIVATION'
                    : 'DEMANDE_RESET_MOT_DE_PASSE',
            entite: TABLES.USERS,
            entiteId: userRow.id,
            details: {
                purpose,
                expiresIn: result.expiresIn,
                provider: result.emailResult?.provider,
            },
            ipAddress,
        },
        supabase
    );

    return { ok: true, message: FORGOT_PASSWORD_NEUTRAL_MESSAGE };
}

/**
 * Définit un nouveau mot de passe à partir d'un token signé (activation 48 h OU reset 30 min).
 */
export async function resetPasswordWithToken(
    { token, newPassword, ipAddress = null },
    deps = {}
) {
    const strength = validatePasswordStrength(newPassword);
    if (!strength.ok) {
        throw createHttpError(400, strength.error);
    }

    const jwtOptions = deps.jwtSecret ? { secret: deps.jwtSecret } : {};
    const decoded = decoderTokenMotDePasse(token, jwtOptions);

    const supabase = deps.supabaseClient || getSupabaseClient();

    const { data: userRow, error: userErr } = await supabase
        .from(TABLES.USERS)
        .select('id, email, password_hash')
        .eq('id', decoded.sub)
        .maybeSingle();

    if (userErr) {
        throw createHttpError(
            500,
            'Erreur serveur lors de la vérification du compte.'
        );
    }
    if (!userRow) {
        throw createHttpError(400, 'Ce lien ne correspond à aucun compte valide.');
    }

    const payload = verifierTokenMotDePasse(token, userRow, jwtOptions);

    const { data: profileRow, error: profErr } = await supabase
        .from(TABLES.PROFILE)
        .select('actif')
        .eq('id', userRow.id)
        .maybeSingle();

    if (profErr) {
        throw createHttpError(
            500,
            'Erreur serveur lors de la vérification du profil.'
        );
    }
    if (!profileRow || !profileRow.actif) {
        throw createHttpError(
            403,
            'Ce compte est désactivé. Contactez l’administration.'
        );
    }

    const newHash = hashPassword(newPassword);
    const { error: updateErr } = await supabase
        .from(TABLES.USERS)
        .update({ password_hash: newHash })
        .eq('id', userRow.id);

    if (updateErr) {
        throw createHttpError(
            500,
            'Impossible de mettre à jour le mot de passe.'
        );
    }

    const estActivation = payload.purpose === PASSWORD_LINK_PURPOSES.ACTIVATION;
    await enregistrerAudit(
        {
            userId: userRow.id,
            action: estActivation ? 'ACTIVATION_COMPTE' : 'RESET_MOT_DE_PASSE',
            entite: TABLES.USERS,
            entiteId: userRow.id,
            details: { purpose: payload.purpose },
            ipAddress,
        },
        supabase
    );

    return {
        ok: true,
        mode: payload.purpose,
        message: estActivation
            ? 'Votre compte est activé. Vous pouvez maintenant vous connecter.'
            : 'Votre mot de passe a été réinitialisé. Vous pouvez maintenant vous connecter.',
    };
}

/**
 * Permet à un utilisateur connecté de changer son mot de passe depuis /profil.
 */
export async function changePasswordForUser(
    { userId, currentPassword, newPassword, ipAddress = null },
    deps = {}
) {
    if (typeof currentPassword !== 'string' || !currentPassword) {
        throw createHttpError(400, 'Le mot de passe actuel est requis.');
    }

    const strength = validatePasswordStrength(newPassword);
    if (!strength.ok) {
        throw createHttpError(400, strength.error);
    }

    if (currentPassword === newPassword) {
        throw createHttpError(
            400,
            'Le nouveau mot de passe doit être différent de l’ancien.'
        );
    }

    const supabase = deps.supabaseClient || getSupabaseClient();

    const { data: userRow, error: userErr } = await supabase
        .from(TABLES.USERS)
        .select('id, email, password_hash')
        .eq('id', userId)
        .maybeSingle();

    if (userErr) {
        throw createHttpError(
            500,
            'Erreur serveur lors de la vérification du compte.'
        );
    }
    if (!userRow || !userRow.password_hash) {
        throw createHttpError(400, 'Impossible de modifier ce mot de passe.');
    }

    const { valid } = verifyPassword(currentPassword, userRow.password_hash);
    if (!valid) {
        throw createHttpError(400, 'Le mot de passe actuel est incorrect.');
    }

    const newHash = hashPassword(newPassword);
    const { error: updateErr } = await supabase
        .from(TABLES.USERS)
        .update({ password_hash: newHash })
        .eq('id', userId);

    if (updateErr) {
        throw createHttpError(
            500,
            'Impossible de mettre à jour le mot de passe.'
        );
    }

    await enregistrerAudit(
        {
            userId,
            action: 'CHANGEMENT_MOT_DE_PASSE',
            entite: TABLES.USERS,
            entiteId: userId,
            details: null,
            ipAddress,
        },
        supabase
    );

    return {
        ok: true,
        message: 'Votre mot de passe a été modifié avec succès.',
    };
}
