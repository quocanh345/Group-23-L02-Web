import type { Request, Response } from 'express'
import { UnauthenticatedError } from '../../lib/errors.js'
import { validate } from '../../lib/validate.js'
import { createAttemptSchema } from './attempt.schema.js'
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
