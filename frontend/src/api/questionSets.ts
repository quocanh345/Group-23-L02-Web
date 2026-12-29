import { apiRequest } from './client'
import type {
  ApiRespone,
  PaginatedRespone,
  QuestionSet,
  QuestionSetSummary,
  QuestionSetShareInfo,
  QuestionSetType,
  QuestionInput,
  SharedQuestionSetPreview,
} from './types'

export type QuestionSetSort = 'title' | '-title' | 'createdAt' | '-createdAt'

export interface QuestionSetQuery {
  page?: number
  pageSize?: number
  type?: QuestionSetType
  sort?: QuestionSetSort
}

export interface QuestionSetInput {
  title: string
  questionIds: number[]
}

export type UpdateQuestionSetInput = Partial<QuestionSetInput>

export interface ImportQuestionInput extends QuestionInput {
  images?: string[]
}

export interface ImportQuestionSetInput {
  title: string
  questions: ImportQuestionInput[]
}

export interface CloneSharedSetInput {
  subjectId?: number
  newSubjectName?: string
  title?: string
}

export const questionSetsApi = {
  // GET /api/subjects/:subjectId/question-sets
  getAll(subjectId: number, params: QuestionSetQuery = {}) {
    const query = new URLSearchParams()

    query.set('page', String(params.page ?? 1))
    query.set('pageSize', String(params.pageSize ?? 20))
    query.set('sort', params.sort ?? '-createdAt')

    if (params.type) {
      query.set('type', params.type)
    }

    return apiRequest<PaginatedRespone<QuestionSetSummary>>(
      `/api/subjects/${subjectId}/question-sets?${query.toString()}`,
    )
  },

  // GET /api/question-sets/:id
  getById(id: number) {
    return apiRequest<ApiRespone<QuestionSet>>(`/api/question-sets/${id}`)
  },

  // POST /api/subjects/:subjectId/question-sets
  create(subjectId: number, data: QuestionSetInput) {
    return apiRequest<ApiRespone<QuestionSet>>(
      `/api/subjects/${subjectId}/question-sets`,
      {
        method: 'POST',
        body: data,
      },
    )
  },

  importQuestions(subjectId: number, data: ImportQuestionSetInput) {
    return apiRequest<ApiRespone<QuestionSet>>(
      `/api/subjects/${subjectId}/question-sets/import`,
      {
        method: 'POST',
        body: data,
      },
    )
  },

  // PATCH /api/question-sets/:id
  update(id: number, data: UpdateQuestionSetInput) {
    return apiRequest<ApiRespone<QuestionSet>>(`/api/question-sets/${id}`, {
      method: 'PATCH',
      body: data,
    })
  },

  // DELETE /api/question-sets/:id
  remove(id: number) {
    return apiRequest<void>(`/api/question-sets/${id}`, {
      method: 'DELETE',
    })
  },

  // POST /api/question-sets/:id/share
  share(id: number, options: { regenerate?: boolean } = {}) {
    return apiRequest<ApiRespone<QuestionSetShareInfo>>(
      `/api/question-sets/${id}/share`,
      {
        method: 'POST',
        body: options,
      },
    )
  },

  // DELETE /api/question-sets/:id/share
  unshare(id: number) {
    return apiRequest<void>(`/api/question-sets/${id}/share`, {
      method: 'DELETE',
    })
  },

  // GET /api/shared-sets/:code
  getShared(code: string) {
    return apiRequest<ApiRespone<SharedQuestionSetPreview>>(
      `/api/shared-sets/${encodeURIComponent(code)}`,
    )
  },

  // POST /api/shared-sets/:code/clone
  cloneShared(code: string, data: CloneSharedSetInput) {
    return apiRequest<ApiRespone<QuestionSet>>(
      `/api/shared-sets/${encodeURIComponent(code)}/clone`,
      {
        method: 'POST',
        body: data,
      },
    )
  },
}
