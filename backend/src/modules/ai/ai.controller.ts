import type { Request, Response } from 'express'
import { UnauthenticatedError } from '../../lib/errors.js'
import { validate } from '../../lib/validate.js'

import { aiQuotaService } from './ai-quota.service.js'
import { aiGenerateService } from './ai-generate.service.js'
import { generateQuestionsSchema } from './ai.schema.js'

export const getAiQuota = async (req: Request, res: Response) => {
  if (!req.user) {
    throw new UnauthenticatedError()
  }

  const quota = await aiQuotaService.getQuota(req.user.userId)

  return res.status(200).json({
    data: quota,
  })
}

export const generateQuestions = async (req: Request, res: Response) => {
  if (!req.user) {
    throw new UnauthenticatedError()
  }

  const input = validate(generateQuestionsSchema, req.body)

  const result = await aiGenerateService.generateQuestions(
    req.user.userId,
    input,
  )

  return res.status(200).json({
    data: result,
  })
}
