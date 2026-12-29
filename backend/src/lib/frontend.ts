import { toPublicUrl } from './public-url.js'

// Địa chỉ frontend lấy từ CORS_ORIGIN, dùng cho CORS trong server.ts.
// Cũng dùng để tạo liên kết gửi cho người dùng (chuyển trang sau khi đăng nhập
// Google, liên kết trong email), nên chỉ lấy từ cấu hình, không lấy từ request.
export const getFrontendOrigin = (): string =>
  toPublicUrl(
    'CORS_ORIGIN',
    (process.env.CORS_ORIGIN || 'http://localhost:5173')
      .trim()
      .replace(/\/+$/, ''),
  )
