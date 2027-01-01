import { Router } from 'express';
import { requireAuth, requireRole } from '../../../middlewares/auth.js';
import ArchivesController from './controller.js';

const router = Router()

router.use(requireAuth, requireRole('scolarite', 'admin'));

router.get('/theses-a-cloturer', ArchivesController.getThesesACloturer);

router.post('/cloturer/:theseId', ArchivesController.cloturer);

router.get('/recherche', ArchivesController.search);

router.patch('/:id/cerist', ArchivesController.updateCerist);

router.get('/:id/telecharger', ArchivesController.telecharger);

export default router