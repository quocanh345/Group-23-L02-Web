import type { Request, Response } from 'express'
import { UnauthenticatedError } from '../../lib/errors.js'
import { validate } from '../../lib/validate.js'
import { overviewStatSchema, wrongStatSchema } from './stat.schema.js'
import { statService } from './stat.service.js'

const getUserId = (req: Request): number => {
  if (!req.user) throw new UnauthenticatedError()
  return req.user.userId
}

export const getToday = async (req: Request, res: Response) => {
  const userId = getUserId(req)

  const today = await statService.getToday(userId)

  return res.status(200).json({ data: today })
}

export const getOverview = async (req: Request, res: Response) => {
  const userId = getUserId(req)

  const query = validate(overviewStatSchema, req.query)

  const overview = await statService.getOverview(userId, query)

  return res.status(200).json({ data: overview })
}

export const listWrongQuestions = async (req: Request, res: Response) => {
  const userId = getUserId(req)

  const query = validate(wrongStatSchema, req.query)

  const { rows, total } = await statService.findWrongQuestions(userId, query)

  return res.status(200).json({
    data: rows,
    meta: { page: query.page, pageSize: query.pageSize, total },
  })
}
