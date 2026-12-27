import type { Request, Response } from 'express'
import { UnauthenticatedError } from '../../lib/errors.js'
import { idParamSchema } from '../../lib/common.schema.js'
import { validate } from '../../lib/validate.js'
import {
  adminOverviewStatsQuerySchema,
  aiUsageStatsQuerySchema,
  listUserQuerySchema,
  updateUserRoleSchema,
  updateUserStatusSchema,
} from './admin.schema.js'
import { adminService } from './admin.service.js'

export const listUsers = async (req: Request, res: Response) => {
  const query = validate(listUserQuerySchema, req.query)

  const { users, total } = await adminService.listUsers(query)

  return res.status(200).json({
    data: users,
    meta: {
      page: query.page,
      pageSize: query.pageSize,
      total,
    },
  })
}

export const updateUserRole = async (req: Request, res: Response) => {
  if (!req.user) {
    throw new UnauthenticatedError()
  }

  const { id } = validate(idParamSchema, req.params)

  const data = validate(updateUserRoleSchema, req.body)

  const user = await adminService.updateUserRole(req.user.userId, id, data)

  return res.status(200).json({
    data: user,
  })
}

export const updateUserStatus = async (req: Request, res: Response) => {
  if (!req.user) {
    throw new UnauthenticatedError()
  }

  const { id } = validate(idParamSchema, req.params)

  const data = validate(updateUserStatusSchema, req.body)

  const user = await adminService.updateUserStatus(req.user.userId, id, data)

  return res.status(200).json({
    data: user,
  })
}

export const getOverviewStats = async (req: Request, res: Response) => {
  const query = validate(adminOverviewStatsQuerySchema, req.query)

  const stats = await adminService.getOverviewStats(query)

  return res.status(200).json({
    data: stats,
  })
}

export const getAiUsageStats = async (req: Request, res: Response) => {
  const query = validate(aiUsageStatsQuerySchema, req.query)

  const stats = await adminService.getAiUsageStats(query)

  return res.status(200).json({
    data: stats,
  })
}
