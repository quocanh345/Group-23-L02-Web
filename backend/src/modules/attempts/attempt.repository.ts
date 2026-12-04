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
}
