import { Router } from 'express'
import { authenticate } from '../../middlewares/auth.middleware.js'
import {
  listSubjects,
  createSubject,
  getSubject,
  updateSubject,
  deleteSubject,
} from './subject.controller.js'
import {
  listQuestions,
  createQuestion,
  bulkCreateQuestions,
} from '../questions/question.controller.js'

const subjectRouter = Router()

subjectRouter.use(authenticate)

subjectRouter.get('/', listSubjects)
subjectRouter.post('/', createSubject)
subjectRouter.get('/:id', getSubject)
subjectRouter.patch('/:id', updateSubject)
subjectRouter.delete('/:id', deleteSubject)

subjectRouter.get('/:subjectId/questions', listQuestions)
subjectRouter.post('/:subjectId/questions', createQuestion)
subjectRouter.post('/:subjectId/questions/bulk', bulkCreateQuestions)

export default subjectRouter
