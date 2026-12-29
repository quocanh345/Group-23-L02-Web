import bcrypt from 'bcryptjs'
import { AppError, UnauthenticatedError } from '../../lib/errors.js'
import {
  UserRepository,
  type SafeUser,
  type SessionState,
  type UserWithSession,
} from '../users/user.repository.js'
import {
  EmailTakenError,
  InvalidCredentialsError,
  UserNotFoundError,
} from '../users/user.errors.js'
import type { ChangePasswordInput } from './auth.schema.js'
import { GoogleLoginError, type GoogleProfile } from './auth.google.js'

const FULL_NAME_MAX = 100

// Tên lấy từ Google; không có thì dùng phần trước @ của email.
// Cắt theo ký tự (không theo đơn vị UTF-16) để không làm vỡ chữ.
const toFullName = (profile: GoogleProfile): string => {
  const name =
    profile.name?.trim() || profile.email.split('@')[0] || 'Người dùng'

  return Array.from(name).slice(0, FULL_NAME_MAX).join('')
}

type RegisterData = {
  email: string
  password: string
  fullName: string
}

type LoginData = {
  email: string
  password: string
}

// Kết quả đăng nhập: user để trả cho client, sessionVersion để tạo JWT
export type LoginResult = {
  user: SafeUser
  sessionVersion: number
}

const toLoginResult = ({
  sessionVersion,
  ...user
}: UserWithSession): LoginResult => ({ user, sessionVersion })

const accountLockedError = () =>
  new AppError(
    'ACCOUNT_LOCKED',
    'Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.',
  )

export class AuthService {
  constructor(private readonly userRepository: UserRepository) {}

  //Đăng ký
  async register(data: RegisterData): Promise<LoginResult> {
    const existingUser = await this.userRepository.findByEmail(data.email)

    if (existingUser) {
      throw new AppError('EMAIL_TAKEN', 'Email đã được sử dụng')
    }

    const passwordHash = await bcrypt.hash(data.password, 12)

    try {
      const created = await this.userRepository.create({
        email: data.email,
        passwordHash,
        fullName: data.fullName,
      })

      return toLoginResult(created)
    } catch (error) {
      //2 request trùng email 1 lúc
      if (error instanceof EmailTakenError) {
        throw new AppError('EMAIL_TAKEN', 'Email đã được sử dụng')
      }
      throw error
    }
  }

  async login(data: LoginData): Promise<LoginResult> {
    const user = await this.userRepository.findByEmailWithPassword(data.email)

    // Tài khoản chỉ đăng nhập bằng Google không có mật khẩu: báo như sai mật khẩu
    if (!user || !user.passwordHash) {
      throw new InvalidCredentialsError()
    }

    const isPasswordValid = await bcrypt.compare(
      data.password,
      user.passwordHash,
    )

    if (!isPasswordValid) {
      throw new InvalidCredentialsError()
    }

    // Kiểm tra sau mật khẩu để người không biết mật khẩu không dò được
    // tài khoản nào đang bị khóa
    if (user.status === 'locked') {
      throw accountLockedError()
    }

    //Không trả passwordHash
    const { passwordHash: _passwordHash, ...rest } = user

    return toLoginResult(rest)
  }

  // Đăng nhập bằng Google: đã liên kết thì vào luôn; email trùng tài khoản có
  // sẵn (Google đã xác minh) thì gộp vào; chưa có thì tạo tài khoản mới.
  // Tài khoản bị khóa thì từ chối, và không gắn Google vào tài khoản bị khóa.
  async loginWithGoogle(profile: GoogleProfile): Promise<LoginResult> {
    const linkedUser = await this.userRepository.findByGoogleId(
      profile.googleId,
    )

    if (linkedUser) {
      if (linkedUser.status === 'locked') {
        throw new GoogleLoginError('account_locked', 'Tài khoản bị khóa')
      }

      return toLoginResult(linkedUser)
    }

    if (!profile.emailVerified) {
      throw new GoogleLoginError('email_unverified', 'Email chưa xác minh')
    }

    const existingUser = await this.userRepository.findByEmailWithGoogleId(
      profile.email,
    )

    if (existingUser) {
      if (existingUser.status === 'locked') {
        throw new GoogleLoginError('account_locked', 'Tài khoản bị khóa')
      }

      // Email này đã gắn với một tài khoản Google khác
      if (existingUser.googleId) {
        throw new GoogleLoginError('account_conflict', 'Email đã liên kết')
      }

      const linked = await this.userRepository.linkGoogleId(
        existingUser.id,
        profile.googleId,
      )

      if (!linked) {
        throw new GoogleLoginError('account_conflict', 'Liên kết thất bại')
      }

      // Bị khóa ngay giữa lúc kiểm tra và lúc liên kết
      if (linked.status === 'locked') {
        throw new GoogleLoginError('account_locked', 'Tài khoản bị khóa')
      }

      return toLoginResult(linked)
    }

    try {
      const created = await this.userRepository.create({
        email: profile.email,
        fullName: toFullName(profile),
        googleId: profile.googleId,
      })

      return toLoginResult(created)
    } catch (error) {
      // 2 request cùng tạo một tài khoản
      if (error instanceof EmailTakenError) {
        throw new GoogleLoginError('account_conflict', 'Tạo tài khoản trùng')
      }
      throw error
    }
  }

