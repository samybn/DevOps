import SalleController from "./controller.js";
import {Router} from 'express'
import { requireAuth, requireRole } from '../../middlewares/auth.js';

const router = Router()

router.use(requireAuth)
router.use(requireRole('admin', 'scolarite', 'departement'))

router.get('/' , SalleController.getAll)

router.get('/:id' , SalleController.getById)

router.post('/' , SalleController.create)

router.patch('/:id' , SalleController.update)

router.delete('/:id' , SalleController.delete)

router.get('/actives' , SalleController.getSallesActives)

export default router