import { Router } from 'express'
import { authenticate } from '../../middlewares/auth.middleware.js'
import {
  deleteQuestion,
  getQuestion,
  updateQuestion,
  parseQuestions,
} from './question.controller.js'

const questionRouter = Router()

questionRouter.use(authenticate)

questionRouter.post('/parse', parseQuestions)

questionRouter.get('/:id', getQuestion)

questionRouter.patch('/:id', updateQuestion)

questionRouter.delete('/:id', deleteQuestion)

export default questionRouter
