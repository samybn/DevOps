/** Transmet les erreurs d'un contrôleur asynchrone au gestionnaire Express. */
export function repondre(traitement, statut = 200) {
    return async (req, res, next) => {
        try {
            return res.status(statut).json(await traitement(req));
        } catch (err) {
            return next(err);
        }
    };
}
