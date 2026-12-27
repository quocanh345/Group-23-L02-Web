// Nội dung email của luồng quên mật khẩu: bản chữ thường và bản HTML.

type MailContent = {
  subject: string
  text: string
  html: string
}

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

const layout = (body: string) => `<!doctype html>
<html lang="vi">
  <body style="margin:0;padding:24px;background:#f6f7ff;font-family:Arial,Helvetica,sans-serif;color:#20243a;">
    <div style="max-width:520px;margin:0 auto;padding:28px;border-radius:14px;background:#ffffff;">
      <h1 style="margin:0 0 20px;font-size:22px;color:#7146e8;">EduQuiz</h1>
      ${body}
    </div>
  </body>
</html>`

const button = (href: string, label: string) =>
  `<p style="margin:24px 0;"><a href="${escapeHtml(href)}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#7146e8;color:#ffffff;text-decoration:none;font-weight:bold;">${escapeHtml(label)}</a></p>`

export function buildResetPasswordMail(input: {
  fullName: string
  link: string
  ttlMinutes: number
}): MailContent {
  const { fullName, link, ttlMinutes } = input

  return {
    subject: 'Đặt lại mật khẩu EduQuiz',
    text: [
      `Xin chào ${fullName},`,
      '',
      'Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản EduQuiz gắn với email này.',
      `Mở liên kết sau để đặt mật khẩu mới. Liên kết có hiệu lực trong ${ttlMinutes} phút và chỉ dùng được một lần:`,
      '',
      link,
      '',
      'Đặt mật khẩu mới xong, tài khoản sẽ được đăng xuất khỏi mọi thiết bị.',
      'Nếu bạn không yêu cầu, hãy bỏ qua email này. Mật khẩu hiện tại vẫn giữ nguyên.',
    ].join('\n'),
    html: layout(`
      <p>Xin chào <strong>${escapeHtml(fullName)}</strong>,</p>
      <p>Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản EduQuiz gắn với email này.</p>
      ${button(link, 'Đặt mật khẩu mới')}
      <p>Liên kết có hiệu lực trong ${ttlMinutes} phút và chỉ dùng được một lần. Nếu nút không bấm được, hãy chép liên kết này vào trình duyệt:</p>
      <p style="word-break:break-all;color:#525873;font-size:13px;">${escapeHtml(link)}</p>
      <p>Đặt mật khẩu mới xong, tài khoản sẽ được đăng xuất khỏi mọi thiết bị.</p>
      <p style="color:#656b85;font-size:13px;">Nếu bạn không yêu cầu, hãy bỏ qua email này. Mật khẩu hiện tại vẫn giữ nguyên.</p>
    `),
  }
}

// Tài khoản tạo bằng Google không có mật khẩu để đặt lại
export function buildGoogleAccountMail(input: {
  fullName: string
  loginUrl: string
}): MailContent {
  const { fullName, loginUrl } = input

  return {
    subject: 'Đăng nhập EduQuiz bằng Google',
    text: [
      `Xin chào ${fullName},`,
      '',
      'Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản EduQuiz gắn với email này.',
      'Tài khoản này đăng nhập bằng Google nên không có mật khẩu để đặt lại.',
      `Hãy mở trang đăng nhập và bấm "Đăng nhập bằng Google": ${loginUrl}`,
      '',
      'Nếu bạn không yêu cầu, hãy bỏ qua email này.',
    ].join('\n'),
    html: layout(`
      <p>Xin chào <strong>${escapeHtml(fullName)}</strong>,</p>
      <p>Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản EduQuiz gắn với email này.</p>
      <p>Tài khoản này <strong>đăng nhập bằng Google</strong> nên không có mật khẩu để đặt lại. Hãy mở trang đăng nhập và bấm "Đăng nhập bằng Google".</p>
      ${button(loginUrl, 'Mở trang đăng nhập')}
      <p style="color:#656b85;font-size:13px;">Nếu bạn không yêu cầu, hãy bỏ qua email này.</p>
    `),
  }
}
