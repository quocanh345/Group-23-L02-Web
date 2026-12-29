import { Router } from 'express'
import { authenticate } from '../../middlewares/auth.middleware.js'
import {
  createStudyTask,
  deleteStudyTask,
  listStudyTasks,
  updateStudyTask,
} from './study-task.controller.js'

const studyTaskRouter = Router()

studyTaskRouter.use(authenticate)

studyTaskRouter.get('/', listStudyTasks)
studyTaskRouter.post('/', createStudyTask)
studyTaskRouter.patch('/:id', updateStudyTask)
studyTaskRouter.delete('/:id', deleteStudyTask)

export default studyTaskRouter
