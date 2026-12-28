import { apiRequest } from './client'
import type {
  AiQuota,
  AiSolutionDetailLevel,
  AiSolutionStatus,
  ApiRespone,
  Difficulty,
  QuestionInput,
  QuestionSet,
} from './types'

export interface CreateReviewSetInput {
  subjectId: number
  title?: string
  topic?: string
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

export interface SavedAiSolution {
  questionId: number
  status: AiSolutionStatus
  suggestedOptionId: number | null
  explanation: string
  matchesSavedAnswer: boolean | null
  detailLevel: AiSolutionDetailLevel
  model: string
  cached: boolean
  updatedAt: string
}

export interface SolveQuestionResult extends SavedAiSolution {
  quota: AiQuota
}

export interface GetSavedSolutionsParams {
  setId?: number
  questionIds?: number[]
  detailLevel?: AiSolutionDetailLevel
}

export const aiApi = {
  getQuota() {
    return apiRequest<ApiRespone<AiQuota>>('/api/ai/quota')
  },

  solveQuestion(
    questionId: number,
    detailLevel: AiSolutionDetailLevel = 'concise',
  ) {
    return apiRequest<ApiRespone<SolveQuestionResult>>('/api/ai/solve', {
      method: 'POST',
      body: { questionId, detailLevel },
    })
  },

  getSavedSolutions(params: GetSavedSolutionsParams) {
    const query = new URLSearchParams()

    if (params.setId !== undefined) {
      query.set('setId', String(params.setId))
    }

    if (params.questionIds && params.questionIds.length > 0) {
      query.set('questionIds', params.questionIds.join(','))
    }

    if (params.detailLevel) {
      query.set('detailLevel', params.detailLevel)
    }

    return apiRequest<ApiRespone<{ results: SavedAiSolution[] }>>(
      `/api/ai/solutions?${query.toString()}`,
    )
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
