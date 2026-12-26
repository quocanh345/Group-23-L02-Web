import { AppError, UnauthenticatedError } from '../../lib/errors.js'
import { UserNotFoundError } from '../users/user.errors.js'
import { UserRepository } from '../users/user.repository.js'
import type {
  ListUsersQuery,
  UpdateUserRole,
  UpdateUserStatus,
} from './admin.schema.js'

export class AdminService {
  constructor(private readonly userRepository: UserRepository) {}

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

    return await this.userRepository.updateRole(targetUserId, data.role)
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
}

export const adminService = new AdminService(new UserRepository())
