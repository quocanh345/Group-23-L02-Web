import type { Request, Response } from 'express'
import { UnauthenticatedError } from '../../lib/errors.js'
import { validate } from '../../lib/validate.js'
import { wrongStatSchema } from './stat.schema.js'
import { statService } from './stat.service.js'

const getUserId = (req: Request): number => {
  if (!req.user) throw new UnauthenticatedError()
  return req.user.userId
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
