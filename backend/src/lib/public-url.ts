// Ở production, cookie đăng nhập có cờ Secure nên trình duyệt chỉ gửi qua
// https (riêng localhost được coi là an toàn). Một địa chỉ http:// trỏ ra tên
// miền thật vì vậy không bao giờ đăng nhập được, và Google cũng chỉ nhận
// http:// với localhost. Gặp trường hợp này thì tự đổi sang https:// và nhắc
// sửa backend/.env, để bản chạy trên tên miền vẫn dùng được.

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

const warned = new Set<string>()

const isLoopback = (hostname: string): boolean =>
  LOOPBACK_HOSTS.has(hostname) || hostname.endsWith('.localhost')

export const toPublicUrl = (envName: string, value: string): string => {
  if (process.env.NODE_ENV !== 'production') {
    return value
  }

  let url: URL
  try {
    url = new URL(value)
  } catch {
    return value
  }

  if (url.protocol !== 'http:' || isLoopback(url.hostname)) {
    return value
  }

  const upgraded = value.replace(/^http:\/\//i, 'https://')

  if (!warned.has(envName)) {
    warned.add(envName)
    console.warn(
      `[Cấu hình] ${envName} đang là ${value}, nhưng ở production phải dùng https://. ` +
        `Backend tạm dùng ${upgraded}; hãy sửa ${envName} trong backend/.env cho đúng.`,
    )
  }

  return upgraded
}
