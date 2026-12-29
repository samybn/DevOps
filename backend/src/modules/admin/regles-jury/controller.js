import { getClientIp } from '../../../services/audit.js';
import { repondre } from '../../../utils/asyncRoute.js';
import { activerVersion, creerVersion, listerRegles, modifierVersion } from './service.js';

export function createReglesJuryController({ supabaseClient } = {}) {
    const contexte = (req) => ({ ipAddress: getClientIp(req) });
    return {
        liste: repondre(() => listerRegles(supabaseClient)),
        creer: repondre(
            (req) => creerVersion(req.user, req.body, contexte(req), supabaseClient),
            201
        ),
        modifier: repondre((req) =>
            modifierVersion(req.user, req.params.id, req.body, contexte(req), supabaseClient)
        ),
        activer: repondre((req) =>
            activerVersion(req.user, req.params.id, contexte(req), supabaseClient)
        ),
    };
}