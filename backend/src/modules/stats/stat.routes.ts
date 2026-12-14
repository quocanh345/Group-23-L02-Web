import { Router } from 'express'
import { authenticate } from '../../middlewares/auth.middleware.js'
import { getOverview, listWrongQuestions } from './stat.controller.js'

const statRouter = Router()

statRouter.use(authenticate)

statRouter.get('/overview', getOverview)

statRouter.get('/wrong-questions', listWrongQuestions)

export default statRouter
