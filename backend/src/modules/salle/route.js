import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import SalleController from './controller.js';

const router = Router()

const lecture = requireRole('admin', 'scolarite', 'departement');
const ecriture = requireRole('admin');

router.use(requireAuth);


router.get('/actives', lecture, SalleController.getSallesActives)

router.get('/', lecture, SalleController.getAll)

router.get('/:id', lecture, SalleController.getById)

router.post('/', ecriture, SalleController.create)

router.patch('/:id', ecriture, SalleController.update)

router.delete('/:id', ecriture, SalleController.delete)

export default router