import * as z from 'zod'

// bcrypt chỉ dùng 72 byte đầu của mật khẩu, phần sau bị bỏ qua.
// Đếm byte chứ không đếm ký tự: một chữ có dấu chiếm 2-3 byte.
const isWithin72Bytes = (val: string) => Buffer.byteLength(val, 'utf8') <= 72

export const registerSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email('Email không hợp lệ').max(255, 'Email không hợp lệ')),
  password: z
    .string()
    .min(8, 'Mật khẩu phải từ 8 đến 72 ký tự')
    .refine(isWithin72Bytes, 'Mật khẩu phải từ 8 đến 72 ký tự'),
  fullName: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập họ và tên')
    .max(100, 'Họ và tên không được dài quá 100 ký tự'),
})

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email('Email không hợp lệ').max(255, 'Email không hợp lệ')),
  password: z
    .string()
    .min(1, 'Vui lòng nhập mật khẩu')
    .refine(isWithin72Bytes, 'Mật khẩu không được dài quá 72 ký tự'),
})

export const updateMeSchema = registerSchema.pick({
  fullName: true,
})

export const changePasswordSchema = z.object({
  currentPassword: loginSchema.shape.password,
  newPassword: registerSchema.shape.password,
})

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>
