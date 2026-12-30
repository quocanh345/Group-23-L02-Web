export const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export const normalizeEmail = (value: string) => value.trim().toLowerCase()

// For demonstration purposes only: this OTP is never sent to an actual email.
// export function randomOTP(): string {
//   const values = new Uint32Array(1)
//   crypto.getRandomValues(values)
//   return (values[0] % 1000000).toString().padStart(6, '0')
// }

export function isValidEmail(email: string): boolean {
  return email.length <= 255 && emailRegex.test(email)
}

export function isValidFullName(name: string): boolean {
  const length = name.trim().length

  return length >= 1 && length <= 100
}

export function getUtf8ByteLength(value: string): number {
  return new TextEncoder().encode(value).length
}

export function isWithin72Bytes(password: string): boolean {
  return getUtf8ByteLength(password) <= 72
}

export function isValidPassword(password: string): boolean {
  return password.length >= 8 && isWithin72Bytes(password)
}
