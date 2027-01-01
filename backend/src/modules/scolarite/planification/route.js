import { Router } from 'express';
import { requireAuth, requireRole } from '../../../middlewares/auth.js';
import PlanificationController from './controller.js';

const router = Router()

router.use(requireAuth, requireRole('scolarite', 'admin'));


router.get('/theses-a-planifier', PlanificationController.getThesesAPlanifier);

router.post('/', PlanificationController.create);

router.patch('/:id', PlanificationController.update);

router.delete('/:id', PlanificationController.annuler);

router.post('/:id/convoquer', PlanificationController.convoquer);

export default router