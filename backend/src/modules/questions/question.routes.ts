import { Router } from 'express'
import { authenticate } from '../../middlewares/auth.middleware.js'
import { getQuestion } from './question.controller.js'

const questionRouter = Router()

questionRouter.use(authenticate)

questionRouter.get('/:id', getQuestion)

export default questionRouter
