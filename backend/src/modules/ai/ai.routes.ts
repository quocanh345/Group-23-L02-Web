import { Router } from 'express'
import { authenticate } from '../../middlewares/auth.middleware.js'
import { getAiQuota } from './ai.controller.js'

const aiRouter = Router()

aiRouter.get('/quota', authenticate, getAiQuota)

export default aiRouter
