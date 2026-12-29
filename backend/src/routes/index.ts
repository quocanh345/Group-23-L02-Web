import { Router } from 'express'
import healthRoutes from '../modules/health/health.routes.js'
import authRouter from '../modules/auth/auth.routes.js'
import subjectRouter from '../modules/subjects/subject.routes.js'
import questionRouter from '../modules/questions/question.routes.js'
import questionSetRouter from '../modules/question-sets/question-set.routes.js'
import sharedSetRouter from '../modules/question-sets/shared-set.routes.js'
import attemptRouter from '../modules/attempts/attempt.routes.js'
import adminRouter from '../modules/admin/admin.routes.js'
import statRouter from '../modules/stats/stat.routes.js'
import aiRouter from '../modules/ai/ai.routes.js'
import studyTaskRouter from '../modules/study-tasks/study-task.routes.js'

const indexRouter = Router()

indexRouter.use('/health', healthRoutes)

indexRouter.use('/auth', authRouter)

indexRouter.use('/subjects', subjectRouter)

indexRouter.use('/questions', questionRouter)

indexRouter.use('/question-sets', questionSetRouter)

indexRouter.use('/shared-sets', sharedSetRouter)

indexRouter.use('/attempts', attemptRouter)

indexRouter.use('/stats', statRouter)

indexRouter.use('/admin', adminRouter)

indexRouter.use('/ai', aiRouter)

indexRouter.use('/study-tasks', studyTaskRouter)

export default indexRouter
