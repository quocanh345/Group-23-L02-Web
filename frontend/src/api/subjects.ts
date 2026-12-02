import { apiRequest } from './client'
import type { ApiRespone, PaginatedRespone, Subject } from './types'

export type SubjectSort = 'name' | '-name' | 'createdAt' | '-createdAt'

export interface SubjectQuery {
  page?: number
  pageSize?: number
  q?: string
  sort?: SubjectSort
}

export interface SubjectInput {
  name: string
  description?: string | null
}

export const subjectsApi = {
  // GET /api/subjects
  getAll(params: SubjectQuery = {}) {
    const query = new URLSearchParams()

    query.set('page', String(params.page ?? 1))
    query.set('pageSize', String(params.pageSize ?? 20))
    query.set('sort', params.sort ?? '-createdAt')

    if (params.q?.trim()) {
      query.set('q', params.q.trim())
    }

    return apiRequest<PaginatedRespone<Subject>>(
      `/api/subjects?${query.toString()}`,
    )
  },

  // GET /api/subjects/:id
  getById(id: number) {
    return apiRequest<ApiRespone<Subject>>(`/api/subjects/${id}`)
  },

  // POST /api/subjects
  create(data: SubjectInput) {
    return apiRequest<ApiRespone<Subject>>('/api/subjects', {
      method: 'POST',
      body: data,
    })
  },

  // PATCH /api/subjects/:id
  update(id: number, data: Partial<SubjectInput>) {
    return apiRequest<ApiRespone<Subject>>(`/api/subjects/${id}`, {
      method: 'PATCH',
      body: data,
    })
  },

  // DELETE /api/subjects/:id
  remove(id: number) {
    return apiRequest<void>(`/api/subjects/${id}`, {
      method: 'DELETE',
    })
  },
}
