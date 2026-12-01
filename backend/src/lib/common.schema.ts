import * as z from 'zod'

// Giá trị lớn nhất của kiểu integer trong PostgreSQL.
// Vượt quá thì Prisma báo lỗi và API trả 500 thay vì 400.
const MAX_INT = 2147483647

export const idSchema = z.coerce
  .number({ error: 'Phải là số' })
  .int('Phải là số nguyên')
  .positive('Phải là số dương')
  .max(MAX_INT, 'Giá trị quá lớn')

export const idParamSchema = z.object({ id: idSchema })

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
})
