import type { Request, Response } from 'express'
import { AppError } from './errors.js'

// Giới hạn số lần gọi của một khóa (IP, email...) trong một khoảng thời gian.
// Lưu trong bộ nhớ của backend: đủ cho một máy chủ chạy đơn lẻ như dự án này,
// khởi động lại backend thì đếm lại từ đầu.
export class RateLimiter {
  // Thời điểm các lần gọi còn nằm trong khoảng thời gian, theo từng khóa
  private readonly hits = new Map<string, number[]>()

  constructor(
    private readonly max: number,
    private readonly windowMs: number,
  ) {}

  // Ghi nhận một lần gọi. Trả về 0 nếu được phép, hoặc số giây phải chờ
  // nếu đã đủ `max` lần trong `windowMs` gần nhất (lần bị từ chối không được tính).
  consume(key: string, now = Date.now()): number {
    const windowStart = now - this.windowMs
    const recent = (this.hits.get(key) ?? []).filter(
      (time) => time > windowStart,
    )

    if (recent.length >= this.max) {
      this.hits.set(key, recent)

      const oldest = recent[0] ?? now

      return Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000))
    }

    recent.push(now)
    this.hits.set(key, recent)
    this.prune(windowStart)

    return 0
  }

  // Bỏ các khóa đã hết hạn để bộ nhớ không tăng mãi
  private prune(windowStart: number) {
    if (this.hits.size < 1000) return

    for (const [key, times] of this.hits) {
      const last = times[times.length - 1]

      if (last === undefined || last <= windowStart) {
        this.hits.delete(key)
      }
    }
  }
}

export const getClientIp = (req: Request): string =>
  req.ip ?? req.socket.remoteAddress ?? 'unknown'

export const enforceRateLimit = (
  res: Response,
  limiter: RateLimiter,
  key: string,
  buildMessage?: (waitSeconds: number) => string,
): void => {
  const waitSeconds = limiter.consume(key)

  if (waitSeconds > 0) {
    res.set('Retry-After', String(waitSeconds))

    const message = buildMessage
      ? buildMessage(waitSeconds)
      : `Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau ${Math.ceil(waitSeconds / 60)} phút.`

    throw new AppError('TOO_MANY_REQUESTS', message)
  }
}
