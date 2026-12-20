import type { Request, Response } from 'express'
import { UnauthenticatedError } from '../../lib/errors.js'
import { aiQuotaService } from './ai-quota.service.js'
import { validate } from '../../lib/validate.js'
import { solveQuestionSchema } from './ai-solve.schema.js'
import { aiSolveService } from './ai-solve.service.js'

export const getAiQuota = async (req: Request, res: Response) => {
  if (!req.user) {
    throw new UnauthenticatedError()
  }

  const quota = await aiQuotaService.getQuota(req.user.userId)

  return res.status(200).json({
    data: quota,
  })
}

export const solveQuestion = async (req: Request, res: Response) => {
  if (!req.user) {
    throw new UnauthenticatedError()
  }

  const input = validate(solveQuestionSchema, req.body)

  const result = await aiSolveService.solveQuestion(req.user.userId, input)

  return res.status(200).json({
    data: result,
  })
}
