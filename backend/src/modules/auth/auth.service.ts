import bcrypt from 'bcryptjs'
import { AppError, UnauthenticatedError } from '../../lib/errors.js'
import { UserRepository, type SafeUser } from '../users/user.repository.js'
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

export class AuthService {
  constructor(private readonly userRepository: UserRepository) {}

  //Đăng ký
  async register(data: RegisterData): Promise<SafeUser> {
    const existingUser = await this.userRepository.findByEmail(data.email)

    if (existingUser) {
      throw new AppError('EMAIL_TAKEN', 'Email đã được sử dụng')
    }

    const passwordHash = await bcrypt.hash(data.password, 12)

    try {
      return await this.userRepository.create({
        email: data.email,
        passwordHash,
        fullName: data.fullName,
      })
    } catch (error) {
      //2 request trùng email 1 lúc
      if (error instanceof EmailTakenError) {
        throw new AppError('EMAIL_TAKEN', 'Email đã được sử dụng')
      }
      throw error
    }
  }

  async login(data: LoginData): Promise<SafeUser> {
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

    //Không trả passwordHash
    const { passwordHash, ...safeUser } = user

    return safeUser
  }

  // Đăng nhập bằng Google: đã liên kết thì vào luôn; email trùng tài khoản có
  // sẵn (Google đã xác minh) thì gộp vào; chưa có thì tạo tài khoản mới.
  async loginWithGoogle(profile: GoogleProfile): Promise<SafeUser> {
    const linkedUser = await this.userRepository.findByGoogleId(
      profile.googleId,
    )

    if (linkedUser) {
      return linkedUser
    }

    if (!profile.emailVerified) {
      throw new GoogleLoginError('email_unverified', 'Email chưa xác minh')
    }

    const existingUser = await this.userRepository.findByEmailWithGoogleId(
      profile.email,
    )

    if (existingUser) {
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

      return linked
    }

    try {
      return await this.userRepository.create({
        email: profile.email,
        fullName: toFullName(profile),
        googleId: profile.googleId,
      })
    } catch (error) {
      // 2 request cùng tạo một tài khoản
      if (error instanceof EmailTakenError) {
        throw new GoogleLoginError('account_conflict', 'Tạo tài khoản trùng')
      }
      throw error
    }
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
  ): Promise<void> {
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

    if (!updated) {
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
