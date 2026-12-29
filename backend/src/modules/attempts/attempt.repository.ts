import prisma from '../../lib/prisma.js'
import type { Prisma } from '../../generated/prisma/client.js'
import type { CreateAttempt, ListAttemptsQuery } from './attempt.schema.js'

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

  // Chỉ ghi, không tính: service đã chấm điểm và tìm các câu chưa làm.
  // Cả hai bước trong một giao dịch, lỗi giữa chừng thì không bước nào được lưu.
  // Trả null nếu lượt đã được nộp trước đó
  async submit(attemptId: number, blankQuestionIds: number[], score: number) {
    return await prisma.$transaction(async (tx) => {
      // Điều kiện submittedAt: null chặn nộp hai lần cùng lúc: yêu cầu thứ hai
      // phải chờ yêu cầu đầu xong, lúc đó lượt đã nộp nên không khớp dòng nào
      const { count } = await tx.attempt.updateMany({
        where: { id: attemptId, submittedAt: null },
        data: { submittedAt: new Date(), score },
      })
      if (count === 0) return null

      // Câu trả lời trống cho câu chưa làm, để thống kê đủ dữ liệu.
      // skipDuplicates: câu vừa được trả lời xong thì giữ câu trả lời đó
      await tx.attemptAnswer.createMany({
        data: blankQuestionIds.map((questionId) => ({
          attemptId,
          questionId,
          selectedOptionId: null,
          isCorrect: false,
        })),
        skipDuplicates: true,
      })

      return await tx.attempt.findUniqueOrThrow({ where: { id: attemptId } })
    })
  }

  // Chỉ ghi, không kiểm tra: service đã kiểm tra câu, đáp án và tự chấm isCorrect.
  // Mỗi câu trong lượt chỉ có 1 câu trả lời (unique attemptId + questionId):
  // chưa có thì tạo, có rồi thì ghi đè lựa chọn mới
  async createAnswer(
    attemptId: number,
    questionId: number,
    selectedOptionId: number | null,
    isCorrect: boolean,
  ) {
    return await prisma.attemptAnswer.upsert({
      where: { attemptId_questionId: { attemptId, questionId } },
      update: { selectedOptionId, isCorrect },
      create: { attemptId, questionId, selectedOptionId, isCorrect },
      select: { questionId: true, selectedOptionId: true, isCorrect: true },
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
