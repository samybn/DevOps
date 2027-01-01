import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { authGeneralLimiter, authStrictLimiter } from '../../middlewares/rateLimit.js';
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

router.post('/login', authStrictLimiter, login);
router.post('/logout', logout);
router.get('/me', requireAuth, me);
router.post('/request-account', authStrictLimiter, createAccountRequest);
router.post('/forgot-password', authStrictLimiter, forgotPassword);
router.post('/reset-password', authStrictLimiter, resetPassword);
router.post('/change-password', authGeneralLimiter, requireAuth, changePassword);
router.post('/send-activation', authGeneralLimiter, requireAuth, requireRole('admin'), sendActivation);

export default router;
