import { ROLES_VALIDES } from '../../../config/auth.js';
import { COLUMNS, TABLES } from '../../../config/schema.js';
import { getSupabaseClient } from '../../../config/supabase.js';
import { mapProfileToUser } from '../../../middlewares/auth.js';
import { enregistrerAudit } from '../../../services/audit.js';
import { envoyerEmail } from '../../../services/email.js';
import { creerNotification } from '../../../services/notifications.js';
import { createHttpError } from '../../../utils/httpError.js';
import {
    hashPassword,
    validatePasswordStrength,
} from '../../../utils/password.js';
import {
    PASSWORD_LINK_PURPOSES,
    envoyerLienMotDePasse,
} from '../../../utils/passwordLink.js';

const GRADES_VALIDES = ['Professeur', 'MCA', 'MCB', 'Docteur', 'Autre'];
const DATE_ISO_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function normaliserEmail(email) {
    return String(email || '').trim().toLowerCase();
}

function estDemandeEnAttente(profile) {
    return (
        Boolean(profile) &&
        !profile.actif &&
        profile.preferences?.demande_compte?.statut === 'EN_ATTENTE'
    );
}

function mapAdminUser(profile, userRow) {
    const base = mapProfileToUser(profile);
    const hasPassword = Boolean(userRow?.password_hash);
    const demandeEnAttente = estDemandeEnAttente(profile);
    const statutCompte = demandeEnAttente
        ? 'en_attente'
        : !base.actif
          ? 'inactif'
          : !hasPassword
            ? 'non_active'
            : 'actif';

    return {
        ...base,
        created_at: userRow?.created_at || null,
        hasPassword,
        demandeEnAttente,
        demande: profile.preferences?.demande_compte || null,
        statutCompte,
    };
}

function validateUserFields(payload, { isCreate = false } = {}) {
    const result = {};

    if (isCreate || Object.prototype.hasOwnProperty.call(payload, 'email')) {
        const email = normaliserEmail(payload.email);
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            throw createHttpError(400, 'Adresse e-mail invalide.');
        }
        result.email = email;
    }

    if (isCreate || Object.prototype.hasOwnProperty.call(payload, 'nom')) {
        const nom = String(payload.nom || '').trim();
        if (!nom) throw createHttpError(400, 'Le nom est requis.');
        result.nom = nom;
    }

    if (isCreate || Object.prototype.hasOwnProperty.call(payload, 'prenom')) {
        const prenom = String(payload.prenom || '').trim();
        if (!prenom) throw createHttpError(400, 'Le prénom est requis.');
        result.prenom = prenom;
    }

    if (isCreate || Object.prototype.hasOwnProperty.call(payload, 'role')) {
        const role = String(payload.role || '').trim().toLowerCase();
        if (!ROLES_VALIDES.includes(role)) {
            throw createHttpError(
                400,
                `Rôle invalide. Valeurs autorisées : ${ROLES_VALIDES.join(', ')}.`
            );
        }
        result.role = role;
    }

    if (Object.prototype.hasOwnProperty.call(payload, 'grade')) {
        const grade = payload.grade ? String(payload.grade).trim() : null;
        if (grade && !GRADES_VALIDES.includes(grade)) {
            throw createHttpError(
                400,
                `Grade invalide. Valeurs autorisées : ${GRADES_VALIDES.join(', ')}.`
            );
        }
        result.grade = grade;
    }

    if (Object.prototype.hasOwnProperty.call(payload, 'hdr')) {
        result[COLUMNS.PROFILE_HDR] = Boolean(payload.hdr);
    }

    if (
        isCreate ||
        Object.prototype.hasOwnProperty.call(payload, 'etablissement')
    ) {
        const etab = String(payload.etablissement || '').trim();
        if (!etab) throw createHttpError(400, "L'établissement est requis.");
        result.etablissement = etab;
    }

    if (
        isCreate ||
        Object.prototype.hasOwnProperty.call(payload, 'departement')
    ) {
        const dept = String(payload.departement || '').trim();
        if (!dept) throw createHttpError(400, 'Le département est requis.');
        result.departement = dept;
    }

    if (Object.prototype.hasOwnProperty.call(payload, 'laboratoire')) {
        result.laboratoire = payload.laboratoire
            ? String(payload.laboratoire).trim()
            : null;
    }

    if (
        isCreate ||
        Object.prototype.hasOwnProperty.call(payload, 'matricule')
    ) {
        const matricule = String(payload.matricule || '').trim();
        if (!matricule) throw createHttpError(400, 'Le matricule est requis.');
        result.matricule = matricule;
    }

    if (
        isCreate ||
        Object.prototype.hasOwnProperty.call(payload, 'date_naissance')
    ) {
        const dob = String(payload.date_naissance || '').trim();
        if (!DATE_ISO_REGEX.test(dob)) {
            throw createHttpError(
                400,
                'La date de naissance doit être au format AAAA-MM-JJ.'
            );
        }
        result.date_naissance = dob;
    }

    if (Object.prototype.hasOwnProperty.call(payload, 'telephone')) {
        result.telephone = payload.telephone
            ? String(payload.telephone).trim()
            : null;
    }

    if (Object.prototype.hasOwnProperty.call(payload, 'actif')) {
        if (typeof payload.actif !== 'boolean') {
            throw createHttpError(400, 'Le champ actif doit être un booléen.');
        }
        result.actif = payload.actif;
    }

    return result;
}

