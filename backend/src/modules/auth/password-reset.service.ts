import { createHash, randomBytes } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import bcrypt from 'bcryptjs'
import { AppError } from '../../lib/errors.js'
import { getFrontendOrigin } from '../../lib/frontend.js'
import { sendMail, type MailMessage } from '../../lib/mailer.js'
import { PasswordResetRepository } from './password-reset.repository.js'
import {
  buildGoogleAccountMail,
  buildResetPasswordMail,
} from './password-reset.mail.js'

export const RESET_TOKEN_TTL_MINUTES = 15

// Yêu cầu quên mật khẩu luôn mất ít nhất chừng này thời gian, dù email có
// tài khoản hay không, để không đoán được qua thời gian phản hồi
const MIN_RESPONSE_MS = 600

type SendMail = (message: MailMessage) => Promise<void>

// Chỉ lưu SHA-256 của mã trong database, mã gốc chỉ nằm trong email
export const hashResetToken = (token: string) =>
  createHash('sha256').update(token).digest('hex')

const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : String(error)

export class PasswordResetService {
  constructor(
    private readonly repository: PasswordResetRepository,
    private readonly send: SendMail = sendMail,
    private readonly minResponseMs = MIN_RESPONSE_MS,
  ) {}

  // Không báo email có tồn tại hay không: mọi trường hợp đều kết thúc giống nhau.
  // Email được gửi sau khi trả lời (không chờ), nên lỗi gửi mail không làm
  // thay đổi phản hồi; lỗi chỉ được ghi log, không kèm mã hay liên kết.
  async requestReset(email: string): Promise<void> {
    const startedAt = Date.now()

    try {
      const mail = await this.prepareMail(email)

      if (mail) {
        void this.send(mail).catch((error: unknown) => {
          console.error(
            '[Password reset] Gửi email thất bại:',
            errorMessage(error),
          )
        })
      }
    } catch (error) {
      console.error(
        '[Password reset] Lỗi khi tạo yêu cầu:',
        errorMessage(error),
      )
    }

    const remaining = startedAt + this.minResponseMs - Date.now()

    if (remaining > 0) {
      await sleep(remaining)
    }
  }

  private async prepareMail(email: string): Promise<MailMessage | null> {
    const account = await this.repository.findAccountByEmail(email)

    if (!account) return null

    if (!account.hasPassword) {
      return {
        to: account.email,
        ...buildGoogleAccountMail({
          fullName: account.fullName,
          loginUrl: `${getFrontendOrigin()}/login`,
        }),
      }
    }

    // 32 byte ngẫu nhiên (256 bit), dạng base64url để đặt thẳng vào URL
    const token = randomBytes(32).toString('base64url')
    const now = new Date()
    const expiresAt = new Date(
      now.getTime() + RESET_TOKEN_TTL_MINUTES * 60 * 1000,
    )

    await this.repository.issueToken(
      account.id,
      hashResetToken(token),
      expiresAt,
      now,
    )

    return {
      to: account.email,
      ...buildResetPasswordMail({
        fullName: account.fullName,
        link: `${getFrontendOrigin()}/reset-password?token=${token}`,
        ttlMinutes: RESET_TOKEN_TTL_MINUTES,
      }),
    }
  }

  // Đặt mật khẩu mới bằng mã trong email. Không đăng nhập hộ và không mở khóa.
  async resetPassword(token: string, newPassword: string): Promise<void> {
    const tokenHash = hashResetToken(token)
    const invalidToken = () =>
      new AppError(
        'INVALID_RESET_TOKEN',
        'Liên kết đặt lại mật khẩu không hợp lệ, đã hết hạn hoặc đã được dùng',
      )

    // Từ chối sớm để không tốn công băm mật khẩu cho mã sai
    if (!(await this.repository.isTokenUsable(tokenHash, new Date()))) {
      throw invalidToken()
    }

    const passwordHash = await bcrypt.hash(newPassword, 12)
    const result = await this.repository.consumeToken(
      tokenHash,
      passwordHash,
      new Date(),
    )

    if (result.kind !== 'ok') {
      throw invalidToken()
    }
  }
}

export const passwordResetService = new PasswordResetService(
  new PasswordResetRepository(),
)
