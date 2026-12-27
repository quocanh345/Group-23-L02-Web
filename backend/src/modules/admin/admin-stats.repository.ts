import { Prisma } from '../../generated/prisma/client.js'
import prisma from '../../lib/prisma.js'

export type DailyAiUsageRow = {
  date: string
  usageCount: number
  uniqueUserCount: number
  generateCount: number
  solveCount: number
  reviewCount: number
}

type UniqueAiUsersRow = {
  uniqueUserCount: number
}

export type OverviewSummaryRow = {
  totalUsers: number
  lockedUsers: number
  todayNewUsers: number
  totalSubjects: number
  todaySubjects: number
  totalQuestions: number
  todayQuestions: number
  totalQuestionSets: number
  todayQuestionSets: number
  totalSubmittedAttempts: number
  todaySubmittedAttempts: number
}

export type DailyNewUsersRow = {
  date: string
  newUserCount: number
}

export type DailySubmittedAttemptsRow = {
  date: string
  submittedAttemptCount: number
}

export class AdminStatsRepository {
  // Chỉ đọc từ bảng ai_usage (các lượt đã ghi nhận theo quota), không ghi thêm dữ liệu.
  // Dùng chung một giao dịch RepeatableRead để số người dùng riêng biệt toàn kỳ
  // luôn khớp cùng một snapshot dữ liệu với chuỗi số liệu theo ngày.
  async getAiUsageStats(startAt: Date, endAt: Date) {
    const [summaryRows, dailyRows] = await prisma.$transaction(
      [
        prisma.$queryRaw<UniqueAiUsersRow[]>`
          SELECT
            COUNT(DISTINCT au.user_id)::int AS "uniqueUserCount"
          FROM ai_usage au
          WHERE au.created_at >= ${startAt}
            AND au.created_at < ${endAt}
        `,
        prisma.$queryRaw<DailyAiUsageRow[]>`
          SELECT
            TO_CHAR(au.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD') AS "date",
            COUNT(*)::int AS "usageCount",
            COUNT(DISTINCT au.user_id)::int AS "uniqueUserCount",
            (COUNT(*) FILTER (WHERE au.action = 'generate'))::int AS "generateCount",
            (COUNT(*) FILTER (WHERE au.action = 'solve'))::int AS "solveCount",
            (COUNT(*) FILTER (WHERE au.action = 'review'))::int AS "reviewCount"
          FROM ai_usage au
          WHERE au.created_at >= ${startAt}
            AND au.created_at < ${endAt}
          GROUP BY 1
          ORDER BY 1 ASC
        `,
      ],
      {
        isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
      },
    )

    return {
      uniqueUserCount: summaryRows[0]?.uniqueUserCount ?? 0,
      dailyRows,
    }
  }

  // Tổng hợp số liệu toàn hệ thống (tích lũy, hôm nay và chuỗi theo ngày giờ VN).
  // Dùng chung một giao dịch RepeatableRead để totals, today và daily luôn
  // đọc trên cùng một snapshot dữ liệu nhất quán.
  async getOverviewStats(startAt: Date, todayStartAt: Date, endAt: Date) {
    const [summaryRows, dailyUserRows, dailyAttemptRows] =
      await prisma.$transaction(
        [
          prisma.$queryRaw<OverviewSummaryRow[]>`
            WITH
              u AS (
                SELECT
                  COUNT(*)::int AS total_users,
                  (COUNT(*) FILTER (WHERE status = 'locked'))::int AS locked_users,
                  (COUNT(*) FILTER (
                    WHERE created_at >= ${todayStartAt}
                      AND created_at < ${endAt}
                  ))::int AS today_new_users
                FROM users
              ),
              s AS (
                SELECT
                  COUNT(*)::int AS total_subjects,
                  (COUNT(*) FILTER (
                    WHERE created_at >= ${todayStartAt}
                      AND created_at < ${endAt}
                  ))::int AS today_subjects
                FROM subjects
              ),
              q AS (
                SELECT
                  COUNT(*)::int AS total_questions,
                  (COUNT(*) FILTER (
                    WHERE created_at >= ${todayStartAt}
                      AND created_at < ${endAt}
                  ))::int AS today_questions
                FROM questions
              ),
              qs AS (
                SELECT
                  COUNT(*)::int AS total_question_sets,
                  (COUNT(*) FILTER (
                    WHERE created_at >= ${todayStartAt}
                      AND created_at < ${endAt}
                  ))::int AS today_question_sets
                FROM question_sets
              ),
              a AS (
                SELECT
                  COUNT(*)::int AS total_submitted_attempts,
                  (COUNT(*) FILTER (
                    WHERE submitted_at >= ${todayStartAt}
                      AND submitted_at < ${endAt}
                  ))::int AS today_submitted_attempts
                FROM attempts
                WHERE submitted_at IS NOT NULL
              )
            SELECT
              u.total_users AS "totalUsers",
              u.locked_users AS "lockedUsers",
              u.today_new_users AS "todayNewUsers",
              s.total_subjects AS "totalSubjects",
              s.today_subjects AS "todaySubjects",
              q.total_questions AS "totalQuestions",
              q.today_questions AS "todayQuestions",
              qs.total_question_sets AS "totalQuestionSets",
              qs.today_question_sets AS "todayQuestionSets",
              a.total_submitted_attempts AS "totalSubmittedAttempts",
              a.today_submitted_attempts AS "todaySubmittedAttempts"
            FROM u, s, q, qs, a
          `,
          prisma.$queryRaw<DailyNewUsersRow[]>`
            SELECT
              TO_CHAR(u.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD') AS "date",
              COUNT(*)::int AS "newUserCount"
            FROM users u
            WHERE u.created_at >= ${startAt}
              AND u.created_at < ${endAt}
            GROUP BY 1
            ORDER BY 1 ASC
          `,
          prisma.$queryRaw<DailySubmittedAttemptsRow[]>`
            SELECT
              TO_CHAR(a.submitted_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD') AS "date",
              COUNT(*)::int AS "submittedAttemptCount"
            FROM attempts a
            WHERE a.submitted_at IS NOT NULL
              AND a.submitted_at >= ${startAt}
              AND a.submitted_at < ${endAt}
            GROUP BY 1
            ORDER BY 1 ASC
          `,
        ],
        {
          isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
        },
      )

    return {
      summary: summaryRows[0] ?? {
        totalUsers: 0,
        lockedUsers: 0,
        todayNewUsers: 0,
        totalSubjects: 0,
        todaySubjects: 0,
        totalQuestions: 0,
        todayQuestions: 0,
        totalQuestionSets: 0,
        todayQuestionSets: 0,
        totalSubmittedAttempts: 0,
        todaySubmittedAttempts: 0,
      },
      dailyUserRows,
      dailyAttemptRows,
    }
  }
}
