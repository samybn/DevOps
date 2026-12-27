import UserController from "../controllers/userController.js";

import {Router} from 'express'
const router = Router()

router.get('/' , UserController.getAll)
router.get('/:id' , UserController.getById)
router.post('/' , UserController.create)
router.patch('/:id' , UserController.update)
router.delete('/:id' , UserController.delete)

export default router