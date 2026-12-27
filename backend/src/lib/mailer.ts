import nodemailer from 'nodemailer'

export type MailMessage = {
  to: string
  subject: string
  text: string
  html: string
}

type MailConfig = {
  host: string
  port: number
  user?: string
  pass?: string
  from: string
}

const DEFAULT_PORT = 587

// Đọc cấu hình SMTP trong .env. Thiếu SMTP_HOST thì coi như chưa cấu hình.
// SMTP_USER và SMTP_PASS để trống được (ví dụ khi dùng Mailpit trên máy).
export const getMailConfig = (): MailConfig | null => {
  const host = process.env.SMTP_HOST?.trim()

  if (!host) return null

  const port = Number(process.env.SMTP_PORT) || DEFAULT_PORT
  const user = process.env.SMTP_USER?.trim() || undefined
  const pass = process.env.SMTP_PASS || undefined
  const from =
    process.env.MAIL_FROM?.trim() || user || 'EduQuiz <no-reply@eduquiz.local>'

  return { host, port, user, pass, from }
}

// Gửi một email qua SMTP. Lỗi (chưa cấu hình, sai mật khẩu, quá thời gian...)
// được ném ra để nơi gọi tự quyết định xử lý.
export async function sendMail(message: MailMessage): Promise<void> {
  const config = getMailConfig()

  if (!config) {
    throw new Error('Chưa cấu hình SMTP_HOST trong backend/.env')
  }

  const transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    // Cổng 465 dùng TLS ngay từ đầu; cổng khác (587, 1025...) tự nâng lên TLS nếu máy chủ hỗ trợ
    secure: config.port === 465,
    auth:
      config.user && config.pass
        ? { user: config.user, pass: config.pass }
        : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  })

  await transporter.sendMail({ from: config.from, ...message })
}
