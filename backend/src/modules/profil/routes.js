import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth.js';
import { getProfil, updateProfil } from './controller.js';

const router = Router();

router.use(requireAuth);
router.get('/', getProfil);
router.patch('/', updateProfil);

export default router;
