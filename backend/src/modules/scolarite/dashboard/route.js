import { Router } from 'express';
import { requireAuth, requireRole } from '../../../middlewares/auth.js';
import { repondre } from '../../../utils/asyncRoute.js';
import { getTableauDeBord } from './service.js';

const router = Router();

router.use(requireAuth, requireRole('scolarite', 'admin'));
router.get('/', repondre(() => getTableauDeBord()));

export default router;
