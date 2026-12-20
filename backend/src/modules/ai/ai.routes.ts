import { Router } from 'express'
import { authenticate } from '../../middlewares/auth.middleware.js'
import { getAiQuota, solveQuestion } from './ai.controller.js'

const aiRouter = Router()

aiRouter.get('/quota', authenticate, getAiQuota)

aiRouter.post('/solve', authenticate, solveQuestion)

export default aiRouter
