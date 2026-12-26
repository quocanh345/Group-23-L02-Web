import type { Request, Response } from 'express'
import { UnauthenticatedError } from '../../lib/errors.js'
import { idParamSchema } from '../../lib/common.schema.js'
import { validate } from '../../lib/validate.js'
import {
  bulkCreateQuestionsSchema,
  createQuestionSchema,
  listQuestionsQuerySchema,
  subjectIdParamSchema,
  updateQuestionSchema,
  parseQuestionsSchema,
} from './question.schema.js'
import { parseQuestionsFromText } from './question.parser.js'
import { questionService } from './question.service.js'

const getUserId = (req: Request): number => {
  if (!req.user) throw new UnauthenticatedError()
  return req.user.userId
}

export const listQuestions = async (req: Request, res: Response) => {
  const userId = getUserId(req)
  const { subjectId } = validate(subjectIdParamSchema, req.params)
  const query = validate(listQuestionsQuerySchema, req.query)
  const { questions, total } = await questionService.findAll(
    userId,
    subjectId,
    query,
  )
  return res.status(200).json({
    data: questions,
    meta: { page: query.page, pageSize: query.pageSize, total },
  })
}

export const createQuestion = async (req: Request, res: Response) => {
  const userId = getUserId(req)
  const { subjectId } = validate(subjectIdParamSchema, req.params)
  const data = validate(createQuestionSchema, req.body)
  const question = await questionService.create(userId, subjectId, data)
  return res.status(201).json({ data: question })
}

export const bulkCreateQuestions = async (req: Request, res: Response) => {
  const userId = getUserId(req)
  const { subjectId } = validate(subjectIdParamSchema, req.params)
  const data = validate(bulkCreateQuestionsSchema, req.body)
  const result = await questionService.bulkCreate(userId, subjectId, data)
  return res.status(201).json({ data: result })
}

export const getQuestion = async (req: Request, res: Response) => {
  const userId = getUserId(req)
  const { id } = validate(idParamSchema, req.params)
  const question = await questionService.findById(userId, id)
  return res.status(200).json({ data: question })
}

export const updateQuestion = async (req: Request, res: Response) => {
  const userId = getUserId(req)
  const { id } = validate(idParamSchema, req.params)
  const data = validate(updateQuestionSchema, req.body)
  const updatedQuestion = await questionService.update(userId, id, data)
  return res.status(200).json({ data: updatedQuestion })
}

export const deleteQuestion = async (req: Request, res: Response) => {
  const userId = getUserId(req)
  const { id } = validate(idParamSchema, req.params)
  await questionService.delete(userId, id)
  return res.status(204).send()
}

export const parseQuestions = (req: Request, res: Response) => {
  getUserId(req)

  const { text } = validate(parseQuestionsSchema, req.body)

  const result = parseQuestionsFromText(text)

  return res.status(200).json({
    data: result,
  })
}

export const getQuestionImage = async (req: Request, res: Response) => {
  const userId = getUserId(req)

  const { id } = validate(idParamSchema, req.params)

  const image = await questionService.getImage(userId, id)

  return res
    .status(200)
    .set({
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    })
    .type('image/webp')
    .send(Buffer.from(image))
}
