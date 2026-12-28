import SoutenanceController from "../controllers/soutenanceController.js"
import {Router} from 'express'

const router = Router()

router.get('/' , SoutenanceController.getAll)
router.get('/:id' , SoutenanceController.getById)
router.post('/' , SoutenanceController.create)
router.patch('/:id' , SoutenanceController.update)
router.delete('/:id' , SoutenanceController.delete)

export default router