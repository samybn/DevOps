import { Router } from 'express';
import { requireAuth, requireRole } from '../../../middlewares/auth.js';
import PlanificationController from './controller.js';

const router = Router();

router.use(requireAuth, requireRole('scolarite', 'admin'));

router.get('/', PlanificationController.lister);
router.get('/theses-a-planifier', PlanificationController.thesesAPlanifier);
router.post('/verifier', PlanificationController.verifier);
router.post('/', PlanificationController.planifier);
router.patch('/:id', PlanificationController.modifier);
router.delete('/:id', PlanificationController.annuler);
router.post('/:id/convoquer', PlanificationController.convoquer);

export default router;
