import { apiRequest } from './client'
import type { ApiRespone, AttemptDetails, AttemptMode } from './types'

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
