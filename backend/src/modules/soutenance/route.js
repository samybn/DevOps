import SoutenanceController from "./controller.js"
import {Router} from 'express'
import { requireAuth } from '../../middlewares/auth.js';

const router = Router()

router.use(requireAuth)

router.get('/' , SoutenanceController.getAll)
router.get('/:id' , SoutenanceController.getById)
router.post('/' , SoutenanceController.create)
router.patch('/:id' , SoutenanceController.update)
router.delete('/:id' , SoutenanceController.delete)

router.get('/' , SoutenanceController.getByThese)

export default router