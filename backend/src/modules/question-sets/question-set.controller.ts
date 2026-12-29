import type { Request, Response } from 'express'
import { AppError, UnauthenticatedError } from '../../lib/errors.js'
import { idParamSchema } from '../../lib/common.schema.js'
import { RateLimiter } from '../../lib/rate-limit.js'
import { validate } from '../../lib/validate.js'
import {
  subjectIdParamSchema,
  createQuestionSetSchema,
  updateQuestionSetSchema,
  listQuestionSetsQuerySchema,
  importQuestionSetSchema,
  shareQuestionSetSchema,
  shareCodeParamSchema,
  cloneSharedSetSchema,
} from './question-set.schema.js'
import { questionSetService } from './question-set.service.js'

const sharedPreviewLimiter = new RateLimiter(60, 10 * 60 * 1000)
const sharedCloneLimiter = new RateLimiter(20, 10 * 60 * 1000)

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

export const importQuestionSet = async (req: Request, res: Response) => {
  const userId = getUserId(req)

  const { subjectId } = validate(subjectIdParamSchema, req.params)

  const data = validate(importQuestionSetSchema, req.body)

  const questionSet = await questionSetService.importQuestions(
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

export const shareQuestionSet = async (req: Request, res: Response) => {
  const userId = getUserId(req)

  const { id } = validate(idParamSchema, req.params)

  const data = validate(shareQuestionSetSchema, req.body)

  const share = await questionSetService.enableShare(userId, id, data)

  return res.status(200).json({ data: share })
}

export const unshareQuestionSet = async (req: Request, res: Response) => {
  const userId = getUserId(req)

  const { id } = validate(idParamSchema, req.params)

  await questionSetService.disableShare(userId, id)

  return res.status(204).send()
}

export const getSharedQuestionSet = async (req: Request, res: Response) => {
  const userId = getUserId(req)

  const retryAfter = sharedPreviewLimiter.consume(`preview:${userId}`)
  if (retryAfter > 0) {
    res.setHeader('Retry-After', String(retryAfter))
    throw new AppError(
      'TOO_MANY_REQUESTS',
      'Bạn gửi quá nhiều yêu cầu xem đề chia sẻ, vui lòng thử lại sau',
    )
  }

  const { code } = validate(shareCodeParamSchema, req.params)

  const preview = await questionSetService.getSharedPreview(userId, code)

  return res.status(200).json({ data: preview })
}

export const cloneSharedQuestionSet = async (req: Request, res: Response) => {
  const userId = getUserId(req)

  const retryAfter = sharedCloneLimiter.consume(`clone:${userId}`)
  if (retryAfter > 0) {
    res.setHeader('Retry-After', String(retryAfter))
    throw new AppError(
      'TOO_MANY_REQUESTS',
      'Bạn lưu quá nhiều đề trong thời gian ngắn, vui lòng thử lại sau',
    )
  }

  const { code } = validate(shareCodeParamSchema, req.params)

  const data = validate(cloneSharedSetSchema, req.body)

  const cloned = await questionSetService.cloneSharedSet(userId, code, data)

  return res.status(201).json({ data: cloned })
}
