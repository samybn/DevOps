import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth.js';
import { getNotifications, markAllRead, markRead } from './controller.js';

const router = Router();

router.use(requireAuth);
router.get('/', getNotifications);
router.patch('/read-all', markAllRead);
router.patch('/:id/read', markRead);

export default router;
