import { Router } from 'express'
import { authenticate } from '../../middlewares/auth.middleware.js'
import {
  getQuestionSet,
  updateQuestionSet,
  deleteQuestionSet,
} from './question-set.controller.js'

const questionSetRouter = Router()

questionSetRouter.use(authenticate)

questionSetRouter.get('/:id', getQuestionSet)
questionSetRouter.patch('/:id', updateQuestionSet)
questionSetRouter.delete('/:id', deleteQuestionSet)

export default questionSetRouter
