export type Role = 'learner' | 'admin';
export type Difficulty = 'easy' | 'medium' | 'hard';
export type QuestionSource = 'manual' | 'ai';
export type QuestionSetType = 'manual' | 'ai' | 'review';
export type AttemptMode = 'practice' | 'exam';
export type AttemptStatus = 'in_progress' | 'summitted';

export interface User {
    id: number;
    email: string;
    fullName: string;
    role: Role;
    createdAt: string;
}

export interface Subject {
    id: number;
    name: string;
    description: string | null;
    questionCount: number;
    createdAt: string;
}

export interface Option {
    id: number;
    content: string;
    isCorrect: boolean;
    position: number;
}

export interface Question {
    id: number;
    subjectId: number;
    content: string;
    explanation: string | null;
    topic: string | null;
    difficulty: Difficulty;
    source: QuestionSource;
    sourceExcerpt: string | null;
    options: Option[];
    createdAt: string;
    updateAt: string;
}

export interface QuestionInput {
    content: string;
    explanation?: string | null;
    topic?: string | null;
    difficulty?: Difficulty;
    options: {
        content: string;
        isCorrect: boolean;
    }[];
}

export interface QuestionSetSummary {
    id: number;
    subjectId: number;
    tittle: string;
    type: QuestionSetType;
    questionCount: number;
    createdAt: string;
}

export interface QuestionSet extends QuestionSetSummary {
    question: (Question & { position: number })[];
}

export interface AttemptSummary {
    id: number;
    set: {
        id: number;
        tittle: string;
        type: QuestionSetType;
    };
    mode: AttemptMode;
    status: AttemptStatus;
    timeLimitSec: number | null;
    startedAt: string;
    submittedAt: string | null;
    score: number | null;
}

export interface AttemptQuestion {
    id: number;
    position: number;
    content: string;
    topic: string | null;
    difficulty: Difficulty;
    options: Omit<Option, 'isCorrect'>[];
    selectedOptionId: number | null;
    isCorrect?: boolean;
    correctOptionId?: number;
    explanation?: string | null;
}

export interface AttemptDetails extends AttemptSummary {
    remainingSec: number | null;
    questions: AttemptQuestion[];
    correctCount: number | null;
    totalQuestions: number;
}

export interface AiQuota {
    limit: number;
    used: number;
    remaining: number;
    resetsAt: string;
}

export interface ApiRespone<T> {
    data: T;
}

export interface PaginationMeta {
    page: number;
    pageSize: number;
    total: number;
}

export interface PaginatedRespone<T> {
    data: T[];
    meta: PaginationMeta;
}

export interface ErrorDetail {
    field: string;
    message: string;
}

export interface ApiErrorRespone {
    error: {
        code: string;
        message: string;
        details?: ErrorDetail[];
    };
}
