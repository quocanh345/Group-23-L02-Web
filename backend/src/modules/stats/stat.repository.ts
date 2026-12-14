import prisma from '../../lib/prisma.js'
import { Prisma } from '../../generated/prisma/client.js'
import type { Difficulty } from '../../generated/prisma/client.js'
import type { WrongStatQuery } from './stat.schema.js'

// Một dòng kết quả: thông tin câu hỏi và số liệu làm bài của câu đó
export type WrongQuestionRow = {
  id: number
  content: string
  topic: string | null
  difficulty: Difficulty
  answeredCount: number
  wrongCount: number
  lastWrongAt: Date
}

// Tên cột và chiều sắp xếp không truyền được qua ${...} (chỉ giá trị mới
// truyền được), nên viết sẵn từng kiểu. Chỉ dùng các khóa đã qua schema,
// không bao giờ ghép thẳng chuỗi người dùng gửi lên vào câu SQL
const ORDER_BY: Record<WrongStatQuery['sort'], Prisma.Sql> = {
  wrongCount: Prisma.sql`s.wrong_count ASC`,
  '-wrongCount': Prisma.sql`s.wrong_count DESC`,
  lastWrongAt: Prisma.sql`s.last_wrong_at ASC`,
  '-lastWrongAt': Prisma.sql`s.last_wrong_at DESC`,
  // Sắp theo tỉ lệ chính xác; làm tròn 2 chữ số chỉ để hiển thị (ở service)
  wrongRate: Prisma.sql`s.wrong_count::numeric / s.answered_count ASC`,
  '-wrongRate': Prisma.sql`s.wrong_count::numeric / s.answered_count DESC`,
}

export class StatRepository {
  // Prisma không gom nhóm kèm đếm có điều kiện và lấy MAX của bảng khác được,
  // nên dùng SQL thuần. Mọi giá trị đi qua ${...} được gửi thành tham số
  // riêng ($1, $2...), không ghép vào chuỗi SQL, nên không bị SQL injection
  async findWrongQuestions(userId: number, query: WrongStatQuery) {
    const { subjectId, topic, minWrong, sort, page, pageSize } = query

    // Bước 1 (bảng tạm s): mỗi câu một dòng, tính trên các lượt ĐÃ NỘP của
    // người dùng. Câu bỏ trống đã được lưu is_correct = false lúc nộp bài,
    // nên tự tính là sai. HAVING lọc sau khi gom nhóm: bỏ câu sai ít hơn minWrong
    const stats = Prisma.sql`
      WITH s AS (
        SELECT
          aa.question_id,
          COUNT(*)::int AS answered_count,
          (COUNT(*) FILTER (WHERE NOT aa.is_correct))::int AS wrong_count,
          MAX(a.submitted_at) FILTER (WHERE NOT aa.is_correct) AS last_wrong_at
        FROM attempt_answers aa
        JOIN attempts a ON a.id = aa.attempt_id
        WHERE a.user_id = ${userId}
          AND a.submitted_at IS NOT NULL
        GROUP BY aa.question_id
        HAVING COUNT(*) FILTER (WHERE NOT aa.is_correct) >= ${minWrong}
      )
    `

    // Bước 2: nối với bảng câu hỏi để lấy nội dung hiện tại và lọc theo môn,
    // chủ đề. Không truyền bộ lọc nào thì phần đó rỗng (Prisma.empty)
    const where = Prisma.sql`
      WHERE TRUE
      ${subjectId !== undefined ? Prisma.sql`AND q.subject_id = ${subjectId}` : Prisma.empty}
      ${topic !== undefined ? Prisma.sql`AND q.topic = ${topic}` : Prisma.empty}
    `

    // Đếm tổng riêng: trang vượt quá số trang vẫn trả total đúng
    const [rows, totalRows] = await prisma.$transaction([
      prisma.$queryRaw<WrongQuestionRow[]>`
        ${stats}
        SELECT
          q.id,
          q.content,
          q.topic,
          q.difficulty,
          s.answered_count AS "answeredCount",
          s.wrong_count AS "wrongCount",
          s.last_wrong_at AS "lastWrongAt"
        FROM s
        JOIN questions q ON q.id = s.question_id
        ${where}
        -- Bằng nhau theo trường đang sắp: câu sai gần đây hơn trước, rồi id nhỏ hơn trước
        ORDER BY ${ORDER_BY[sort]}, s.last_wrong_at DESC, q.id ASC
        LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}
      `,
      prisma.$queryRaw<{ total: number }[]>`
        ${stats}
        SELECT COUNT(*)::int AS total
        FROM s
        JOIN questions q ON q.id = s.question_id
        ${where}
      `,
    ])

    return { rows, total: totalRows[0]?.total ?? 0 }
  }
}
