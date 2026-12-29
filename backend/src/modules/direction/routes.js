import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { createDirectionController } from './controller.js';

export function createDirectionRouter({ supabaseClient, auth = requireAuth } = {}) {
    const router = Router();
    const controller = createDirectionController({ supabaseClient });

    router.use(auth, requireRole('directeur'));
    router.get('/doctorants', controller.tableauDeBord);
    router.get('/theses/:id', controller.fiche);
    router.patch('/theses/:id/prerequis', controller.prerequis);
    router.post('/theses/:id/avis', controller.avis);
    router.get('/theses/:id/pack', controller.pack);

    router.get('/theses/:id/jury', controller.jury);
    router.put('/theses/:id/jury', controller.enregistrerJury);
    router.post('/theses/:id/jury/evaluer', controller.simulerJury);
    router.post('/theses/:id/jury/soumettre', controller.soumettreJury);

    return router;
}

export default createDirectionRouter();
