// Tiện ích UX cho phiên làm bài: gắn cờ câu phân vân, chế độ hiển thị,
// và xáo trộn xác định (deterministic) theo attemptId để F5 không bị đảo lại.

export type AttemptLayoutMode = 'focus' | 'list'

export interface AttemptDisplayPrefs {
  shuffleQuestions: boolean
  shuffleOptions: boolean
}

const DEFAULT_PREFS: AttemptDisplayPrefs = {
  shuffleQuestions: false,
  shuffleOptions: false,
}

const LAYOUT_KEY = 'eduquiz.attempt.layout'

function flagsKey(attemptId: number) {
  return `eduquiz.attempt.${attemptId}.flags`
}

function prefsKey(attemptId: number) {
  return `eduquiz.attempt.${attemptId}.prefs`
}

export function loadFlaggedQuestions(attemptId: number): number[] {
  try {
    const raw = sessionStorage.getItem(flagsKey(attemptId))
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed)
      ? parsed.filter((id): id is number => typeof id === 'number')
      : []
  } catch {
    return []
  }
}

export function saveFlaggedQuestions(attemptId: number, ids: number[]) {
  try {
    sessionStorage.setItem(flagsKey(attemptId), JSON.stringify(ids))
  } catch {
    // Bỏ qua nếu sessionStorage bị chặn
  }
}

export function loadAttemptLayoutMode(): AttemptLayoutMode {
  try {
    const value = localStorage.getItem(LAYOUT_KEY)
    return value === 'focus' || value === 'list' ? value : 'focus'
  } catch {
    return 'focus'
  }
}

export function saveAttemptLayoutMode(mode: AttemptLayoutMode) {
  try {
    localStorage.setItem(LAYOUT_KEY, mode)
  } catch {
    // Bỏ qua nếu localStorage bị chặn
  }
}

export function loadAttemptPrefs(attemptId: number): AttemptDisplayPrefs {
  try {
    const raw = sessionStorage.getItem(prefsKey(attemptId))
    if (!raw) return DEFAULT_PREFS
    const parsed = JSON.parse(raw) as Partial<AttemptDisplayPrefs>
    return {
      shuffleQuestions: Boolean(parsed.shuffleQuestions),
      shuffleOptions: Boolean(parsed.shuffleOptions),
    }
  } catch {
    return DEFAULT_PREFS
  }
}

export function saveAttemptPrefs(
  attemptId: number,
  prefs: AttemptDisplayPrefs,
) {
  try {
    sessionStorage.setItem(prefsKey(attemptId), JSON.stringify(prefs))
  } catch {
    // Bỏ qua nếu sessionStorage bị chặn
  }
}

// Bộ sinh số giả ngẫu nhiên Mulberry32 cho thứ tự xáo trộn ổn định trong một lượt
function mulberry32(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function deterministicShuffle<T>(
  items: readonly T[],
  seed: number,
): T[] {
  const result = [...items]
  const rand = mulberry32(seed)
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1))
    const temp = result[i]
    result[i] = result[j]
    result[j] = temp
  }
  return result
}
