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
  wrongQuestionIds?: number[]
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

export interface SolveBatchItem {
  questionId: number
  status: 'solved' | 'insufficient_context'
  suggestedOptionId: number | null
  explanation: string
  matchesSavedAnswer: boolean | null
}

export interface SolveBatchResult {
  results: SolveBatchItem[]
  quota: AiQuota
}

export interface SolveDraftInput {
  draftId: string
  content: string
  options: { content: string }[]
  hasImage?: boolean
  images?: string[]
}

export interface SolveDraftItem {
  draftId: string
  status: 'solved' | 'insufficient_context'
  suggestedOptionIndex: number | null
  suggestedLabel: string | null
  explanation: string
}

export interface SolveDraftsResult {
  results: SolveDraftItem[]
  quota: AiQuota
}

export interface SavedAiSolution {
  questionId: number
  status: 'solved' | 'insufficient_context'
  suggestedOptionId: number | null
  explanation: string
  matchesSavedAnswer: boolean | null
  detailLevel: AiSolutionDetailLevel
  model: string
  cached: boolean
  updatedAt: string
}

export interface SavedAiSolutionsResult {
  results: SavedAiSolution[]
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

  solveBatch(
    questionIds: number[],
    detailLevel: 'concise' | 'detailed' = 'concise',
  ) {
    return apiRequest<ApiRespone<SolveBatchResult>>('/api/ai/solve-batch', {
      method: 'POST',
      body: { questionIds, detailLevel },
    })
  },

  solveDrafts(drafts: SolveDraftInput[]) {
    return apiRequest<ApiRespone<SolveDraftsResult>>('/api/ai/solve-drafts', {
      method: 'POST',
      body: { drafts },
    })
  },

  getSavedSolutions(
    setId: number,
    detailLevel: AiSolutionDetailLevel = 'concise',
  ) {
    const query = new URLSearchParams({
      setId: String(setId),
      detailLevel,
    })

    return apiRequest<ApiRespone<SavedAiSolutionsResult>>(
      `/api/ai/solutions?${query.toString()}`,
    )
  },
}