  // authenticate gọi ở mọi request cần đăng nhập. Trả trạng thái tài khoản
  // hiện tại nếu phiên (JWT mang sessionVersion) còn hiệu lực; không thì báo 401.
  async verifySession(
    userId: number,
    sessionVersion: number,
  ): Promise<SessionState> {
    const session = await this.userRepository.findSessionState(userId)

    if (!session) {
      throw new UnauthenticatedError('Tài khoản không còn tồn tại')
    }

    // 401 (không phải 403) để frontend xóa phiên và chuyển về trang đăng nhập
    if (session.status === 'locked') {
      throw new UnauthenticatedError('Tài khoản đã bị khóa')
    }

    if (session.sessionVersion !== sessionVersion) {
      throw new UnauthenticatedError(
        'Phiên đăng nhập đã bị thu hồi, vui lòng đăng nhập lại',
      )
    }

    return session
  }

  async getCurrentUser(userId: number): Promise<SafeUser> {
    const user = await this.userRepository.findById(userId)

    if (!user) {
      throw new UnauthenticatedError('Tài khoản không còn tồn tại')
    }

    return user
  }

  async changePassword(
    userId: number,
    data: ChangePasswordInput,
  ): Promise<{ role: SafeUser['role']; sessionVersion: number }> {
    const user = await this.userRepository.findPasswordById(userId)

    if (!user) {
      throw new UnauthenticatedError('Tài khoản không còn tồn tại')
    }

    if (!user.passwordHash) {
      throw new AppError('VALIDATION_ERROR', 'Dữ liệu không hợp lệ', [
        {
          field: 'currentPassword',
          message: 'Tài khoản này đăng nhập bằng Google, chưa có mật khẩu',
        },
      ])
    }

    const invalidPassword = () =>
      new AppError('VALIDATION_ERROR', 'Dữ liệu không hợp lệ', [
        {
          field: 'currentPassword',
          message: 'Mật khẩu hiện tại không đúng',
        },
      ])

    const valid = await bcrypt.compare(data.currentPassword, user.passwordHash)

    if (!valid) {
      throw invalidPassword()
    }

    if (data.newPassword === data.currentPassword) {
      throw new AppError('VALIDATION_ERROR', 'Dữ liệu không hợp lệ', [
        {
          field: 'newPassword',
          message: 'Mật khẩu mới phải khác mật khẩu hiện tại',
        },
      ])
    }

    const newHash = await bcrypt.hash(data.newPassword, 12)

    const updated = await this.userRepository.updatePasswordIfUnchanged(
      userId,
      user.passwordHash,
      newHash,
    )

    switch (updated.kind) {
      case 'ok':
        return {
          role: updated.role,
          sessionVersion: updated.sessionVersion,
        }
      case 'not_found':
        throw new UnauthenticatedError('Tài khoản không còn tồn tại')
      case 'locked':
        throw new UnauthenticatedError('Tài khoản đã bị khóa')
      case 'changed':
        throw invalidPassword()
    }
  }

  async updateFullName(userId: number, fullName: string): Promise<SafeUser> {
    try {
      return await this.userRepository.update(userId, { fullName })
    } catch (error) {
      if (error instanceof UserNotFoundError) {
        throw new UnauthenticatedError('Tài khoản không còn tồn tại')
      }

      throw error
    }
  }
}

export const authService = new AuthService(new UserRepository())
