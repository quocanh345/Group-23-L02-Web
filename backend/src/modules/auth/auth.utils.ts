import jwt, { type JwtPayload, type SignOptions } from 'jsonwebtoken'
//Kiểu dữ liệu lưu bên trong JWT
export interface AuthPayload extends JwtPayload {
  userId: number
  role: string
  // Bằng users.session_version lúc đăng nhập. Database tăng số này khi thu hồi
  // phiên (khóa tài khoản...), nên JWT mang số cũ bị authenticate từ chối.
  sessionVersion: number
}

//Đọc cấu hình từ .env
const JWT_SECRET = process.env.JWT_SECRET
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d'

if (!JWT_SECRET || JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET chưa được cấu hình hoặc quá ngắn')
}

//Tạo JWT
export const generateAccessToken = (payload: AuthPayload): string => {
  return jwt.sign(
    {
      userId: payload.userId,
      role: payload.role,
      sessionVersion: payload.sessionVersion,
    },
    JWT_SECRET,
    {
      expiresIn: JWT_EXPIRES_IN as SignOptions['expiresIn'],
    },
  )
}

//Xác minh JWT
export const verifyAccessToken = (token: string): AuthPayload => {
  const decoded = jwt.verify(token, JWT_SECRET)

  if (
    typeof decoded === 'string' ||
    typeof decoded.userId !== 'number' ||
    typeof decoded.role !== 'string' ||
    (decoded.sessionVersion !== undefined &&
      typeof decoded.sessionVersion !== 'number')
  ) {
    throw new Error('JWT payload không hợp lệ')
  }

  // JWT tạo trước khi có session_version (#200) không có trường này. Coi là 0
  // (giá trị mặc định của cột) để người đang đăng nhập không bị đăng xuất.
  return {
    ...decoded,
    sessionVersion: decoded.sessionVersion ?? 0,
  } as AuthPayload
}

// Dữ liệu giữ giữa lúc chuyển sang Google và lúc Google gọi lại callback
export interface GoogleStatePayload {
  state: string
  codeVerifier: string
  redirect: string
}

// audience riêng để không dùng lẫn với JWT đăng nhập
const GOOGLE_STATE_AUDIENCE = 'google-oauth-state'

export const signGoogleState = (payload: GoogleStatePayload): string => {
  return jwt.sign(
    {
      state: payload.state,
      codeVerifier: payload.codeVerifier,
      redirect: payload.redirect,
    },
    JWT_SECRET,
    { audience: GOOGLE_STATE_AUDIENCE, expiresIn: '10m' },
  )
}

// Sai chữ ký, hết hạn hoặc thiếu trường thì trả null
export const verifyGoogleState = (token: string): GoogleStatePayload | null => {
  try {
    const decoded = jwt.verify(token, JWT_SECRET, {
      audience: GOOGLE_STATE_AUDIENCE,
    })

    if (
      typeof decoded === 'string' ||
      typeof decoded.state !== 'string' ||
      typeof decoded.codeVerifier !== 'string' ||
      typeof decoded.redirect !== 'string'
    ) {
      return null
    }

    return {
      state: decoded.state,
      codeVerifier: decoded.codeVerifier,
      redirect: decoded.redirect,
    }
  } catch {
    return null
  }
}
