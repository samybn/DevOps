import {Router} from 'express';
import {requireAuth,requireRole} from '../../middlewares/auth.js';
import {getAll,getToGenerate,generate,sendOne,sendBatch,download} from './controller.js';
const router=Router();router.use(requireAuth,requireRole('scolarite','admin'));
router.get('/',getAll);router.get('/soutenances-a-generer',getToGenerate);router.post('/soutenance/:soutenanceId/generer',generate);router.post('/soutenance/:soutenanceId/envoyer-tout',sendBatch);router.post('/:id/envoyer',sendOne);router.get('/:id/pdf',download);
export default router;
