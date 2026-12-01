import type { Request, Response } from 'express'
import { UnauthenticatedError } from '../../lib/errors.js'
import { idParamSchema } from '../../lib/common.schema.js'
import { validate } from '../../lib/validate.js'
import {
  createSubjectSchema,
  listSubjectsQuerySchema,
  updateSubjectSchema,
} from './subject.schema.js'
import { subjectService } from './subject.service.js'

const getUserId = (req: Request): number => {
  if (!req.user) throw new UnauthenticatedError()
  return req.user.userId
}

export const listSubjects = async (req: Request, res: Response) => {
  const userId = getUserId(req)
  const query = validate(listSubjectsQuerySchema, req.query)
  const { subjects, total } = await subjectService.findAll(userId, query)
  return res.status(200).json({
    data: subjects,
    meta: { page: query.page, pageSize: query.pageSize, total },
  })
}

export const createSubject = async (req: Request, res: Response) => {
  const userId = getUserId(req)
  const data = validate(createSubjectSchema, req.body)
  const subject = await subjectService.create(userId, data)
  return res.status(201).json({ data: subject })
}

export const getSubject = async (req: Request, res: Response) => {
  const userId = getUserId(req)
  const { id } = validate(idParamSchema, req.params)
  const subject = await subjectService.findById(userId, id)
  return res.status(200).json({ data: subject })
}

export const updateSubject = async (req: Request, res: Response) => {
  const userId = getUserId(req)
  const { id } = validate(idParamSchema, req.params)
  const data = validate(updateSubjectSchema, req.body)
  const subject = await subjectService.update(userId, id, data)
  return res.status(200).json({ data: subject })
}

export const deleteSubject = async (req: Request, res: Response) => {
  const userId = getUserId(req)
  const { id } = validate(idParamSchema, req.params)
  await subjectService.delete(userId, id)
  return res.status(204).end()
}