export async function listerUtilisateurs(filters = {}, supabaseClient) {
    const supabase = supabaseClient || getSupabaseClient();

    const [{ data: profiles, error: pErr }, { data: users, error: uErr }] =
        await Promise.all([
            supabase
                .from(TABLES.PROFILE)
                .select('*')
                .order('updated_at', { ascending: false }),
            supabase.from(TABLES.USERS).select('id, email, password_hash, created_at'),
        ]);

    if (pErr || uErr) {
        throw createHttpError(
            500,
            'Impossible de charger la liste des utilisateurs.'
        );
    }

    const userMap = new Map((users || []).map((u) => [u.id, u]));
    const allItems = (profiles || []).map((p) =>
        mapAdminUser(p, userMap.get(p.id))
    );

    const stats = {
        total: allItems.length,
        enAttente: allItems.filter((u) => u.statutCompte === 'en_attente')
            .length,
        actifs: allItems.filter((u) => u.statutCompte === 'actif').length,
        nonActives: allItems.filter((u) => u.statutCompte === 'non_active')
            .length,
        inactifs: allItems.filter((u) => u.statutCompte === 'inactif').length,
    };

    let filtered = allItems;
    if (filters.role && ROLES_VALIDES.includes(filters.role)) {
        filtered = filtered.filter((u) => u.role === filters.role);
    }
    if (filters.statut) {
        const s = String(filters.statut).toLowerCase();
        if (['en_attente', 'actif', 'non_active', 'inactif'].includes(s)) {
            filtered = filtered.filter((u) => u.statutCompte === s);
        }
    }
    if (filters.q) {
        const q = String(filters.q).trim().toLowerCase();
        filtered = filtered.filter((u) =>
            `${u.prenom} ${u.nom} ${u.email} ${u.role} ${u.matricule || ''} ${u.etablissement || ''}`
                .toLowerCase()
                .includes(q)
        );
    }

    return { utilisateurs: filtered, stats };
}

