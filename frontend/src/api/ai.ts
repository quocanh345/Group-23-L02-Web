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

export interface SolveQuestionResult {
  questionId: number
  suggestedOptionId: number
  explanation: string
  matchesSavedAnswer: boolean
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
