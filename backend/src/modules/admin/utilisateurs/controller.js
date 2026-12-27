import { getClientIp } from '../../../services/audit.js';
import { envoyerLienActivationPourAdmin } from '../../auth/service.js';
import {
    approuverDemandeCompte,
    creerUtilisateurParAdmin,
    definirMotDePasseParAdmin,
    listerUtilisateurs,
    modifierUtilisateurParAdmin,
    refuserDemandeCompte,
} from './service.js';

export async function listUsers(req, res, next) {
    try {
        const result = await listerUtilisateurs({
            q: req.query?.q,
            role: req.query?.role,
            statut: req.query?.statut,
        });
        return res.status(200).json(result);
    } catch (err) {
        return next(err);
    }
}

export async function createUser(req, res, next) {
    try {
        const result = await creerUtilisateurParAdmin(
            req.body,
            req.user.id,
            getClientIp(req)
        );
        return res.status(201).json(result);
    } catch (err) {
        return next(err);
    }
}

export async function updateUser(req, res, next) {
    try {
        const result = await modifierUtilisateurParAdmin(
            req.params.id,
            req.body,
            req.user.id,
            getClientIp(req)
        );
        return res.status(200).json(result);
    } catch (err) {
        return next(err);
    }
}

export async function approveUser(req, res, next) {
    try {
        const result = await approuverDemandeCompte(
            req.params.id,
            req.body,
            req.user.id,
            getClientIp(req)
        );
        return res.status(200).json(result);
    } catch (err) {
        return next(err);
    }
}

export async function rejectUser(req, res, next) {
    try {
        const result = await refuserDemandeCompte(
            req.params.id,
            { motif: req.body?.motif || null },
            req.user.id,
            getClientIp(req)
        );
        return res.status(200).json(result);
    } catch (err) {
        return next(err);
    }
}

export async function setPassword(req, res, next) {
    try {
        const result = await definirMotDePasseParAdmin(
            req.params.id,
            req.body?.password,
            req.user.id,
            getClientIp(req)
        );
        return res.status(200).json(result);
    } catch (err) {
        return next(err);
    }
}

export async function sendActivationLink(req, res, next) {
    try {
        const result = await envoyerLienActivationPourAdmin({
            userId: req.params.id,
            adminId: req.user.id,
            ipAddress: getClientIp(req),
        });
        return res.status(200).json(result);
    } catch (err) {
        return next(err);
    }
}
