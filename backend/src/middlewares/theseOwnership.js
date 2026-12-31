import { getTheseById } from '../modules/these/service.js';
import { createHttpError } from '../utils/httpError.js';

// verifier le directeur / co directeur d'une these
export function requireDirecteurDeLaThese(req, res, next) {
    return (async () => {
        try {
            if (req.user.role === 'admin' || req.user.role === 'scolarite') {
                return next()
            }

            const { data: these, error } = await getTheseById(req.params.id)
            if (error) {
                throw error
            }
            if (!these) {
                return next(createHttpError(404, 'Thèse introuvable'));
            }

            const dirige =
                these.directeur_id === req.user.id ||
                these.co_directeur_id === req.user.id;

            if (!dirige) {
                return next(
                    createHttpError(
                        403,
                        "Vous ne dirigez pas cette thèse et ne pouvez pas la modifier."
                    )
                );
            }

            return next()
        } catch (err) {
            return next(err)
        }
    })();
}