import { apiRequest } from './client'
import type { ApiRespone, StudyTask } from './types'

export interface ListStudyTasksParams {
  from?: string
  to?: string
}

export interface CreateStudyTaskInput {
  date: string
  title: string
  time: string
  completed?: boolean
}

export interface UpdateStudyTaskInput {
  date?: string
  title?: string
  time?: string
  completed?: boolean
}

export const studyTasksApi = {
  list(params: ListStudyTasksParams = {}) {
    const query = new URLSearchParams()
    if (params.from) query.set('from', params.from)
    if (params.to) query.set('to', params.to)
    const suffix = query.toString() ? `?${query.toString()}` : ''
    return apiRequest<ApiRespone<StudyTask[]>>(`/api/study-tasks${suffix}`)
  },

  create(data: CreateStudyTaskInput) {
    return apiRequest<ApiRespone<StudyTask>>('/api/study-tasks', {
      method: 'POST',
      body: data,
    })
  },

  update(id: number, data: UpdateStudyTaskInput) {
    return apiRequest<ApiRespone<StudyTask>>(`/api/study-tasks/${id}`, {
      method: 'PATCH',
      body: data,
    })
  },

  remove(id: number) {
    return apiRequest<void>(`/api/study-tasks/${id}`, {
      method: 'DELETE',
    })
  },
}
