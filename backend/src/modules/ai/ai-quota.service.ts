import prisma from '../../lib/prisma.js'
import { AppError } from '../../lib/errors.js'
import type { AiAction } from '../../generated/prisma/enums.js'
import { AI_DAILY_LIMIT } from './ai-quota.config.js'
import { getVietnamDayRange } from './ai-quota.utils.js'

export type AiQuota = {
  limit: number
  used: number
  remaining: number
  resetsAt: string
}

async function getQuota(userId: number): Promise<AiQuota> {
  const { startOfDay, endOfDay } = getVietnamDayRange()

  const used = await prisma.aiUsage.count({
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

async function ensureQuota(userId: number): Promise<void> {
  const quota = await getQuota(userId)

  if (quota.remaining <= 0) {
    throw new AppError(
      'AI_QUOTA_EXCEEDED',
      'Bạn đã hết lượt sử dụng AI hôm nay',
    )
  }
}

async function recordUsage(userId: number, action: AiAction): Promise<void> {
  await prisma.aiUsage.create({
    data: {
      userId,
      action,
    },
  })
}

const pendingRequests = new Map<number, Promise<void>>()

async function runWithQuota<T>(
  userId: number,
  action: AiAction,
  operation: () => Promise<T>,
): Promise<{
  result: T
  quota: AiQuota
}> {
  const previous = pendingRequests.get(userId)

  let release!: () => void

  const current = new Promise<void>((resolve) => {
    release = resolve
  })

  pendingRequests.set(userId, current)

  await previous

  try {
    await ensureQuota(userId)

    const result = await operation()

    await recordUsage(userId, action)

    const quota = await getQuota(userId)

    return {
      result,
      quota,
    }
  } finally {
    release()

    if (pendingRequests.get(userId) === current) {
      pendingRequests.delete(userId)
    }
  }
}

export const aiQuotaService = {
  getQuota,
  runWithQuota,
}
