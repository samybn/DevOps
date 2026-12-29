import { getClientIp } from '../../services/audit.js';
import { repondre } from '../../utils/asyncRoute.js';
import { deciderJury, getJury, listerJurys } from './service.js';

export function createDepartementController({ supabaseClient } = {}) {
    return {
        liste: repondre((req) =>
            listerJurys(req.user, { statut: req.query.statut, q: req.query.q }, supabaseClient)
        ),
        detail: repondre((req) => getJury(req.user, req.params.id, supabaseClient)),
        decision: repondre((req) =>
            deciderJury(
                req.user,
                req.params.id,
                req.body,
                { ipAddress: getClientIp(req) },
                supabaseClient
            )
        ),
    };
}
