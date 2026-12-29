import {Router} from 'express';
import express from 'express';
import {requireAuth,requireRole} from '../../middlewares/auth.js';
import {getMesTheses,getManuscrit,postRapport,getSeance} from './controller.js';
const router=Router(); router.use(requireAuth,requireRole('jury'));
router.get('/',getMesTheses); router.get('/:id/manuscrit',getManuscrit);
router.post('/:id/rapport',express.raw({type:'application/pdf',limit:'15mb'}),postRapport); router.get('/:id/seance',getSeance);
export default router;
