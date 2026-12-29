import { Router } from 'express'
import { authenticate } from '../../middlewares/auth.middleware.js'
import {
  getSharedQuestionSet,
  cloneSharedQuestionSet,
} from './question-set.controller.js'

const sharedSetRouter = Router()

sharedSetRouter.use(authenticate)

sharedSetRouter.get('/:code', getSharedQuestionSet)
sharedSetRouter.post('/:code/clone', cloneSharedQuestionSet)

export default sharedSetRouter
