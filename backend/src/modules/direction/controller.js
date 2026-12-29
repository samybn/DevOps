import { getClientIp } from '../../services/audit.js';
import { repondre } from '../../utils/asyncRoute.js';
import {
    enregistrerJury,
    getCompositionJury,
    simulerJury,
    soumettreJury,
} from './jury.service.js';
import {
    emettreAvis,
    enregistrerPrerequis,
    genererPack,
    getFicheThese,
    getTableauDeBord,
} from './service.js';

export function createDirectionController({ supabaseClient } = {}) {
    const contexte = (req) => ({ ipAddress: getClientIp(req) });
    return {
        tableauDeBord: repondre((req) =>
            getTableauDeBord(
                req.user,
                { q: req.query.q, statut: req.query.statut },
                supabaseClient
            )
        ),
        fiche: repondre((req) => getFicheThese(req.user, req.params.id, supabaseClient)),
        prerequis: repondre((req) =>
            enregistrerPrerequis(req.user, req.params.id, req.body, contexte(req), supabaseClient)
        ),
        avis: repondre((req) =>
            emettreAvis(req.user, req.params.id, req.body, contexte(req), supabaseClient)
        ),
        jury: repondre((req) => getCompositionJury(req.user, req.params.id, supabaseClient)),
        simulerJury: repondre((req) =>
            simulerJury(req.user, req.params.id, req.body, supabaseClient)
        ),
        enregistrerJury: repondre((req) =>
            enregistrerJury(req.user, req.params.id, req.body, contexte(req), supabaseClient)
        ),
        soumettreJury: repondre((req) =>
            soumettreJury(req.user, req.params.id, contexte(req), supabaseClient)
        ),
        async pack(req, res, next) {
            try {
                const { buffer, filename } = await genererPack(
                    req.user,
                    req.params.id,
                    contexte(req),
                    supabaseClient
                );
                res.setHeader('Content-Type', 'application/pdf');
                res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
                return res.status(200).send(buffer);
            } catch (err) {
                return next(err);
            }
        },
    };
}
