export const VIETNAM_TIMEZONE = 'Asia/Ho_Chi_Minh'

const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000
const ONE_DAY_MS = 24 * 60 * 60 * 1000

export function getVietnamDayRange(now = new Date()) {
  const vietnamTime = new Date(now.getTime() + VIETNAM_OFFSET_MS)

  const startOfDayTimestamp =
    Date.UTC(
      vietnamTime.getUTCFullYear(),
      vietnamTime.getUTCMonth(),
      vietnamTime.getUTCDate(),
    ) - VIETNAM_OFFSET_MS

  const startOfDay = new Date(startOfDayTimestamp)

  const endOfDay = new Date(startOfDayTimestamp + ONE_DAY_MS)

  return {
    startOfDay,
    endOfDay,
  }
}

export function formatVietnamDate(date: Date): string {
  const vietnamTime = new Date(date.getTime() + VIETNAM_OFFSET_MS)
  const year = vietnamTime.getUTCFullYear()
  const month = String(vietnamTime.getUTCMonth() + 1).padStart(2, '0')
  const day = String(vietnamTime.getUTCDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}

// Tính khoảng [startAt, endAt) gồm `days` ngày gần nhất tính cả hôm nay theo giờ VN
export function getVietnamDateWindow(days: number, now = new Date()) {
  const { startOfDay, endOfDay } = getVietnamDayRange(now)
  const startAt = new Date(startOfDay.getTime() - (days - 1) * ONE_DAY_MS)
  const endAt = endOfDay

  const dates: string[] = []
  for (let index = 0; index < days; index += 1) {
    const dayStart = new Date(startAt.getTime() + index * ONE_DAY_MS)
    dates.push(formatVietnamDate(dayStart))
  }

  return {
    startAt,
    todayStartAt: startOfDay,
    endAt,
    from: dates[0] ?? formatVietnamDate(startAt),
    to: dates[dates.length - 1] ?? formatVietnamDate(startOfDay),
    dates,
  }
}
