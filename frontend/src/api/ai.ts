import { apiRequest } from './client'
import type {
  AiQuota,
  ApiRespone,
  Difficulty,
  QuestionInput,
  QuestionSet,
} from './types'

export interface CreateReviewSetInput {
  subjectId: number
  title?: string
  wrongQuestionCount: number
  newQuestionCount: number
}

export interface GenerateQuestionsInput {
  text: string
  count: number
  difficulty?: Difficulty
  topic?: string
}

export interface AiGeneratedQuestion extends QuestionInput {
  sourceExcerpt?: string | null
}

export interface GenerateQuestionsResult {
  questions: AiGeneratedQuestion[]
  quota: AiQuota
}

export type AiSolutionStatus = 'solved' | 'insufficient_context'
export type AiSolutionDetailLevel = 'concise' | 'detailed'

export interface SolveQuestionResult {
  questionId: number
  status: AiSolutionStatus
  suggestedOptionId: number | null
  explanation: string
  matchesSavedAnswer: boolean | null
  detailLevel: AiSolutionDetailLevel
  model: string | null
  cached: boolean
  updatedAt: string | null
  quota: AiQuota
}

export const aiApi = {
  getQuota() {
    return apiRequest<ApiRespone<AiQuota>>('/api/ai/quota')
  },

  solveQuestion(questionId: number) {
    return apiRequest<ApiRespone<SolveQuestionResult>>('/api/ai/solve', {
      method: 'POST',
      body: { questionId },
    })
  },

  createReviewSet(data: CreateReviewSetInput) {
    return apiRequest<ApiRespone<QuestionSet>>('/api/ai/review-sets', {
      method: 'POST',
      body: data,
    })
  },

  generateQuestions(data: GenerateQuestionsInput) {
    return apiRequest<ApiRespone<GenerateQuestionsResult>>(
      '/api/ai/generate-questions',
      {
        method: 'POST',
        body: data,
      },
    )
  },
}
