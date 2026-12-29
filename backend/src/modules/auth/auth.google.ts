import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import jwt from 'jsonwebtoken'
import { toPublicUrl } from '../../lib/public-url.js'

// Đăng nhập bằng Google theo OAuth 2.0 Authorization Code + PKCE.
// Tài liệu: https://developers.google.com/identity/protocols/oauth2/web-server

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth'
const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const ISSUERS = ['https://accounts.google.com', 'accounts.google.com']
const TIMEOUT_MS = 10_000

// Mã lỗi gửi về trang /login qua tham số ?oauthError=
export type GoogleLoginErrorReason =
  | 'not_configured'
  | 'cancelled'
  | 'invalid_state'
  | 'email_unverified'
  | 'account_conflict'
  | 'account_locked'
  | 'failed'

export class GoogleLoginError extends Error {
  constructor(
    public readonly reason: GoogleLoginErrorReason,
    message: string = reason,
  ) {
    super(message)
    this.name = 'GoogleLoginError'
  }
}

export type GoogleConfig = {
  clientId: string
  clientSecret: string
  redirectUri: string
}

export type GoogleProfile = {
  googleId: string
  email: string
  emailVerified: boolean
  name: string | null
}

// Thiếu một trong ba biến thì coi như chưa bật đăng nhập Google
export const getGoogleConfig = (): GoogleConfig | null => {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim()
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim()
  const redirectUri = process.env.GOOGLE_REDIRECT_URI?.trim()

  if (!clientId || !clientSecret || !redirectUri) {
    return null
  }

  return {
    clientId,
    clientSecret,
    redirectUri: toPublicUrl('GOOGLE_REDIRECT_URI', redirectUri),
  }
}

// state chống giả mạo yêu cầu; codeVerifier/codeChallenge là cặp PKCE (S256)
export const createAuthRequest = () => {
  const state = randomBytes(32).toString('base64url')
  const codeVerifier = randomBytes(32).toString('base64url')
  const codeChallenge = createHash('sha256')
    .update(codeVerifier)
    .digest('base64url')

  return { state, codeVerifier, codeChallenge }
}

export const isSameState = (a: string, b: string): boolean => {
  const left = Buffer.from(a)
  const right = Buffer.from(b)

  return left.length === right.length && timingSafeEqual(left, right)
}

export const buildGoogleAuthUrl = (
  config: GoogleConfig,
  state: string,
  codeChallenge: string,
): string => {
  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    prompt: 'select_account',
  })

  return `${AUTH_URL}?${params.toString()}`
}

// Đổi code lấy id_token rồi đọc thông tin tài khoản Google
export const exchangeCodeForProfile = async (
  config: GoogleConfig,
  code: string,
  codeVerifier: string,
): Promise<GoogleProfile> => {
  let response: globalThis.Response

  try {
    response = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: config.clientId,
        client_secret: config.clientSecret,
        redirect_uri: config.redirectUri,
        grant_type: 'authorization_code',
        code_verifier: codeVerifier,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch (error) {
    const name = error instanceof Error ? error.name : 'UNKNOWN'
    throw new GoogleLoginError('failed', `Không gọi được Google (${name})`)
  }

  if (!response.ok) {
    throw new GoogleLoginError('failed', `Google trả HTTP ${response.status}`)
  }

  const body: unknown = await response.json().catch(() => null)
  const idToken = (body as { id_token?: unknown } | null)?.id_token

  if (typeof idToken !== 'string') {
    throw new GoogleLoginError('failed', 'Google không trả id_token')
  }

  return readIdToken(idToken, config.clientId)
}

// id_token nhận thẳng từ Google qua HTTPS, kèm client secret, nên theo hướng
// dẫn của Google chỉ cần kiểm tra các trường bên trong, không cần kiểm chữ ký.
const readIdToken = (idToken: string, clientId: string): GoogleProfile => {
  const claims = jwt.decode(idToken)

  if (!claims || typeof claims === 'string') {
    throw new GoogleLoginError('failed', 'id_token không đọc được')
  }

  const { iss, aud, exp, sub, email, email_verified, name } = claims

  const valid =
    typeof iss === 'string' &&
    ISSUERS.includes(iss) &&
    aud === clientId &&
    typeof exp === 'number' &&
    exp * 1000 > Date.now() &&
    typeof sub === 'string' &&
    sub.length > 0 &&
    typeof email === 'string' &&
    email.length > 0

  if (!valid) {
    throw new GoogleLoginError('failed', 'id_token không hợp lệ')
  }

  return {
    googleId: sub,
    email: email.trim().toLowerCase(),
    emailVerified: email_verified === true,
    name: typeof name === 'string' ? name : null,
  }
}
