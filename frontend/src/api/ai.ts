import { apiRequest } from './client'
import type { AiQuota, ApiRespone, QuestionSet } from './types'

export interface CreateReviewSetInput {
  subjectId: number
  title?: string
  wrongQuestionCount: number
  newQuestionCount: number
}

export const aiApi = {
  getQuota() {
    return apiRequest<ApiRespone<AiQuota>>('/api/ai/quota')
  },

  createReviewSet(data: CreateReviewSetInput) {
    return apiRequest<ApiRespone<QuestionSet>>('/api/ai/review-sets', {
      method: 'POST',
      body: data,
    })
  },
}
