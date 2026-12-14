import { apiRequest } from './client'
import type {
  ApiRespone,
  AttemptDetails,
  AttemptMode,
  AttemptStatus,
  AttemptSummary,
  PaginatedRespone,
} from './types'

export type AttemptSort = 'startedAt' | '-startedAt' | 'score' | '-score'

export interface ListAttemptsParams {
  page?: number
  pageSize?: number
  subjectId?: number
  mode?: AttemptMode
  status?: AttemptStatus
  sort?: AttemptSort
}

export interface StartAttemptInput {
  setId: number
  mode: AttemptMode
  timeLimitSec: number | null
}

export interface SaveAnswerInput {
  questionId: number
  selectedOptionId: number | null
}

export interface SaveAnswerResult {
  questionId: number
  selectedOptionId: number | null
  isCorrect?: boolean
  correctOptionId?: number
  explanation?: string | null
}

export const attemptsApi = {
  // GET /api/attempts
  list(params: ListAttemptsParams = {}) {
    const query = new URLSearchParams()

    query.set('page', String(params.page ?? 1))
    query.set('pageSize', String(params.pageSize ?? 20))
    query.set('sort', params.sort ?? '-startedAt')

    if (params.subjectId !== undefined) {
      query.set('subjectId', String(params.subjectId))
    }

    if (params.mode) {
      query.set('mode', params.mode)
    }

    if (params.status) {
      query.set('status', params.status)
    }

    return apiRequest<PaginatedRespone<AttemptSummary>>(
      `/api/attempts?${query.toString()}`,
    )
  },

  // POST /api/attempts
  start(data: StartAttemptInput) {
    return apiRequest<ApiRespone<AttemptDetails>>('/api/attempts', {
      method: 'POST',
      body: data,
    })
  },

  // GET /api/attempts/:id
  getById(id: number) {
    return apiRequest<ApiRespone<AttemptDetails>>(`/api/attempts/${id}`)
  },

  // POST /api/attempts/:id/answers
  saveAnswer(id: number, data: SaveAnswerInput) {
    return apiRequest<ApiRespone<SaveAnswerResult>>(
      `/api/attempts/${id}/answers`,
      {
        method: 'POST',
        body: data,
      },
    )
  },

  // POST /api/attempts/:id/submit
  submit(id: number) {
    return apiRequest<ApiRespone<AttemptDetails>>(
      `/api/attempts/${id}/submit`,
      {
        method: 'POST',
      },
    )
  },
}
