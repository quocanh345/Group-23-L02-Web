import type { Request, Response } from 'express'
import { UnauthenticatedError } from '../../lib/errors.js'
import { idParamSchema } from '../../lib/common.schema.js'
import { validate } from '../../lib/validate.js'
import {
  createAnswerSchema,
  createAttemptSchema,
  listAttemptsQuerySchema,
} from './attempt.schema.js'
import { attemptService } from './attempt.service.js'

const getUserId = (req: Request): number => {
  if (!req.user) throw new UnauthenticatedError()
  return req.user.userId
}

export const createAttempt = async (req: Request, res: Response) => {
  const userId = getUserId(req)

  const data = validate(createAttemptSchema, req.body)

  const attempt = await attemptService.create(userId, data)

  return res.status(201).json({ data: attempt })
}

export const createAnswer = async (req: Request, res: Response) => {
  const userId = getUserId(req)

  const { id } = validate(idParamSchema, req.params)
  const data = validate(createAnswerSchema, req.body)

  const answer = await attemptService.createAnswer(userId, id, data)

  // 200 thay vì 201: chọn lại câu đã trả lời là cập nhật, không tạo mới
  return res.status(200).json({ data: answer })
}

// Không có body: frontend có gửi gì cũng bỏ qua
export const submitAttempt = async (req: Request, res: Response) => {
  const userId = getUserId(req)

  const { id } = validate(idParamSchema, req.params)

  const attempt = await attemptService.submit(userId, id)

  return res.status(200).json({ data: attempt })
}

export const getAttempt = async (req: Request, res: Response) => {
  const userId = getUserId(req)

  const { id } = validate(idParamSchema, req.params)

  const attempt = await attemptService.findById(userId, id)

  return res.status(200).json({ data: attempt })
}

export const listAttempts = async (req: Request, res: Response) => {
  const userId = getUserId(req)

  const query = validate(listAttemptsQuerySchema, req.query)

  const { rows, total } = await attemptService.findAll(userId, query)

  return res.status(200).json({
    data: rows,
    meta: { total, page: query.page, pageSize: query.pageSize },
  })
}