export async function creerUtilisateurParAdmin(
    payload = {},
    adminId = null,
    ipAddress = null,
    deps = {}
) {
    const fields = validateUserFields(payload, { isCreate: true });
    const modeAcces =
        payload.modeAcces === 'activation' ? 'activation' : 'password';

    let passwordHash = null;
    if (modeAcces === 'password') {
        const strength = validatePasswordStrength(payload.password);
        if (!strength.ok) {
            throw createHttpError(400, strength.error);
        }
        passwordHash = hashPassword(payload.password);
    }

    const supabase = deps.supabaseClient || getSupabaseClient();

    const { data: existingUser } = await supabase
        .from(TABLES.USERS)
        .select('id')
        .eq('email', fields.email)
        .maybeSingle();

    if (existingUser) {
        throw createHttpError(
            409,
            'Un compte existe déjà avec cette adresse e-mail.'
        );
    }

    const { data: createdUser, error: uErr } = await supabase
        .from(TABLES.USERS)
        .insert({
            email: fields.email,
            password_hash: passwordHash,
        })
        .select('id, email, password_hash, created_at')
        .single();

    if (uErr || !createdUser) {
        throw createHttpError(
            uErr?.code === '23505' ? 409 : 500,
            uErr?.code === '23505'
                ? 'Un compte existe déjà avec cette adresse e-mail.'
                : "Impossible de créer l'utilisateur."
        );
    }

    const nowIso = new Date().toISOString();
    const { data: createdProfile, error: pErr } = await supabase
        .from(TABLES.PROFILE)
        .insert({
            id: createdUser.id,
            email: fields.email,
            nom: fields.nom,
            prenom: fields.prenom,
            role: fields.role,
            grade: fields.grade ?? null,
            [COLUMNS.PROFILE_HDR]: fields[COLUMNS.PROFILE_HDR] ?? false,
            etablissement: fields.etablissement,
            departement: fields.departement,
            laboratoire: fields.laboratoire ?? null,
            matricule: fields.matricule,
            date_naissance: fields.date_naissance,
            telephone: fields.telephone ?? null,
            actif: true,
            preferences: {
                notifications: true,
                langue: 'fr',
                theme: 'clair',
            },
            updated_at: nowIso,
        })
        .select('*')
        .single();

    if (pErr) {
        await supabase.from(TABLES.USERS).delete().eq('id', createdUser.id);
        throw createHttpError(
            pErr?.code === '23505' ? 409 : 500,
            pErr?.code === '23505'
                ? 'Un profil avec cet e-mail ou ce matricule existe déjà.'
                : 'Impossible de créer le profil utilisateur.'
        );
    }

    let activationInfo = null;
    if (modeAcces === 'activation') {
        const resLien = await envoyerLienMotDePasse(
            {
                id: createdUser.id,
                email: createdUser.email,
                password_hash: null,
                nom: createdProfile.nom,
                prenom: createdProfile.prenom,
            },
            PASSWORD_LINK_PURPOSES.ACTIVATION,
            deps.emailOptions || {}
        );
        const provider = resLien.emailResult?.provider || 'mock';
        activationInfo = {
            expiresIn: resLien.expiresIn,
            provider,
            ...(provider === 'mock' ? { activationUrl: resLien.url } : {}),
        };
    }

    await enregistrerAudit(
        {
            userId: adminId,
            action: 'CREATION_UTILISATEUR',
            entite: TABLES.PROFILE,
            entiteId: createdUser.id,
            details: {
                email: createdUser.email,
                role: createdProfile.role,
                modeAcces,
            },
            ipAddress,
        },
        supabase
    );

    return {
        ok: true,
        utilisateur: mapAdminUser(createdProfile, createdUser),
        ...(activationInfo ? { activation: activationInfo } : {}),
    };
}

