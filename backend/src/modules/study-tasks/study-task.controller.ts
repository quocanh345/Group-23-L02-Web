import type { Request, Response } from 'express'
import { idParamSchema } from '../../lib/common.schema.js'
import { UnauthenticatedError } from '../../lib/errors.js'
import { validate } from '../../lib/validate.js'
import {
  createStudyTaskSchema,
  listStudyTasksQuerySchema,
  updateStudyTaskSchema,
} from './study-task.schema.js'
import { studyTaskService } from './study-task.service.js'

const getUserId = (req: Request): number => {
  if (!req.user) throw new UnauthenticatedError()
  return req.user.userId
}

export const listStudyTasks = async (req: Request, res: Response) => {
  const userId = getUserId(req)
  const query = validate(listStudyTasksQuerySchema, req.query)
  const tasks = await studyTaskService.findAll(userId, query)
  return res.status(200).json({ data: tasks })
}

export const createStudyTask = async (req: Request, res: Response) => {
  const userId = getUserId(req)
  const data = validate(createStudyTaskSchema, req.body)
  const task = await studyTaskService.create(userId, data)
  return res.status(201).json({ data: task })
}

export const updateStudyTask = async (req: Request, res: Response) => {
  const userId = getUserId(req)
  const { id } = validate(idParamSchema, req.params)
  const data = validate(updateStudyTaskSchema, req.body)
  const task = await studyTaskService.update(userId, id, data)
  return res.status(200).json({ data: task })
}

export const deleteStudyTask = async (req: Request, res: Response) => {
  const userId = getUserId(req)
  const { id } = validate(idParamSchema, req.params)
  await studyTaskService.delete(userId, id)
  return res.status(204).end()
}
