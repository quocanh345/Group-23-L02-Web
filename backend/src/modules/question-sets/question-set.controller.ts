import type { Request, Response } from 'express'
import { UnauthenticatedError } from '../../lib/errors.js'
import { idParamSchema } from '../../lib/common.schema.js'
import { validate } from '../../lib/validate.js'
import {
  subjectIdParamSchema,
  createQuestionSetSchema,
  updateQuestionSetSchema,
  listQuestionSetsQuerySchema,
  importQuestionSetSchema,
} from './question-set.schema.js'
import { questionSetService } from './question-set.service.js'

const getUserId = (req: Request): number => {
  if (!req.user) throw new UnauthenticatedError()
  return req.user.userId
}

export const listQuestionSets = async (req: Request, res: Response) => {
  const userId = getUserId(req)

  const { subjectId } = validate(subjectIdParamSchema, req.params)

  const query = validate(listQuestionSetsQuerySchema, req.query)

  const { questionSets, total } = await questionSetService.findAll(
    userId,
    subjectId,
    query,
  )

  return res.status(200).json({
    data: questionSets,
    meta: {
      page: query.page,
      pageSize: query.pageSize,
      total,
    },
  })
}

export const importQuestionSet = async (
  req: Request,
  res: Response,
) => {
  const userId = getUserId(req)

  const { subjectId } = validate(
    subjectIdParamSchema,
    req.params,
  )

  const data = validate(
    importQuestionSetSchema,
    req.body,
  )

  const questionSet =
    await questionSetService.importQuestions(
      userId,
      subjectId,
      data,
    )

  return res.status(201).json({
    data: questionSet,
  })
}

export const createQuestionSet = async (req: Request, res: Response) => {
  const userId = getUserId(req)

  const { subjectId } = validate(subjectIdParamSchema, req.params)

  const data = validate(createQuestionSetSchema, req.body)

  const questionSet = await questionSetService.create(userId, subjectId, data)

  return res.status(201).json({ data: questionSet })
}

export const getQuestionSet = async (req: Request, res: Response) => {
  const userId = getUserId(req)

  const { id } = validate(idParamSchema, req.params)

  const questionSet = await questionSetService.findById(userId, id)

  return res.status(200).json({ data: questionSet })
}

export const updateQuestionSet = async (req: Request, res: Response) => {
  const userId = getUserId(req)

  const { id } = validate(idParamSchema, req.params)

  const data = validate(updateQuestionSetSchema, req.body)

  const questionSet = await questionSetService.update(userId, id, data)

  return res.status(200).json({ data: questionSet })
}

export const deleteQuestionSet = async (req: Request, res: Response) => {
  const userId = getUserId(req)

  const { id } = validate(idParamSchema, req.params)

  await questionSetService.delete(userId, id)

  return res.status(204).send()
}