export async function approuverDemandeCompte(
    userId,
    payload = {},
    adminId = null,
    ipAddress = null,
    deps = {}
) {
    const modeAcces =
        payload.modeAcces === 'activation' ? 'activation' : 'password';

    let passwordHash = null;
    if (modeAcces === 'password') {
        const strength = validatePasswordStrength(payload.password);
        if (!strength.ok) {
            throw createHttpError(400, strength.error);
        }
        passwordHash = hashPassword(payload.password);
    }

    const supabase = deps.supabaseClient || getSupabaseClient();

    const { data: profileRow, error: pErr } = await supabase
        .from(TABLES.PROFILE)
        .select('*')
        .eq('id', userId)
        .maybeSingle();

    if (pErr) {
        throw createHttpError(500, 'Impossible de charger la demande.');
    }
    if (!profileRow) {
        throw createHttpError(404, 'Demande de compte introuvable.');
    }
    if (!estDemandeEnAttente(profileRow)) {
        throw createHttpError(
            400,
            "Ce compte n'est pas une demande en attente de validation."
        );
    }

    const { data: userRow, error: uErr } = await supabase
        .from(TABLES.USERS)
        .select('id, email, password_hash, created_at')
        .eq('id', userId)
        .single();

    if (uErr || !userRow) {
        throw createHttpError(404, 'Compte utilisateur introuvable.');
    }

    if (modeAcces === 'password') {
        const { error: updUserErr } = await supabase
            .from(TABLES.USERS)
            .update({ password_hash: passwordHash })
            .eq('id', userId);
        if (updUserErr) {
            throw createHttpError(
                500,
                'Impossible d’enregistrer le mot de passe du compte.'
            );
        }
        userRow.password_hash = passwordHash;
    }

    const nowIso = new Date().toISOString();
    const updatedPrefs = {
        ...(profileRow.preferences || {}),
        demande_compte: {
            ...(profileRow.preferences?.demande_compte || {}),
            statut: 'APPROUVEE',
            valide_le: nowIso,
            valide_par: adminId,
        },
    };

    const { data: updatedProfile, error: updProfErr } = await supabase
        .from(TABLES.PROFILE)
        .update({
            actif: true,
            preferences: updatedPrefs,
            updated_at: nowIso,
        })
        .eq('id', userId)
        .select('*')
        .single();

    if (updProfErr) {
        throw createHttpError(500, "Impossible d'activer le profil.");
    }

    let activationInfo = null;
    if (modeAcces === 'activation') {
        const resLien = await envoyerLienMotDePasse(
            {
                id: userRow.id,
                email: userRow.email,
                password_hash: userRow.password_hash,
                nom: updatedProfile.nom,
                prenom: updatedProfile.prenom,
            },
            PASSWORD_LINK_PURPOSES.ACTIVATION,
            deps.emailOptions || {}
        );
        const provider = resLien.emailResult?.provider || 'mock';
        activationInfo = {
            expiresIn: resLien.expiresIn,
            provider,
            ...(provider === 'mock' ? { activationUrl: resLien.url } : {}),
        };
    } else {
        try {
            await envoyerEmail(
                {
                    to: userRow.email,
                    subject: 'Votre compte a été validé — Soutenances de Doctorat',
                    text: `Bonjour ${updatedProfile.prenom} ${updatedProfile.nom},\n\nVotre demande de compte (${updatedProfile.role}) a été approuvée par l'administrateur.\nVous pouvez maintenant vous connecter avec votre adresse ${userRow.email} et le mot de passe communiqué par l'administration.`,
                    html: `<p>Bonjour <strong>${updatedProfile.prenom} ${updatedProfile.nom}</strong>,</p><p>Votre demande de compte (<strong>${updatedProfile.role}</strong>) a été approuvée.</p><p>Vous pouvez maintenant vous connecter avec l'adresse <strong>${userRow.email}</strong> et le mot de passe communiqué par l'administration.</p>`,
                },
                deps.emailOptions || {}
            );
        } catch (emailErr) {
            console.warn('Email validation ignoré :', emailErr.message);
        }
    }

    try {
        await creerNotification(
            {
                userId,
                titre: 'Compte validé',
                message:
                    'Bienvenue sur le portail Soutenances de Doctorat. Votre compte est désormais actif.',
                type: 'success',
                lien: '/profil',
            },
            supabase
        );
    } catch (notifErr) {
        console.warn('Notification bienvenue ignorée :', notifErr.message);
    }

    await enregistrerAudit(
        {
            userId: adminId,
            action: 'APPROBATION_COMPTE',
            entite: TABLES.PROFILE,
            entiteId: userId,
            details: { email: userRow.email, role: updatedProfile.role, modeAcces },
            ipAddress,
        },
        supabase
    );

    return {
        ok: true,
        utilisateur: mapAdminUser(updatedProfile, userRow),
        ...(activationInfo ? { activation: activationInfo } : {}),
    };
}

export async function refuserDemandeCompte(
    userId,
    { motif = null } = {},
    adminId = null,
    ipAddress = null,
    deps = {}
) {
    const supabase = deps.supabaseClient || getSupabaseClient();

    const { data: profileRow, error: pErr } = await supabase
        .from(TABLES.PROFILE)
        .select('*')
        .eq('id', userId)
        .maybeSingle();

    if (pErr) {
        throw createHttpError(500, 'Impossible de charger la demande.');
    }
    if (!profileRow) {
        throw createHttpError(404, 'Demande de compte introuvable.');
    }
    if (!estDemandeEnAttente(profileRow)) {
        throw createHttpError(
            400,
            'Seule une demande en attente peut être refusée et supprimée.'
        );
    }

    const { error: delProfErr } = await supabase
        .from(TABLES.PROFILE)
        .delete()
        .eq('id', userId);
    if (delProfErr) {
        throw createHttpError(
            500,
            'Impossible de supprimer le profil en attente.'
        );
    }

    const { error: delUserErr } = await supabase
        .from(TABLES.USERS)
        .delete()
        .eq('id', userId);
    if (delUserErr) {
        throw createHttpError(
            500,
            "Impossible de supprimer le compte en attente."
        );
    }

    try {
        const raison = motif ? `\nMotif : ${motif}` : '';
        await envoyerEmail(
            {
                to: profileRow.email,
                subject: 'Votre demande de compte — Soutenances de Doctorat',
                text: `Bonjour ${profileRow.prenom} ${profileRow.nom},\n\nVotre demande de création de compte sur le portail Soutenances de Doctorat n'a pas été retenue.${raison}\n\nPour plus d'informations, contactez l'administration.`,
            },
            deps.emailOptions || {}
        );
    } catch (emailErr) {
        console.warn('Email refus ignoré :', emailErr.message);
    }

    await enregistrerAudit(
        {
            userId: adminId,
            action: 'REFUS_DEMANDE_COMPTE',
            entite: TABLES.PROFILE,
            entiteId: userId,
            details: { email: profileRow.email, role: profileRow.role, motif },
            ipAddress,
        },
        supabase
    );

    return { ok: true, id: userId };
}

