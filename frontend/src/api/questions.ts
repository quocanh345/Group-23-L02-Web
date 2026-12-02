import { apiRequest } from './client'
import type {
  ApiRespone,
  Difficulty,
  PaginatedRespone,
  Question,
  QuestionSource,
} from './types'

export type QuestionSort =
  'createdAt' | '-createdAt' | 'updatedAt' | '-updatedAt'

export interface QuestionQuery {
  page?: number
  pageSize?: number
  q?: string
  topic?: string
  difficulty?: Difficulty
  source?: QuestionSource
  sort?: QuestionSort
}

export const questionsApi = {
  getAll(subjectId: number, params: QuestionQuery = {}) {
    const query = new URLSearchParams()

    query.set('page', String(params.page ?? 1))
    query.set('pageSize', String(params.pageSize ?? 20))
    query.set('sort', params.sort ?? '-createdAt')

    if (params.q?.trim()) {
      query.set('q', params.q.trim())
    }

    if (params.topic?.trim()) {
      query.set('topic', params.topic.trim())
    }

    if (params.difficulty) {
      query.set('difficulty', params.difficulty)
    }

    if (params.source) {
      query.set('source', params.source)
    }

    return apiRequest<PaginatedRespone<Question>>(
      `/api/subjects/${subjectId}/questions?${query.toString()}`,
    )
  },

  getById(id: number) {
    return apiRequest<ApiRespone<Question>>(`/api/questions/${id}`)
  },

  remove(id: number) {
    return apiRequest<void>(`/api/questions/${id}`, {
      method: 'DELETE',
    })
  },
}
