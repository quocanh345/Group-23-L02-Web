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