export async function modifierUtilisateurParAdmin(
    userId,
    payload = {},
    adminId = null,
    ipAddress = null,
    deps = {}
) {
    const updates = validateUserFields(payload, { isCreate: false });
    delete updates.email; // L'e-mail sert d'identifiant de connexion

    if (Object.keys(updates).length === 0) {
        throw createHttpError(400, 'Aucune modification fournie.');
    }

    if (userId === adminId) {
        if (updates.actif === false) {
            throw createHttpError(
                400,
                'Vous ne pouvez pas désactiver votre propre compte administrateur.'
            );
        }
        if (updates.role && updates.role !== 'admin') {
            throw createHttpError(
                400,
                'Vous ne pouvez pas retirer votre propre rôle administrateur.'
            );
        }
    }

    updates.updated_at = new Date().toISOString();

    const supabase = deps.supabaseClient || getSupabaseClient();
    const { data: updatedProfile, error } = await supabase
        .from(TABLES.PROFILE)
        .update(updates)
        .eq('id', userId)
        .select('*')
        .maybeSingle();

    if (error) {
        throw createHttpError(
            500,
            "Impossible de mettre à jour l'utilisateur."
        );
    }
    if (!updatedProfile) {
        throw createHttpError(404, 'Utilisateur introuvable.');
    }

    const { data: userRow } = await supabase
        .from(TABLES.USERS)
        .select('id, email, password_hash, created_at')
        .eq('id', userId)
        .maybeSingle();

    await enregistrerAudit(
        {
            userId: adminId,
            action: 'MODIFICATION_UTILISATEUR',
            entite: TABLES.PROFILE,
            entiteId: userId,
            details: {
                champsModifies: Object.keys(updates).filter(
                    (k) => k !== 'updated_at'
                ),
            },
            ipAddress,
        },
        supabase
    );

    return { ok: true, utilisateur: mapAdminUser(updatedProfile, userRow) };
}

export async function definirMotDePasseParAdmin(
    userId,
    newPassword,
    adminId = null,
    ipAddress = null,
    deps = {}
) {
    const strength = validatePasswordStrength(newPassword);
    if (!strength.ok) {
        throw createHttpError(400, strength.error);
    }

    const supabase = deps.supabaseClient || getSupabaseClient();
    const { data: userRow, error: uErr } = await supabase
        .from(TABLES.USERS)
        .select('id, email')
        .eq('id', userId)
        .maybeSingle();

    if (uErr) {
        throw createHttpError(500, "Impossible de vérifier l'utilisateur.");
    }
    if (!userRow) {
        throw createHttpError(404, 'Utilisateur introuvable.');
    }

    const newHash = hashPassword(newPassword);
    const { error: updErr } = await supabase
        .from(TABLES.USERS)
        .update({ password_hash: newHash })
        .eq('id', userId);

    if (updErr) {
        throw createHttpError(
            500,
            'Impossible de mettre à jour le mot de passe.'
        );
    }

    await enregistrerAudit(
        {
            userId: adminId,
            action: 'DEFINIR_MOT_DE_PASSE_ADMIN',
            entite: TABLES.USERS,
            entiteId: userId,
            details: { email: userRow.email },
            ipAddress,
        },
        supabase
    );

    return {
        ok: true,
        message: 'Le mot de passe a été défini avec succès.',
    };
}
