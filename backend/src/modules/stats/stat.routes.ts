import { Router } from 'express'
import { authenticate } from '../../middlewares/auth.middleware.js'
import { getOverview, getToday, listWrongQuestions } from './stat.controller.js'

const statRouter = Router()

statRouter.use(authenticate)

statRouter.get('/overview', getOverview)

statRouter.get('/today', getToday)

statRouter.get('/wrong-questions', listWrongQuestions)

export default statRouter
