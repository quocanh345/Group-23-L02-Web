import { Router } from 'express'
import {
  authenticate,
  requireAdmin,
} from '../../middlewares/auth.middleware.js'
import {
  getAiUsageStats,
  listUsers,
  updateUserRole,
  updateUserStatus,
} from './admin.controller.js'

const adminRouter = Router()

adminRouter.use(authenticate, requireAdmin)

adminRouter.get('/users', listUsers)

adminRouter.patch('/users/:id', updateUserRole)

adminRouter.patch('/users/:id/status', updateUserStatus)

adminRouter.get('/stats/ai-usage', getAiUsageStats)

export default adminRouter
