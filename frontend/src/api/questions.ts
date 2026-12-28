import { apiRequest, apiBlobRequest } from './client'
import type {
  ApiRespone,
  Difficulty,
  PaginatedRespone,
  Question,
  QuestionInput,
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

export type UpdateQuestionInput = Partial<QuestionInput>

export interface ParseQuestionWarning {
  index: number
  number: number
  message: string
}

export interface ParseSourceRange {
  startLine: number
  endLine: number
}

export interface ParseQuestionsResult {
  questions: QuestionInput[]
  warnings: ParseQuestionWarning[]
  skippedLines: {
    line: number
    text: string
  }[]
  sourceRanges?: ParseSourceRange[]
}

export interface BulkQuestionInput extends QuestionInput {
  source?: QuestionSource
  sourceExcerpt?: string
}

export interface BulkCreateQuestionsResult {
  createdCount: number
  questions: Question[]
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

  create(subjectId: number, data: QuestionInput) {
    return apiRequest<ApiRespone<Question>>(
      `/api/subjects/${subjectId}/questions`,
      {
        method: 'POST',
        body: data,
      },
    )
  },

  update(id: number, data: UpdateQuestionInput) {
    return apiRequest<ApiRespone<Question>>(`/api/questions/${id}`, {
      method: 'PATCH',
      body: data,
    })
  },

  remove(id: number) {
    return apiRequest<void>(`/api/questions/${id}`, {
      method: 'DELETE',
    })
  },

  // POST /api/questions/parse
  parse(text: string) {
    return apiRequest<ApiRespone<ParseQuestionsResult>>(
      '/api/questions/parse',
      {
        method: 'POST',
        body: { text },
      },
    )
  },

  // GET /api/questions/images/:id
  getImageBlob(id: number, signal?: AbortSignal) {
    return apiBlobRequest(`/api/questions/images/${id}`, signal)
  },

  // POST /api/subjects/:subjectId/questions/bulk
  bulkCreate(subjectId: number, questions: BulkQuestionInput[]) {
    return apiRequest<ApiRespone<BulkCreateQuestionsResult>>(
      `/api/subjects/${subjectId}/questions/bulk`,
      {
        method: 'POST',
        body: { questions },
      },
    )
  },
}
