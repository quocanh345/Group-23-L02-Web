import { apiRequest } from './client'
import type { ApiRespone, AttemptDetails, AttemptMode } from './types'

export interface StartAttemptInput {
  setId: number
  mode: AttemptMode
  timeLimitSec: number | null
}

export const attemptsApi = {
  // POST /api/attempts
  start(data: StartAttemptInput) {
    return apiRequest<ApiRespone<AttemptDetails>>('/api/attempts', {
      method: 'POST',
      body: data,
    })
  },
}
