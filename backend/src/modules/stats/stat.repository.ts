import prisma from '../../lib/prisma.js'
import { Prisma } from '../../generated/prisma/client.js'
import type { Difficulty } from '../../generated/prisma/client.js'
import type { OverviewStatQuery, WrongStatQuery } from './stat.schema.js'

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

// Số lượt và điểm trung bình (null khi chưa có lượt nào)
export type OverviewTotalsRow = {
  attemptCount: number
  averageScore: number | null
}

// Một chủ đề: topic null là nhóm các câu chưa gắn chủ đề
export type TopicStatRow = {
  topic: string | null
  answeredCount: number
  correctCount: number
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
  async findWrongQuestions(
    userId: number,
    query: WrongStatQuery & { questionIds?: number[] },
  ) {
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
          ${query.questionIds && query.questionIds.length > 0 ? Prisma.sql`AND aa.question_id IN (${Prisma.join(query.questionIds)})` : Prisma.empty}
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

  async getToday(userId: number, startOfDay: Date, endOfDay: Date) {
    const dayRange = {
      gte: startOfDay,
      lt: endOfDay,
    }

    const submittedToday = {
      userId,
      submittedAt: dayRange,
    }

    const [questionSetCount, answeredCount, attemptCount] =
      await prisma.$transaction(
        [
          prisma.questionSet.count({
            where: {
              subject: {
                ownerId: userId,
              },
              createdAt: dayRange,
            },
          }),

          prisma.attemptAnswer.count({
            where: {
              attempt: submittedToday,
            },
          }),

          prisma.attempt.count({
            where: submittedToday,
          }),
        ],
        {
          isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
        },
      )

    return {
      questionSetCount,
      answeredCount,
      attemptCount,
    }
  }

  // Chỉ tính các lượt ĐÃ NỘP của người dùng. Lọc theo môn qua đề của lượt
  // (một đề chỉ chứa câu cùng môn), lọc theo chế độ qua attempts.mode
  async getOverview(userId: number, query: OverviewStatQuery) {
    const { subjectId, mode } = query

    // Dùng chung cho cả hai truy vấn để chúng luôn đếm trên cùng tập lượt.
    // mode là enum trong DB, đổi sang text để so với tham số kiểu chuỗi
    const where = Prisma.sql`
      WHERE a.user_id = ${userId}
        AND a.submitted_at IS NOT NULL
        ${subjectId !== undefined ? Prisma.sql`AND qs.subject_id = ${subjectId}` : Prisma.empty}
        ${mode !== undefined ? Prisma.sql`AND a.mode::text = ${mode}` : Prisma.empty}
    `

    const [totalsRows, byTopic] = await prisma.$transaction([
      // Không GROUP BY nên luôn ra đúng 1 dòng: chưa có lượt nào thì COUNT = 0,
      // AVG = NULL. ROUND trên kiểu numeric cho đúng 2 chữ số, ::float8 để ra number
      prisma.$queryRaw<OverviewTotalsRow[]>`
        SELECT
          COUNT(*)::int AS "attemptCount",
          ROUND(AVG(a.score), 2)::float8 AS "averageScore"
        FROM attempts a
        JOIN question_sets qs ON qs.id = a.set_id
        ${where}
      `,
      // Mỗi chủ đề một dòng, theo chủ đề HIỆN TẠI của câu. GROUP BY gom các câu
      // chưa gắn chủ đề vào chung một nhóm topic = NULL. Câu bỏ trống đã được
      // lưu is_correct = false lúc nộp, nên được tính là đã làm và sai
      prisma.$queryRaw<TopicStatRow[]>`
        SELECT
          q.topic,
          COUNT(*)::int AS "answeredCount",
          (COUNT(*) FILTER (WHERE aa.is_correct))::int AS "correctCount"
        FROM attempt_answers aa
        JOIN attempts a ON a.id = aa.attempt_id
        JOIN question_sets qs ON qs.id = a.set_id
        JOIN questions q ON q.id = aa.question_id
        ${where}
        GROUP BY q.topic
        -- Yếu nhất lên đầu. Bằng nhau: chủ đề làm nhiều câu hơn trước, rồi theo tên, NULL cuối
        ORDER BY
          (COUNT(*) FILTER (WHERE aa.is_correct))::numeric / COUNT(*) ASC,
          COUNT(*) DESC,
          q.topic ASC NULLS LAST
      `,
    ])

    return {
      attemptCount: totalsRows[0]?.attemptCount ?? 0,
      averageScore: totalsRows[0]?.averageScore ?? null,
      byTopic,
    }
  }
}
