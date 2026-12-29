import type { Request, Response } from 'express'
import {
  generateAccessToken,
  signGoogleState,
  verifyGoogleState,
} from './auth.utils.js'
import {
  COOKIE_NAME,
  cookieOptions,
  GOOGLE_STATE_COOKIE,
  googleStateCookieOptions,
} from './auth.cookie.js'
import {
  buildGoogleAuthUrl,
  createAuthRequest,
  exchangeCodeForProfile,
  getGoogleConfig,
  GoogleLoginError,
  isSameState,
  type GoogleLoginErrorReason,
} from './auth.google.js'
import { authService } from './auth.service.js'
import { UnauthenticatedError } from '../../lib/errors.js'
import { getFrontendOrigin } from '../../lib/frontend.js'
import {
  enforceRateLimit,
  getClientIp,
  RateLimiter,
} from '../../lib/rate-limit.js'
import { validate } from '../../lib/validate.js'
import {
  registerSchema,
  loginSchema,
  updateMeSchema,
  changePasswordSchema,
} from './auth.schema.js'

const AUTH_WINDOW_MS = 15 * 60 * 1000

// Giới hạn trong mỗi 15 phút để chống dò mật khẩu và tạo tài khoản hàng loạt
const registerByIp = new RateLimiter(10, AUTH_WINDOW_MS)
const loginByIp = new RateLimiter(30, AUTH_WINDOW_MS)
const loginByEmail = new RateLimiter(10, AUTH_WINDOW_MS)

//Register
export const register = async (req: Request, res: Response) => {
  enforceRateLimit(res, registerByIp, getClientIp(req))

  const data = validate(registerSchema, req.body)

  //Gọi service đăng ký
  const { user, sessionVersion } = await authService.register({
    email: data.email,
    password: data.password,
    fullName: data.fullName,
  })

  //Tạo JWT
  const accessToken = generateAccessToken({
    userId: user.id,
    role: user.role,
    sessionVersion,
  })
  //Lưu JWT trong HTTPOnly Cookie
  res.cookie(COOKIE_NAME, accessToken, cookieOptions)

  return res.status(201).json({ data: user })
}

//Login
export const login = async (req: Request, res: Response) => {
  enforceRateLimit(res, loginByIp, getClientIp(req))

  const data = validate(loginSchema, req.body)

  enforceRateLimit(res, loginByEmail, data.email)

  //Gọi service đăng nhập
  const { user, sessionVersion } = await authService.login({
    email: data.email,
    password: data.password,
  })

  //Tạo JWT
  const accessToken = generateAccessToken({
    userId: user.id,
    role: user.role,
    sessionVersion,
  })

  res.cookie(COOKIE_NAME, accessToken, cookieOptions)

  return res.status(200).json({
    data: user,
  })
}

export const getMe = async (req: Request, res: Response) => {
  if (!req.user) {
    throw new UnauthenticatedError()
  }

  const user = await authService.getCurrentUser(req.user.userId)

  return res.status(200).json({ data: user })
}

export const updateMe = async (req: Request, res: Response) => {
  if (!req.user) {
    throw new UnauthenticatedError()
  }

  const data = validate(updateMeSchema, req.body)

  const user = await authService.updateFullName(req.user.userId, data.fullName)

  return res.status(200).json({ data: user })
}

export const logout = (_req: Request, res: Response) => {
  res.clearCookie(COOKIE_NAME, cookieOptions)

  return res.status(204).end()
}

// ---------- Đăng nhập bằng Google ----------

const DEFAULT_REDIRECT = '/dashboard'

// Chỉ nhận đường dẫn nội bộ dạng "/...": không nhận "//host", dấu "\" hay
// khoảng trắng, để không bị lợi dụng chuyển người dùng sang trang ngoài.
const toSafeRedirectPath = (value: unknown): string => {
  if (
    typeof value === 'string' &&
    value.length <= 2000 &&
    /^\/(?![/\\])[^\\\s]*$/.test(value)
  ) {
    return value
  }

  return DEFAULT_REDIRECT
}

const redirectToLoginError = (res: Response, reason: GoogleLoginErrorReason) =>
  res.redirect(`${getFrontendOrigin()}/login?oauthError=${reason}`)

// Bước 1: chuyển trình duyệt sang trang chọn tài khoản Google
export const startGoogleLogin = (req: Request, res: Response) => {
  const config = getGoogleConfig()

  if (!config) {
    return redirectToLoginError(res, 'not_configured')
  }

  const { state, codeVerifier, codeChallenge } = createAuthRequest()

  res.cookie(
    GOOGLE_STATE_COOKIE,
    signGoogleState({
      state,
      codeVerifier,
      redirect: toSafeRedirectPath(req.query.redirect),
    }),
    googleStateCookieOptions,
  )

  return res.redirect(buildGoogleAuthUrl(config, state, codeChallenge))
}

// Bước 2: Google chuyển về đây kèm code. Đây là trang trình duyệt mở, không
// phải API JSON, nên mọi lỗi đều chuyển về /login?oauthError=<mã>.
export const googleCallback = async (req: Request, res: Response) => {
  const savedToken: unknown = req.cookies?.[GOOGLE_STATE_COOKIE]

  // state chỉ dùng một lần
  res.clearCookie(GOOGLE_STATE_COOKIE, googleStateCookieOptions)

  try {
    const config = getGoogleConfig()

    if (!config) {
      throw new GoogleLoginError('not_configured')
    }

    const { code, state, error } = req.query

    // Người dùng bấm Hủy thì Google trả error=access_denied
    if (error !== undefined) {
      throw new GoogleLoginError(
        error === 'access_denied' ? 'cancelled' : 'failed',
        `Google báo lỗi: ${String(error).slice(0, 50)}`,
      )
    }

    const saved =
      typeof savedToken === 'string' ? verifyGoogleState(savedToken) : null

    if (
      !saved ||
      typeof state !== 'string' ||
      !isSameState(state, saved.state)
    ) {
      throw new GoogleLoginError(
        'invalid_state',
        'state không khớp hoặc hết hạn',
      )
    }

    if (typeof code !== 'string' || code.length === 0) {
      throw new GoogleLoginError('failed', 'Thiếu code')
    }

    const profile = await exchangeCodeForProfile(
      config,
      code,
      saved.codeVerifier,
    )

    const { user, sessionVersion } = await authService.loginWithGoogle(profile)

    const accessToken = generateAccessToken({
      userId: user.id,
      role: user.role,
      sessionVersion,
    })

    res.cookie(COOKIE_NAME, accessToken, cookieOptions)

    return res.redirect(
      `${getFrontendOrigin()}${toSafeRedirectPath(saved.redirect)}`,
    )
  } catch (error) {
    if (error instanceof GoogleLoginError) {
      console.error('[Google login]', error.reason, error.message)
      return redirectToLoginError(res, error.reason)
    }

    console.error('[Google login] Lỗi hệ thống:', error)
    return redirectToLoginError(res, 'failed')
  }
}

export const changePassword = async (req: Request, res: Response) => {
  if (!req.user) {
    throw new UnauthenticatedError()
  }

  const data = validate(changePasswordSchema, req.body)

  const { role, sessionVersion } = await authService.changePassword(
    req.user.userId,
    data,
  )

  // Cấp lại cookie với sessionVersion mới cho phiên hiện tại;
  // mọi phiên trên thiết bị khác vẫn giữ số cũ nên bị thu hồi ngay.
  const accessToken = generateAccessToken({
    userId: req.user.userId,
    role,
    sessionVersion,
  })
  res.cookie(COOKIE_NAME, accessToken, cookieOptions)

  return res.status(204).end()
}
