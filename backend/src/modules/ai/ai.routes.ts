import { Router } from 'express'
import { authenticate } from '../../middlewares/auth.middleware.js'
import {
  generateQuestions,
  getAiQuota,
  solveQuestion,
  createReviewSet,
} from './ai.controller.js'

const aiRouter = Router()

aiRouter.get('/quota', authenticate, getAiQuota)

aiRouter.post('/generate-questions', authenticate, generateQuestions)

aiRouter.post('/solve', authenticate, solveQuestion)

aiRouter.post('/review-sets', authenticate, createReviewSet)

export default aiRouter
