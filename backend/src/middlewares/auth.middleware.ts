import type { Request, Response, NextFunction } from 'express'
import {
  verifyAccessToken,
  type AuthPayload,
} from '../modules/auth/auth.utils.js'
import { COOKIE_NAME, cookieOptions } from '../modules/auth/auth.cookie.js'
import { AppError, UnauthenticatedError } from '../lib/errors.js'
import { authService } from '../modules/auth/auth.service.js'

//Mở rộng kiểu Request để lưu tt user
declare global {
  namespace Express {
    interface Request {
      user?: {
        userId: number
        role: string
      }
    }
  }
}

export const authenticate = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  //Đọc JWT từ Cookie
  const token = req.cookies?.[COOKIE_NAME]
  if (!token) {
    throw new UnauthenticatedError()
  }

  let payload: AuthPayload

  try {
    payload = verifyAccessToken(token)
  } catch {
    res.clearCookie(COOKIE_NAME, cookieOptions)
    throw new UnauthenticatedError(
      'Phiên đăng nhập không hợp lệ hoặc đã hết hạn',
    )
  }

  // JWT hợp lệ chưa đủ: kiểm tra trong database tài khoản còn tồn tại,
  // chưa bị khóa và phiên chưa bị thu hồi (sessionVersion khớp)
  try {
    const session = await authService.verifySession(
      payload.userId,
      payload.sessionVersion,
    )

    // Vai trò lấy từ database, không lấy từ JWT, để đổi vai trò có hiệu lực ngay
    req.user = {
      userId: payload.userId,
      role: session.role,
    }
  } catch (error) {
    if (error instanceof UnauthenticatedError) {
      res.clearCookie(COOKIE_NAME, cookieOptions)
    }
    throw error
  }

  return next()
}

export const requireAdmin = (
  req: Request,
  _res: Response,
  next: NextFunction,
) => {
  if (!req.user) {
    throw new UnauthenticatedError()
  }

  // authenticate đã đọc vai trò mới nhất từ database
  if (req.user.role !== 'admin') {
    throw new AppError('FORBIDDEN', 'Bạn không có quyền thực hiện thao tác này')
  }

  return next()
}
