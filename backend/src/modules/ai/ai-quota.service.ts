import prisma from '../../lib/prisma.js'
import { AppError } from '../../lib/errors.js'
import type { AiAction } from '../../generated/prisma/enums.js'
import type { Prisma } from '../../generated/prisma/client.js'
import { AI_DAILY_LIMIT } from './ai-quota.config.js'
import { getVietnamDayRange } from './ai-quota.utils.js'

export type AiQuota = {
  limit: number
  used: number
  remaining: number
  resetsAt: string
}

async function getQuota(
  userId: number,
  db: Prisma.TransactionClient = prisma,
): Promise<AiQuota> {
  const { startOfDay, endOfDay } = getVietnamDayRange()

  const used = await db.aiUsage.count({
    where: {
      userId,
      createdAt: {
        gte: startOfDay,
        lt: endOfDay,
      },
    },
  })

  return {
    limit: AI_DAILY_LIMIT,
    used,
    remaining: Math.max(0, AI_DAILY_LIMIT - used),
    resetsAt: endOfDay.toISOString(),
  }
}

async function ensureQuota(
  userId: number,
  db: Prisma.TransactionClient = prisma,
): Promise<void> {
  const quota = await getQuota(userId, db)

  if (quota.remaining <= 0) {
    throw new AppError(
      'AI_QUOTA_EXCEEDED',
      'Bạn đã hết lượt sử dụng AI hôm nay',
    )
  }
}

async function recordUsage(
  userId: number,
  action: AiAction,
  db: Prisma.TransactionClient = prisma,
): Promise<void> {
  await db.aiUsage.create({
    data: {
      userId,
      action,
    },
  })
}

const pendingRequests = new Map<number, Promise<void>>()

async function withUserLock<T>(
  userId: number,
  operation: () => Promise<T>,
): Promise<T> {
  const previous = pendingRequests.get(userId)

  let release!: () => void

  const current = new Promise<void>((resolve) => {
    release = resolve
  })

  pendingRequests.set(userId, current)

  await previous

  try {
    return await operation()
  } finally {
    release()

    if (pendingRequests.get(userId) === current) {
      pendingRequests.delete(userId)
    }
  }
}

async function runWithQuota<T>(
  userId: number,
  action: AiAction,
  operation: () => Promise<T>,
): Promise<{
  result: T
  quota: AiQuota
}> {
  return withUserLock(userId, async () => {
    await ensureQuota(userId)

    const result = await operation()

    await recordUsage(userId, action)

    const quota = await getQuota(userId)

    return {
      result,
      quota,
    }
  })
}

async function runWithQuotaAndSave<T, R>(
  userId: number,
  action: AiAction,
  operation: () => Promise<T>,
  save: (tx: Prisma.TransactionClient, data: T) => Promise<R>,
): Promise<{
  result: R
  quota: AiQuota
}> {
  return withUserLock(userId, async () => {
    await ensureQuota(userId)

    // Gọi AI trước khi mở transaction.
    const data = await operation()

    return prisma.$transaction(async (tx) => {
      await ensureQuota(userId, tx)

      const result = await save(tx, data)

      await recordUsage(userId, action, tx)

      const quota = await getQuota(userId, tx)

      return {
        result,
        quota,
      }
    })
  })
}

export type OptionalQuotaPlan<T, R> =
  | {
      shouldCallAi: false
      cachedResult: R
    }
  | {
      shouldCallAi: true
      executeAi: () => Promise<T>
      save: (tx: Prisma.TransactionClient, data: T) => Promise<R>
    }

async function runWithOptionalQuotaAndSave<T, R>(
  userId: number,
  action: AiAction,
  prepare: () => Promise<OptionalQuotaPlan<T, R>>,
): Promise<{
  result: R
  quota: AiQuota
}> {
  return withUserLock(userId, async () => {
    const plan = await prepare()

    // Toàn bộ nhóm đã có kết quả lưu hợp lệ: không kiểm tra hết lượt, không gọi AI, không trừ lượt
    if (!plan.shouldCallAi) {
      const quota = await getQuota(userId)

      return {
        result: plan.cachedResult,
        quota,
      }
    }

    await ensureQuota(userId)

    // Gọi AI bên ngoài transaction để không giữ kết nối DB trong thời gian chờ AI
    const aiData = await plan.executeAi()

    return prisma.$transaction(async (tx) => {
      await ensureQuota(userId, tx)

      const result = await plan.save(tx, aiData)

      await recordUsage(userId, action, tx)

      const quota = await getQuota(userId, tx)

      return {
        result,
        quota,
      }
    })
  })
}

export const aiQuotaService = {
  getQuota,
  runWithQuota,
  runWithQuotaAndSave,
  runWithOptionalQuotaAndSave,
}
