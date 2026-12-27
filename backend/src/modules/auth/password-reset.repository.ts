import prisma from '../../lib/prisma.js'

const DAY_MS = 24 * 60 * 60 * 1000

export type ResetAccount = {
  id: number
  email: string
  fullName: string
  // false: tài khoản chỉ đăng nhập bằng Google
  hasPassword: boolean
}

export type ConsumeTokenResult =
  { kind: 'ok'; userId: number } | { kind: 'invalid' }

export class PasswordResetRepository {
  async findAccountByEmail(email: string): Promise<ResetAccount | null> {
    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, fullName: true, passwordHash: true },
    })

    if (!user) return null

    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      hasPassword: user.passwordHash !== null,
    }
  }

  // Cấp mã mới và vô hiệu các mã cũ còn hiệu lực của người đó.
  // Khóa dòng người dùng trước, nên hai yêu cầu cùng lúc chạy lần lượt và
  // chỉ mã cấp sau cùng dùng được.
  async issueToken(
    userId: number,
    tokenHash: string,
    expiresAt: Date,
    now: Date,
  ): Promise<void> {
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`

      await tx.passwordResetToken.updateMany({
        where: { userId, usedAt: null },
        data: { usedAt: now },
      })

      await tx.passwordResetToken.create({
        data: { userId, tokenHash, expiresAt },
      })

      // Dọn bớt: mọi mã đều hết hạn sau 15 phút, nên mã hết hạn quá 1 ngày
      // (của bất kỳ ai) không còn tác dụng gì
      await tx.passwordResetToken.deleteMany({
        where: { expiresAt: { lt: new Date(now.getTime() - DAY_MS) } },
      })
    })
  }

  // Mã còn dùng được không (chưa dùng, chưa hết hạn). Chỉ để từ chối sớm,
  // trước khi băm mật khẩu; consumeToken vẫn kiểm tra lại.
  async isTokenUsable(tokenHash: string, now: Date): Promise<boolean> {
    const token = await prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      select: { usedAt: true, expiresAt: true },
    })

    return Boolean(token && token.usedAt === null && token.expiresAt > now)
  }

  // Dùng mã trong một giao dịch: đánh dấu mã đã dùng, đổi mật khẩu, tăng
  // session_version (đăng xuất mọi nơi) và vô hiệu các mã còn lại của người đó.
  // Không đổi status: tài khoản đang bị khóa vẫn bị khóa.
  async consumeToken(
    tokenHash: string,
    newPasswordHash: string,
    now: Date,
  ): Promise<ConsumeTokenResult> {
    return await prisma.$transaction(
      async (tx): Promise<ConsumeTokenResult> => {
        const token = await tx.passwordResetToken.findUnique({
          where: { tokenHash },
          select: { id: true, userId: true },
        })

        if (!token) return { kind: 'invalid' }

        // Đánh dấu có điều kiện: hai yêu cầu cùng một mã thì yêu cầu sau phải
        // chờ yêu cầu trước xong, rồi thấy mã đã dùng nên không cập nhật được
        const claimed = await tx.passwordResetToken.updateMany({
          where: { id: token.id, usedAt: null, expiresAt: { gt: now } },
          data: { usedAt: now },
        })

        if (claimed.count !== 1) return { kind: 'invalid' }

        await tx.user.update({
          where: { id: token.userId },
          data: {
            passwordHash: newPasswordHash,
            sessionVersion: { increment: 1 },
          },
        })

        await tx.passwordResetToken.updateMany({
          where: { userId: token.userId, usedAt: null },
          data: { usedAt: now },
        })

        return { kind: 'ok', userId: token.userId }
      },
    )
  }
}
