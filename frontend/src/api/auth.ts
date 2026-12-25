import { apiRequest } from './client'
import type { ApiRespone, User } from './types'

export interface LoginInput {
  email: string
  password: string
}

export interface RegisterInput extends LoginInput {
  fullName: string
}

export interface UpdateProfileInput {
  fullName: string
}

export interface ChangePasswordInput {
  currentPassword: string
  newPassword: string
}

export const authApi = {
  register(data: RegisterInput) {
    return apiRequest<ApiRespone<User>>('/api/auth/register', {
      method: 'POST',
      body: data,
    })
  },

  login(data: LoginInput) {
    return apiRequest<ApiRespone<User>>('/api/auth/login', {
      method: 'POST',
      body: data,
    })
  },

  getMe() {
    return apiRequest<ApiRespone<User>>('/api/auth/me')
  },

  updateMe(data: UpdateProfileInput) {
    return apiRequest<ApiRespone<User>>('/api/auth/me', {
      method: 'PATCH',
      body: data,
    })
  },

  changePassword(data: ChangePasswordInput) {
    return apiRequest<void>('/api/auth/change-password', {
      method: 'POST',
      body: data,
    })
  },

  logout() {
    return apiRequest<void>('/api/auth/logout', {
      method: 'POST',
    })
  },
}
