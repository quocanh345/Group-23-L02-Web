import { Router } from 'express'
import { authenticate } from '../../middlewares/auth.middleware.js'
import {
  createAnswer,
  createAttempt,
  getAttempt,
  listAttempts,
  submitAttempt,
} from './attempt.controller.js'

const attemptRouter = Router()

attemptRouter.use(authenticate)

attemptRouter.post('/', createAttempt)

attemptRouter.post('/:id/submit', submitAttempt)

attemptRouter.get('/:id', getAttempt)

attemptRouter.get('/', listAttempts)

attemptRouter.post('/:id/answers', createAnswer)

export default attemptRouter
