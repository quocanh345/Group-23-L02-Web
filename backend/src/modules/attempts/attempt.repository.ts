import prisma from '../../lib/prisma.js'
import type { CreateAttempt } from './attempt.schema.js'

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
}
