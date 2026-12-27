import { getClientIp } from '../../services/audit.js';
import { modifierMonProfil } from './service.js';

export function getProfil(req, res) {
    return res.status(200).json({ user: req.user });
}

export async function updateProfil(req, res, next) {
    try {
        const user = await modifierMonProfil(
            req.user,
            req.body,
            getClientIp(req)
        );
        return res.status(200).json({ user });
    } catch (err) {
        return next(err);
    }
}
