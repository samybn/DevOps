import {Router} from 'express';import {requireAuth,requireRole} from '../../middlewares/auth.js';import {getDashboard,runJob} from './controller.js';
const router=Router();router.use(requireAuth,requireRole('admin'));router.get('/',getDashboard);router.post('/jobs/:nom/run',runJob);export default router;
