import { AppError } from '../../lib/errors.js'
import { UserRepository } from '../users/user.repository.js'
import type { ListUsersQuery, UpdateUserRole } from './admin.schema.js'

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
}

export const adminService = new AdminService(new UserRepository())
