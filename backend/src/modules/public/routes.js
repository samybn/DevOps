import { Router } from 'express';
import { getAgendaPublic, verifyAttestation } from './controller.js';

const router = Router();

router.get('/agenda', getAgendaPublic);
router.get('/attestations/:code', verifyAttestation);

export default router;
