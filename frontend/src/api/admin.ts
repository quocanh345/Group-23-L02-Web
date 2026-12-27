import { apiRequest } from './client'
import type {
  AdminAiUsageDays,
  AdminAiUsageStats,
  AdminOverviewStats,
  AdminStatsDays,
  ApiRespone,
  PaginatedRespone,
  Role,
  User,
  UserStatus,
} from './types'

export interface ListAdminUsersParams {
  q?: string
  role?: Role
  status?: UserStatus
  page?: number
  pageSize?: number
  sort?: 'createdAt' | '-createdAt'
}

export interface UpdateUserRoleInput {
  role: Role
}

export interface UpdateUserStatusInput {
  status: UserStatus
}

export const adminApi = {
  // GET /api/admin/users
  listUsers(params: ListAdminUsersParams = {}) {
    const query = new URLSearchParams()

    if (params.q?.trim()) {
      query.set('q', params.q.trim())
    }

    if (params.role) {
      query.set('role', params.role)
    }

    if (params.status) {
      query.set('status', params.status)
    }

    query.set('page', String(params.page ?? 1))
    query.set('pageSize', String(params.pageSize ?? 10))
    query.set('sort', params.sort ?? '-createdAt')

    return apiRequest<PaginatedRespone<User>>(
      `/api/admin/users?${query.toString()}`,
    )
  },

  // PATCH /api/admin/users/:id
  updateUserRole(id: number, data: UpdateUserRoleInput) {
    return apiRequest<ApiRespone<User>>(`/api/admin/users/${id}`, {
      method: 'PATCH',
      body: data,
    })
  },

  // PATCH /api/admin/users/:id/status
  updateUserStatus(id: number, data: UpdateUserStatusInput) {
    return apiRequest<ApiRespone<User>>(`/api/admin/users/${id}/status`, {
      method: 'PATCH',
      body: data,
    })
  },

  // GET /api/admin/stats/overview
  getOverviewStats(params: { days?: AdminStatsDays } = {}) {
    const query = new URLSearchParams()

    if (params.days !== undefined) {
      query.set('days', String(params.days))
    }

    const suffix = query.toString() ? `?${query.toString()}` : ''

    return apiRequest<ApiRespone<AdminOverviewStats>>(
      `/api/admin/stats/overview${suffix}`,
    )
  },

  // GET /api/admin/stats/ai-usage
  getAiUsageStats(params: { days?: AdminAiUsageDays } = {}) {
    const query = new URLSearchParams()

    if (params.days !== undefined) {
      query.set('days', String(params.days))
    }

    const suffix = query.toString() ? `?${query.toString()}` : ''

    return apiRequest<ApiRespone<AdminAiUsageStats>>(
      `/api/admin/stats/ai-usage${suffix}`,
    )
  },
}
