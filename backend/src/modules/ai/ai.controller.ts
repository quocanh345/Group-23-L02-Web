import type { Request, Response } from 'express'
import { UnauthenticatedError } from '../../lib/errors.js'
import { validate } from '../../lib/validate.js'

import { aiQuotaService } from './ai-quota.service.js'
import { aiGenerateService } from './ai-generate.service.js'
import { generateQuestionsSchema, createReviewSetSchema } from './ai.schema.js'
import { aiReviewService } from './ai-review.service.js'
import {
  getSavedSolutionsQuerySchema,
  solveQuestionSchema,
  solveBatchSchema,
  solveDraftsSchema,
} from './ai-solve.schema.js'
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

export const solveBatch = async (req: Request, res: Response) => {
  if (!req.user) {
    throw new UnauthenticatedError()
  }

  const input = validate(solveBatchSchema, req.body)

  const result = await aiSolveService.solveBatch(req.user.userId, input)

  return res.status(200).json({
    data: result,
  })
}

export const solveDrafts = async (req: Request, res: Response) => {
  if (!req.user) {
    throw new UnauthenticatedError()
  }

  const input = validate(solveDraftsSchema, req.body)

  const result = await aiSolveService.solveDrafts(req.user.userId, input)

  return res.status(200).json({
    data: result,
  })
}

export const getSavedSolutions = async (req: Request, res: Response) => {
  if (!req.user) {
    throw new UnauthenticatedError()
  }

  const query = validate(getSavedSolutionsQuerySchema, req.query)

  const result = await aiSolveService.getSavedSolutions(req.user.userId, query)

  return res.status(200).json({
    data: result,
  })
}

export const createReviewSet = async (req: Request, res: Response) => {
  if (!req.user) {
    throw new UnauthenticatedError()
  }

  const input = validate(createReviewSetSchema, req.body)

  const result = await aiReviewService.createReviewSet(req.user.userId, input)

  return res.status(201).json({
    data: result,
  })
}
