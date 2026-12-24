import bcrypt from 'bcryptjs'
import { AppError, UnauthenticatedError } from '../../lib/errors.js'
import { UserRepository, type SafeUser } from '../users/user.repository.js'
import {
  EmailTakenError,
  InvalidCredentialsError,
  UserNotFoundError,
} from '../users/user.errors.js'
import type { ChangePasswordInput } from './auth.schema.js'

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

    if (!user) {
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
