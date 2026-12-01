import { Router } from 'express'
import healthRoutes from '../modules/health/health.routes.js'
import authRouter from '../modules/auth/auth.routes.js'
import subjectRouter from '../modules/subjects/subject.routes.js'

const indexRouter = Router()

indexRouter.use('/health', healthRoutes)

indexRouter.use('/auth', authRouter)

indexRouter.use('/subjects', subjectRouter)

export default indexRouter
