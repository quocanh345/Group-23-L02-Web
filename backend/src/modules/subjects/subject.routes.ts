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
import {
  listQuestionSets,
  createQuestionSet,
  importQuestionSet
} from '../question-sets/question-set.controller.js'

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

subjectRouter.get('/:subjectId/question-sets', listQuestionSets)
subjectRouter.post('/:subjectId/question-sets', createQuestionSet)
subjectRouter.post(
  '/:subjectId/question-sets/import',
  importQuestionSet,
)

export default subjectRouter
