import { Router } from 'express'
import { authenticate } from '../../middlewares/auth.middleware.js'
import { generateQuestions, getAiQuota } from './ai.controller.js'

const aiRouter = Router()

aiRouter.get('/quota', authenticate, getAiQuota)

aiRouter.post('/generate-questions', authenticate, generateQuestions)

export default aiRouter
