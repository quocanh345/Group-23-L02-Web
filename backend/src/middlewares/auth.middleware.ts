import type { Request, Response, NextFunction } from 'express'
import { verifyAccessToken } from '../modules/auth/auth.utils.js'
import { COOKIE_NAME } from '../modules/auth/auth.cookie.js'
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

export const authenticate = (
  req: Request,
  _res: Response,
  next: NextFunction,
) => {
  //Đọc JWT từ Cookie
  const token = req.cookies?.[COOKIE_NAME]
  if (!token) {
    return next(new UnauthenticatedError())
  }

  try {
    const payLoad = verifyAccessToken(token)
    req.user = {
      userId: payLoad.userId,
      role: payLoad.role,
    }

    return next()
  } catch {
    return next(
      new UnauthenticatedError('Phiên đăng nhập không hợp lệ hoặc đã hết hạn'),
    )
  }
}

export const requireAdmin = async (
  req: Request,
  _res: Response,
  next: NextFunction,
) => {
  if (!req.user) {
    throw new UnauthenticatedError()
  }

  const user = await authService.getCurrentUser(req.user.userId)

  if (user.role !== 'admin') {
    throw new AppError('FORBIDDEN', 'Bạn không có quyền thực hiện thao tác này')
  }

  req.user.role = user.role

  return next()
}
