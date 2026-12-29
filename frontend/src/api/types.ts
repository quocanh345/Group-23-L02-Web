export type Role = 'learner' | 'admin'
export type UserStatus = 'active' | 'locked'
export type Difficulty = 'easy' | 'medium' | 'hard'
export type QuestionSource = 'manual' | 'ai'
export type QuestionSetType = 'manual' | 'ai' | 'review'
export type AttemptMode = 'practice' | 'exam'
export type AttemptStatus = 'in_progress' | 'submitted'
export type AiSolutionDetailLevel = 'concise' | 'detailed'
export type AiSolutionStatus = 'solved' | 'insufficient_context'

export interface StudyTask {
  id: number
  date: string
  title: string
  time: string
  completed: boolean
  createdAt: string
  updatedAt: string
}

export interface User {
  id: number
  email: string
  fullName: string
  role: Role
  status: UserStatus
  createdAt: string
}

export interface Subject {
  id: number
  name: string
  description: string | null
  questionCount: number
  createdAt: string
  questionSetCount: number
}

export interface Option {
  id: number
  content: string
  isCorrect: boolean
  position: number
}

export interface QuestionImage {
  id: number
  position: number
}

export interface Question {
  id: number
  subjectId: number
  content: string
  explanation: string | null
  topic: string | null
  difficulty: Difficulty
  source: QuestionSource
  sourceExcerpt: string | null
  options: Option[]
  images?: QuestionImage[]
  createdAt: string
  updatedAt: string
}

export interface QuestionInput {
  content: string
  explanation?: string | null
  topic?: string | null
  difficulty?: Difficulty
  options: {
    content: string
    isCorrect: boolean
  }[]
}

export interface QuestionSetSummary {
  id: number
  subjectId: number
  title: string
  type: QuestionSetType
  questionCount: number
  shareCode: string | null
  sharedAt: string | null
  createdAt: string
}

export interface QuestionSetShareInfo {
  id: number
  shareCode: string
  sharedAt: string | null
}

export interface SharedQuestionPreview {
  position: number
  content: string
  topic: string | null
  difficulty: Difficulty
  imageCount: number
  options: {
    position: number
    content: string
  }[]
}

export interface SharedQuestionSetPreview {
  shareCode: string
  title: string
  type: QuestionSetType
  subjectName: string
  authorName: string
  isOwner: boolean
  ownerSetId: number | null
  questionCount: number
  imageCount: number
  sharedAt: string | null
  previewQuestions: SharedQuestionPreview[]
}

export interface QuestionSet extends QuestionSetSummary {
  questions: (Question & { position: number })[]
}

export interface AttemptSummary {
  id: number
  set: {
    id: number
    subjectId: number
    title: string
    type: QuestionSetType
  }
  mode: AttemptMode
  status: AttemptStatus
  timeLimitSec: number | null
  startedAt: string
  submittedAt: string | null
  score: number | null
}

export interface AttemptQuestion {
  id: number
  position: number
  content: string
  images?: QuestionImage[]
  topic: string | null
  difficulty: Difficulty
  options: Omit<Option, 'isCorrect'>[]
  selectedOptionId: number | null
  isCorrect?: boolean
  correctOptionId?: number
  explanation?: string | null
}

export interface AttemptDetails extends AttemptSummary {
  remainingSec: number | null
  questions: AttemptQuestion[]
  correctCount: number | null
  totalQuestions: number
}

export interface TopicStat {
  topic: string | null
  answeredCount: number
  correctCount: number
  correctRate: number
}

export interface StatsToday {
  questionSetCount: number
  answeredCount: number
  attemptCount: number
}

export interface StatsOverview {
  attemptCount: number
  averageScore: number | null
  answeredCount: number
  correctCount: number
  correctRate: number | null
  byTopic: TopicStat[]
}

export interface WrongQuestionStat {
  question: {
    id: number
    content: string
    topic: string | null
    difficulty: Difficulty
  }
  answeredCount: number
  wrongCount: number
  wrongRate: number
  lastWrongAt: string
}

export interface AiQuota {
  limit: number
  used: number
  remaining: number
  resetsAt: string
}

export interface ApiRespone<T> {
  data: T
}

export interface PaginationMeta {
  page: number
  pageSize: number
  total: number
}

export interface PaginatedRespone<T> {
  data: T[]
  meta: PaginationMeta
}

export interface ErrorDetail {
  field: string
  message: string
}

export interface ApiErrorRespone {
  error: {
    code: string
    message: string
    details?: ErrorDetail[]
  }
}

export type AdminStatsDays = 7 | 30

export type AdminAiUsageDays = 1 | 7 | 30

export interface AdminOverviewDailyItem {
  date: string
  newUserCount: number
  submittedAttemptCount: number
}

export interface AdminOverviewStats {
  days: AdminStatsDays
  timezone: string
  from: string
  to: string
  totals: {
    userCount: number
    lockedUserCount: number
    subjectCount: number
    questionCount: number
    questionSetCount: number
    submittedAttemptCount: number
  }
  today: {
    newUserCount: number
    subjectCount: number
    questionCount: number
    questionSetCount: number
    submittedAttemptCount: number
  }
  daily: AdminOverviewDailyItem[]
}

export interface AdminAiActionBreakdown {
  generate: number
  solve: number
  review: number
}

export interface AdminAiUsageDailyItem {
  date: string
  usageCount: number
  uniqueUserCount: number
  byAction: AdminAiActionBreakdown
}

export interface AdminAiUsageStats {
  days: AdminAiUsageDays
  timezone: string
  from: string
  to: string
  usageCount: number
  uniqueUserCount: number
  byAction: AdminAiActionBreakdown
  daily: AdminAiUsageDailyItem[]
}
