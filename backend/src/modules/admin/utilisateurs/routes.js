import { Router } from 'express';
import { requireAuth, requireRole } from '../../../middlewares/auth.js';
import {
    approveUser,
    createUser,
    listUsers,
    rejectUser,
    sendActivationLink,
    setPassword,
    updateUser,
} from './controller.js';

const router = Router();

router.use(requireAuth, requireRole('admin'));

router.get('/', listUsers);
router.post('/', createUser);
router.patch('/:id', updateUser);
router.post('/:id/approuver', approveUser);
router.delete('/:id/refuser', rejectUser);
router.post('/:id/set-password', setPassword);
router.post('/:id/activation-link', sendActivationLink);

export default router;
