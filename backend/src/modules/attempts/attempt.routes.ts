import { Router } from 'express'
import { authenticate } from '../../middlewares/auth.middleware.js'
import { createAttempt } from './attempt.controller.js'

const attemptRouter = Router()

attemptRouter.use(authenticate)

attemptRouter.post('/', createAttempt)

export default attemptRouter
