import prisma from '../../lib/prisma.js'
import type {
  Attempt,
  AttemptAnswer,
  AttemptMode,
  Prisma,
} from '../../generated/prisma/client.js'
import type { CreateAttempt, ListAttemptsQuery } from './attempt.schema.js'

export type SavedAttemptAnswer = Pick<
  AttemptAnswer,
  'questionId' | 'selectedOptionId' | 'isCorrect'
>

export type LockedAttemptTiming = {
  mode: AttemptMode
  timeLimitSec: number | null
  startedAt: Date
}

export type SaveAnswerResult =
  | { kind: 'ok'; answer: SavedAttemptAnswer }
  | { kind: 'not_found' }
  | { kind: 'already_submitted' }
  | { kind: 'time_expired' }

export type SubmitAttemptResult =
  | { kind: 'ok'; attempt: Attempt; answers: SavedAttemptAnswer[] }
  | { kind: 'not_found' }
  | { kind: 'already_submitted' }

const ORDER_BY: Record<
  ListAttemptsQuery['sort'],
  Prisma.AttemptOrderByWithRelationInput
> = {
  startedAt: { startedAt: 'asc' },
  '-startedAt': { startedAt: 'desc' },
  score: { score: 'asc' },
  '-score': { score: { sort: 'desc', nulls: 'last' } },
}

export class AttemptRepository {
  // startedAt do DB tự ghi; submittedAt, score mặc định null
  async create(userId: number, data: CreateAttempt) {
    return await prisma.attempt.create({
      data: {
        userId,
        setId: data.setId,
        mode: data.mode,
        timeLimitSec: data.timeLimitSec ?? null,
      },
    })
  }

  // Khóa dòng attempt (FOR UPDATE) trước khi đọc lại toàn bộ câu trả lời và
  // chấm điểm, để mọi yêu cầu lưu câu trả lời và nộp bài trên cùng một lượt
  // chạy tuần tự: không thể nộp hai lần, và điểm số luôn khớp với danh sách
  // câu trả lời cuối cùng lưu trong DB.
  async submit(
    userId: number,
    attemptId: number,
    evaluateSubmission: (answers: SavedAttemptAnswer[]) => {
      score: number
      blankQuestionIds: number[]
    },
  ): Promise<SubmitAttemptResult> {
    return await prisma.$transaction(
      async (tx): Promise<SubmitAttemptResult> => {
        const rows = await tx.$queryRaw<
          { id: number; submittedAt: Date | null }[]
        >`
          SELECT id, submitted_at AS "submittedAt"
          FROM attempts
          WHERE id = ${attemptId} AND user_id = ${userId}
          FOR UPDATE
        `

        const locked = rows[0]
        if (!locked) return { kind: 'not_found' }
        if (locked.submittedAt !== null) return { kind: 'already_submitted' }

        const currentAnswers = await tx.attemptAnswer.findMany({
          where: { attemptId },
          select: { questionId: true, selectedOptionId: true, isCorrect: true },
        })

        const { score, blankQuestionIds } = evaluateSubmission(currentAnswers)

        const attempt = await tx.attempt.update({
          where: { id: attemptId },
          data: { submittedAt: new Date(), score },
        })

        const blankAnswers: SavedAttemptAnswer[] = blankQuestionIds.map(
          (questionId) => ({
            questionId,
            selectedOptionId: null,
            isCorrect: false,
          }),
        )

        // Câu trả lời trống cho câu chưa làm, để thống kê đủ dữ liệu.
        if (blankQuestionIds.length > 0) {
          await tx.attemptAnswer.createMany({
            data: blankQuestionIds.map((questionId) => ({
              attemptId,
              questionId,
              selectedOptionId: null,
              isCorrect: false,
            })),
            skipDuplicates: true,
          })
        }

        return {
          kind: 'ok',
          attempt,
          answers: [...currentAnswers, ...blankAnswers],
        }
      },
    )
  }

  // Khóa dòng attempt (FOR UPDATE) rồi kiểm tra lại trạng thái chưa nộp và
  // chưa quá giờ trước khi upsert câu trả lời. Chặn trường hợp một yêu cầu
  // trả lời đang bay ghi đè vào lượt vừa được nộp ở giao dịch song song.
  async createAnswer(
    userId: number,
    attemptId: number,
    questionId: number,
    selectedOptionId: number | null,
    isCorrect: boolean,
    isTimeExpired: (attempt: LockedAttemptTiming) => boolean,
  ): Promise<SaveAnswerResult> {
    return await prisma.$transaction(async (tx): Promise<SaveAnswerResult> => {
      const rows = await tx.$queryRaw<
        {
          id: number
          mode: AttemptMode
          timeLimitSec: number | null
          startedAt: Date
          submittedAt: Date | null
        }[]
      >`
        SELECT
          id,
          mode::text AS "mode",
          time_limit_sec AS "timeLimitSec",
          started_at AS "startedAt",
          submitted_at AS "submittedAt"
        FROM attempts
        WHERE id = ${attemptId} AND user_id = ${userId}
        FOR UPDATE
      `

      const locked = rows[0]
      if (!locked) return { kind: 'not_found' }
      if (locked.submittedAt !== null) return { kind: 'already_submitted' }
      if (isTimeExpired(locked)) return { kind: 'time_expired' }

      const answer = await tx.attemptAnswer.upsert({
        where: { attemptId_questionId: { attemptId, questionId } },
        update: { selectedOptionId, isCorrect },
        create: { attemptId, questionId, selectedOptionId, isCorrect },
        select: { questionId: true, selectedOptionId: true, isCorrect: true },
      })

      return { kind: 'ok', answer }
    })
  }

  // Lọc theo cả userId: lượt của người khác coi như không tồn tại (404)
  async findOneById(userId: number, id: number) {
    return await prisma.attempt.findFirst({
      where: { id, userId },
      include: {
        answers: {
          select: { questionId: true, selectedOptionId: true, isCorrect: true },
        },
      },
    })
  }

  async findMany(userId: number, query: ListAttemptsQuery) {
    const { setId, subjectId, mode, status, sort, page, pageSize } = query
    const where: Prisma.AttemptWhereInput = {
      userId,
      setId,
      set: { subjectId },
      mode,
      submittedAt:
        status === 'submitted'
          ? { not: null }
          : status === 'in_progress'
            ? null
            : undefined,
    }

    return await prisma.$transaction(async (tx) => {
      const rows = await tx.attempt.findMany({
        where,
        orderBy: [ORDER_BY[sort], { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          set: {
            select: { id: true, subjectId: true, title: true, type: true },
          },
        },
      })
      const total = await tx.attempt.count({ where })
      return { rows, total }
    })
  }
}
