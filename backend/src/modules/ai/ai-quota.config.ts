const dailyLimit = Number(process.env.AI_DAILY_LIMIT?.trim() || '20')

if (!Number.isSafeInteger(dailyLimit) || dailyLimit <= 0) {
  throw new Error('AI_DAILY_LIMIT phải là số nguyên dương')
}

export const AI_DAILY_LIMIT = dailyLimit
