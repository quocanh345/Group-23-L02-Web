import { Router } from 'express'
import { authenticate } from '../../middlewares/auth.middleware.js'
import {
  listSubjects,
  createSubject,
  getSubject,
  updateSubject,
  deleteSubject,
} from './subject.controller.js'

const subjectRouter = Router()

subjectRouter.use(authenticate)

subjectRouter.get('/', listSubjects)
subjectRouter.post('/', createSubject)
subjectRouter.get('/:id', getSubject)
subjectRouter.patch('/:id', updateSubject)
subjectRouter.delete('/:id', deleteSubject)

export default subjectRouter
