import { AppError, UnauthenticatedError } from '../../lib/errors.js'
import { getVietnamDateWindow, VIETNAM_TIMEZONE } from '../ai/ai-quota.utils.js'
import { UserNotFoundError } from '../users/user.errors.js'
import { UserRepository } from '../users/user.repository.js'
import { AdminStatsRepository } from './admin-stats.repository.js'
import type {
  AdminOverviewStatsQuery,
  AiUsageStatsQuery,
  ListUsersQuery,
  UpdateUserRole,
  UpdateUserStatus,
} from './admin.schema.js'

export class AdminService {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly adminStatsRepository: AdminStatsRepository,
  ) {}

  async listUsers(query: ListUsersQuery) {
    return await this.userRepository.findAll(query)
  }

  async updateUserRole(
    adminId: number,
    targetUserId: number,
    data: UpdateUserRole,
  ) {
    if (adminId === targetUserId) {
      throw new AppError(
        'CANNOT_CHANGE_OWN_ROLE',
        'Không thể thay đổi vai trò của chính mình',
      )
    }

    const result = await this.userRepository.updateRole(
      adminId,
      targetUserId,
      data.role,
    )

    switch (result.kind) {
      case 'ok':
        return result.user
      case 'actor_locked':
        throw new UnauthenticatedError('Tài khoản đã bị khóa')
      case 'actor_not_admin':
        throw new AppError(
          'FORBIDDEN',
          'Bạn không có quyền thực hiện thao tác này',
        )
      case 'not_found':
        throw new UserNotFoundError()
      case 'last_admin':
        throw new AppError(
          'LAST_ACTIVE_ADMIN',
          'Không thể hạ vai trò quản trị viên cuối cùng đang hoạt động',
        )
    }
  }

  // Khóa tài khoản: thu hồi mọi phiên đang mở. Mở khóa: không khôi phục phiên
  // cũ. Không đụng tới vai trò, mật khẩu, môn học hay lịch sử làm bài.
  async updateUserStatus(
    adminId: number,
    targetUserId: number,
    data: UpdateUserStatus,
  ) {
    if (adminId === targetUserId) {
      throw new AppError(
        'CANNOT_CHANGE_OWN_STATUS',
        'Không thể khóa hoặc mở khóa tài khoản của chính mình',
      )
    }

    const result = await this.userRepository.updateStatus(
      adminId,
      targetUserId,
      data.status,
    )

    switch (result.kind) {
      case 'ok':
        return result.user
      case 'actor_locked':
        throw new UnauthenticatedError('Tài khoản đã bị khóa')
      case 'actor_not_admin':
        throw new AppError(
          'FORBIDDEN',
          'Bạn không có quyền thực hiện thao tác này',
        )
      case 'not_found':
        throw new UserNotFoundError()
      case 'last_admin':
        throw new AppError(
          'LAST_ACTIVE_ADMIN',
          'Không thể khóa quản trị viên cuối cùng đang hoạt động',
        )
    }
  }

  async getOverviewStats(query: AdminOverviewStatsQuery) {
    const { startAt, todayStartAt, endAt, from, to, dates } =
      getVietnamDateWindow(query.days)

    const { summary, dailyUserRows, dailyAttemptRows } =
      await this.adminStatsRepository.getOverviewStats(
        startAt,
        todayStartAt,
        endAt,
      )

    const newUsersByDate = new Map(
      dailyUserRows.map((row) => [row.date, row.newUserCount]),
    )
    const submittedAttemptsByDate = new Map(
      dailyAttemptRows.map((row) => [row.date, row.submittedAttemptCount]),
    )

    // Điền đủ chuỗi từng ngày theo giờ Việt Nam; ngày trống có số đếm bằng 0
    const daily = dates.map((date) => ({
      date,
      newUserCount: newUsersByDate.get(date) ?? 0,
      submittedAttemptCount: submittedAttemptsByDate.get(date) ?? 0,
    }))

    return {
      days: query.days,
      timezone: VIETNAM_TIMEZONE,
      from,
      to,
      totals: {
        userCount: summary.totalUsers,
        lockedUserCount: summary.lockedUsers,
        subjectCount: summary.totalSubjects,
        questionCount: summary.totalQuestions,
        questionSetCount: summary.totalQuestionSets,
        submittedAttemptCount: summary.totalSubmittedAttempts,
      },
      today: {
        newUserCount: summary.todayNewUsers,
        subjectCount: summary.todaySubjects,
        questionCount: summary.todayQuestions,
        questionSetCount: summary.todayQuestionSets,
        submittedAttemptCount: summary.todaySubmittedAttempts,
      },
      daily,
    }
  }

  async getAiUsageStats(query: AiUsageStatsQuery) {
    const { startAt, endAt, from, to, dates } = getVietnamDateWindow(query.days)

    const { uniqueUserCount, dailyRows } =
      await this.adminStatsRepository.getAiUsageStats(startAt, endAt)

    const rowByDate = new Map(dailyRows.map((row) => [row.date, row]))

    let usageCount = 0
    let generateCount = 0
    let solveCount = 0
    let reviewCount = 0

    // Điền đủ chuỗi từng ngày theo giờ Việt Nam; ngày trống có mọi số đếm bằng 0
    const daily = dates.map((date) => {
      const row = rowByDate.get(date)
      const dayUsage = row?.usageCount ?? 0
      const dayUniqueUsers = row?.uniqueUserCount ?? 0
      const dayGenerate = row?.generateCount ?? 0
      const daySolve = row?.solveCount ?? 0
      const dayReview = row?.reviewCount ?? 0

      usageCount += dayUsage
      generateCount += dayGenerate
      solveCount += daySolve
      reviewCount += dayReview

      return {
        date,
        usageCount: dayUsage,
        uniqueUserCount: dayUniqueUsers,
        byAction: {
          generate: dayGenerate,
          solve: daySolve,
          review: dayReview,
        },
      }
    })

    return {
      days: query.days,
      timezone: VIETNAM_TIMEZONE,
      from,
      to,
      usageCount,
      uniqueUserCount,
      byAction: {
        generate: generateCount,
        solve: solveCount,
        review: reviewCount,
      },
      daily,
    }
  }
}

export const adminService = new AdminService(
  new UserRepository(),
  new AdminStatsRepository(),
)
