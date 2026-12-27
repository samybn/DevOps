import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import {
    changePassword,
    createAccountRequest,
    forgotPassword,
    login,
    logout,
    me,
    resetPassword,
    sendActivation,
} from './controller.js';

const router = Router();

router.post('/login', login);
router.post('/logout', logout);
router.get('/me', requireAuth, me);
router.post('/request-account', createAccountRequest);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password', resetPassword);
router.post('/change-password', requireAuth, changePassword);
router.post('/send-activation', requireAuth, requireRole('admin'), sendActivation);

export default router;
