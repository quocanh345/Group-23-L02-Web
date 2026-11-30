import type { Request, Response, NextFunction } from 'express'
import { verifyAccessToken } from '../modules/auth/auth.utils.js'
import { COOKIE_NAME } from '../modules/auth/auth.cookie.js'
import { AppError, UnauthenticatedError } from '../lib/errors.js'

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

export const requireAdmin = (
  req: Request,
  _res: Response,
  next: NextFunction,
) => {
  if (!req.user) {
    return next(new UnauthenticatedError())
  }

  if (req.user.role !== 'admin') {
    return next(
      new AppError('FORBIDDEN', 'Bạn không có quyền thực hiện thao tác này'),
    )
  }
  return next()
}
