import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { login, logout, me, sendActivation } from './controller.js';

const router = Router();

router.post('/login', login);
router.post('/logout', logout);
router.get('/me', requireAuth, me);
router.post('/send-activation', requireAuth, requireRole('admin'), sendActivation);

export default router;
