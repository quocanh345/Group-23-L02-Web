import * as z from 'zod'

const DATE_PATTERN = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/

const dateSchema = z
  .string()
  .trim()
  .regex(DATE_PATTERN, 'Ngày phải theo định dạng YYYY-MM-DD')

const timeSchema = z
  .string()
  .trim()
  .regex(TIME_PATTERN, 'Giờ phải theo định dạng HH:mm')

export const listStudyTasksQuerySchema = z
  .object({
    from: dateSchema.optional(),
    to: dateSchema.optional(),
  })
  .refine((data) => !data.from || !data.to || data.from <= data.to, {
    path: ['to'],
    message: 'Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu',
  })

export type ListStudyTasksQuery = z.infer<typeof listStudyTasksQuerySchema>

export const createStudyTaskSchema = z.object({
  date: dateSchema,
  title: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập nội dung công việc')
    .max(300, 'Nội dung công việc tối đa 300 ký tự'),
  time: timeSchema,
  completed: z.boolean().optional().default(false),
})

export type CreateStudyTaskInput = z.infer<typeof createStudyTaskSchema>

export const updateStudyTaskSchema = z
  .object({
    date: dateSchema.optional(),
    title: z
      .string()
      .trim()
      .min(1, 'Vui lòng nhập nội dung công việc')
      .max(300, 'Nội dung công việc tối đa 300 ký tự')
      .optional(),
    time: timeSchema.optional(),
    completed: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.date !== undefined ||
      data.title !== undefined ||
      data.time !== undefined ||
      data.completed !== undefined,
    {
      message: 'Cần truyền ít nhất một trường để cập nhật',
    },
  )

export type UpdateStudyTaskInput = z.infer<typeof updateStudyTaskSchema>
