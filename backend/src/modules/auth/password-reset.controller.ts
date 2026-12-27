import type { Request, Response } from 'express'
import { AppError } from '../../lib/errors.js'
import { RateLimiter } from '../../lib/rate-limit.js'
import { validate } from '../../lib/validate.js'
import { forgotPasswordSchema, resetPasswordSchema } from './auth.schema.js'
import { passwordResetService } from './password-reset.service.js'

const WINDOW_MS = 15 * 60 * 1000

// Giới hạn trong mỗi 15 phút
const forgotByIp = new RateLimiter(10, WINDOW_MS)
const forgotByEmail = new RateLimiter(3, WINDOW_MS)
const resetByIp = new RateLimiter(20, WINDOW_MS)

const FORGOT_MESSAGE =
  'Nếu email này đã đăng ký, chúng tôi đã gửi hướng dẫn đặt lại mật khẩu. Vui lòng kiểm tra hộp thư, kể cả thư rác.'

const clientKey = (req: Request) =>
  req.ip ?? req.socket.remoteAddress ?? 'unknown'

const enforceLimit = (res: Response, limiter: RateLimiter, key: string) => {
  const waitSeconds = limiter.consume(key)

  if (waitSeconds > 0) {
    res.set('Retry-After', String(waitSeconds))

    throw new AppError(
      'TOO_MANY_REQUESTS',
      `Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau ${Math.ceil(waitSeconds / 60)} phút.`,
    )
  }
}

// POST /api/auth/forgot-password
// Luôn trả cùng một phản hồi, dù email có tài khoản hay không
export const forgotPassword = async (req: Request, res: Response) => {
  enforceLimit(res, forgotByIp, clientKey(req))

  const { email } = validate(forgotPasswordSchema, req.body)

  // Đếm theo email cho mọi email hợp lệ, có tài khoản hay không
  enforceLimit(res, forgotByEmail, email)

  await passwordResetService.requestReset(email)

  return res.status(200).json({ data: { message: FORGOT_MESSAGE } })
}

// POST /api/auth/reset-password
export const resetPassword = async (req: Request, res: Response) => {
  enforceLimit(res, resetByIp, clientKey(req))

  const data = validate(resetPasswordSchema, req.body)

  await passwordResetService.resetPassword(data.token, data.newPassword)

  return res.status(204).end()
}
