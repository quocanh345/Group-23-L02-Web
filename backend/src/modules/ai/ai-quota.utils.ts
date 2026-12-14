const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000
const ONE_DAY_MS = 24 * 60 * 60 * 1000

export function getVietnamDayRange(now = new Date()) {
  const vietnameTime = new Date(now.getTime() + VIETNAM_OFFSET_MS)

  const startOfDayTimestamp =
    Date.UTC(
      vietnameTime.getUTCFullYear(),
      vietnameTime.getUTCMonth(),
      vietnameTime.getUTCDate(),
    ) - VIETNAM_OFFSET_MS

  const startOfDay = new Date(startOfDayTimestamp)

  const endOfDay = new Date(startOfDayTimestamp + ONE_DAY_MS)

  return {
    startOfDay,
    endOfDay,
  }
}
