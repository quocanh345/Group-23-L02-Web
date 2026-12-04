import { Router } from 'express'
import { authenticate } from '../../middlewares/auth.middleware.js'
import { createAttempt, getAttempt } from './attempt.controller.js'

const attemptRouter = Router()

attemptRouter.use(authenticate)

attemptRouter.post('/', createAttempt)

attemptRouter.get('/:id', getAttempt)

export default attemptRouter
