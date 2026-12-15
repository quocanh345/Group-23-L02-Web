import type { Request, Response } from 'express'
import { UnauthenticatedError } from '../../lib/errors.js'
import { aiQuotaService } from './ai-quota.service.js'

export const getAiQuota = async (req: Request, res: Response) => {
  if (!req.user) {
    throw new UnauthenticatedError()
  }

  const quota = await aiQuotaService.getQuota(req.user.userId)

  return res.status(200).json({
    data: quota,
  })
}
