import { apiRequest } from './client'
import type {
  ApiRespone,
  AttemptMode,
  PaginatedRespone,
  StatsOverview,
  StatsToday,
  WrongQuestionStat,
} from './types'

export type WrongQuestionSort =
  | 'wrongCount'
  | '-wrongCount'
  | 'lastWrongAt'
  | '-lastWrongAt'
  | 'wrongRate'
  | '-wrongRate'

export interface OverviewParams {
  subjectId?: number
  mode?: AttemptMode
}

export interface WrongQuestionsParams {
  page?: number
  pageSize?: number
  subjectId?: number
  topic?: string
  minWrong?: number
  sort?: WrongQuestionSort
}

export const statsApi = {
  // GET /api/stats/today
  getToday() {
    return apiRequest<ApiRespone<StatsToday>>('/api/stats/today')
  },

  // GET /api/stats/overview
  getOverview(params: OverviewParams = {}) {
    const query = new URLSearchParams()

    if (params.subjectId !== undefined) {
      query.set('subjectId', String(params.subjectId))
    }

    if (params.mode) {
      query.set('mode', params.mode)
    }

    const search = query.toString()

    return apiRequest<ApiRespone<StatsOverview>>(
      `/api/stats/overview${search ? `?${search}` : ''}`,
    )
  },

  // GET /api/stats/wrong-questions
  getWrongQuestions(params: WrongQuestionsParams = {}) {
    const query = new URLSearchParams()

    query.set('page', String(params.page ?? 1))
    query.set('pageSize', String(params.pageSize ?? 20))
    query.set('sort', params.sort ?? '-wrongCount')

    if (params.subjectId !== undefined) {
      query.set('subjectId', String(params.subjectId))
    }

    if (params.topic) {
      query.set('topic', params.topic)
    }

    if (params.minWrong !== undefined) {
      query.set('minWrong', String(params.minWrong))
    }

    return apiRequest<PaginatedRespone<WrongQuestionStat>>(
      `/api/stats/wrong-questions?${query.toString()}`,
    )
  },
}
