import type { CookieOptions } from 'express'

export const COOKIE_NAME = 'access_token'

export const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/',
  maxAge: 7 * 24 * 60 * 60 * 1000,
}

// Cookie tạm giữ state và PKCE trong lúc đăng nhập bằng Google.
// Chỉ gửi kèm các đường dẫn /api/auth/google..., hết hạn sau 10 phút.
export const GOOGLE_STATE_COOKIE = 'oauth_google'

export const googleStateCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/api/auth/google',
  maxAge: 10 * 60 * 1000,
}
