import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { createDepartementController } from './controller.js';

export function createDepartementRouter({ supabaseClient, auth = requireAuth } = {}) {
    const router = Router();
    const controller = createDepartementController({ supabaseClient });

    router.use(auth, requireRole('departement'));
    router.get('/jurys', controller.liste);
    router.get('/jurys/:id', controller.detail);
    router.post('/jurys/:id/decision', controller.decision);

    return router;
}

export default createDepartementRouter();