import { Router } from 'express';
import { requireAuth, requireRole } from '../../../middlewares/auth.js';
import DecisionController from './controller.js'

const router = Router()

router.use(requireAuth, requireRole('scolarite', 'admin'))

router.get('/', DecisionController.getAll)
router.get('/:id/attestation', DecisionController.telechargerAttestation)
router.patch('/:id/valider-corrections', DecisionController.validerCorrections)
router.post('/:id/attestation', DecisionController.createAttestation)

export default router