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
}
