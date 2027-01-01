import {
    ROLE_HOME_PATHS,
    SESSION_COOKIE_NAME,
    getSessionCookieOptions,
} from '../../config/auth.js';
import {
    extractSessionToken,
    revokerSessionsDepuisToken,
} from '../../middlewares/auth.js';
import { getClientIp } from '../../services/audit.js';
import {
    changePasswordForUser,
    envoyerLienActivationPourAdmin,
    loginUser,
    requestAccount,
    requestPasswordReset,
    resetPasswordWithToken,
} from './service.js';

export async function login(req, res, next) {
    try {
        const { email, password } = req.body || {};
        const result = await loginUser({
            email,
            password,
            ipAddress: getClientIp(req),
        });

        res.cookie(SESSION_COOKIE_NAME, result.token, getSessionCookieOptions());

        return res.status(200).json({
            user: result.user,
            redirectTo: result.redirectTo,
        });
    } catch (err) {
        return next(err);
    }
}

export async function logout(req, res) {
    const token = extractSessionToken(req);
    await revokerSessionsDepuisToken(token);

    const opts = getSessionCookieOptions();
    res.clearCookie(SESSION_COOKIE_NAME, {
        httpOnly: opts.httpOnly,
        sameSite: opts.sameSite,
        secure: opts.secure,
        path: opts.path,
    });
    return res.status(200).json({ ok: true });
}

export function me(req, res) {
    return res.status(200).json({
        user: req.user,
        redirectTo: ROLE_HOME_PATHS[req.user.role] || '/profil',
    });
}

export async function sendActivation(req, res, next) {
    try {
        const { userId, email } = req.body || {};
        const result = await envoyerLienActivationPourAdmin({
            userId,
            email,
            adminId: req.user.id,
            ipAddress: getClientIp(req),
        });
        return res.status(200).json(result);
    } catch (err) {
        return next(err);
    }
}

export async function forgotPassword(req, res, next) {
    try {
        const { email } = req.body || {};
        const result = await requestPasswordReset({
            email,
            ipAddress: getClientIp(req),
        });
        return res.status(200).json(result);
    } catch (err) {
        return next(err);
    }
}

export async function resetPassword(req, res, next) {
    try {
        const { token, newPassword } = req.body || {};
        const result = await resetPasswordWithToken({
            token,
            newPassword,
            ipAddress: getClientIp(req),
        });
        return res.status(200).json(result);
    } catch (err) {
        return next(err);
    }
}

export async function createAccountRequest(req, res, next) {
    try {
        const result = await requestAccount(req.body, getClientIp(req));
        return res.status(201).json(result);
    } catch (err) {
        return next(err);
    }
}

export async function changePassword(req, res, next) {
    try {
        const { currentPassword, newPassword } = req.body || {};
        const result = await changePasswordForUser({
            userId: req.user.id,
            currentPassword,
            newPassword,
            ipAddress: getClientIp(req),
        });
        return res.status(200).json(result);
    } catch (err) {
        return next(err);
    }
}
