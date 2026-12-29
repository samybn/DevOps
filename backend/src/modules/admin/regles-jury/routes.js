import { Router } from 'express';
import { requireAuth, requireRole } from '../../../middlewares/auth.js';
import { createReglesJuryController } from './controller.js';

export function createReglesJuryRouter({ supabaseClient, auth = requireAuth } = {}) {
    const router = Router();
    const controller = createReglesJuryController({ supabaseClient });

    router.use(auth, requireRole('admin'));
    router.get('/', controller.liste);
    router.post('/', controller.creer);
    router.patch('/:id', controller.modifier);
    router.post('/:id/activer', controller.activer);

    return router;
}

export default createReglesJuryRouter();
