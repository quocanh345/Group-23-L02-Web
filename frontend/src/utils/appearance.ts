// Cài đặt giao diện (chủ đề sáng/tối, cỡ chữ, màu nền) lưu trong trình duyệt.
// Áp dụng bằng thuộc tính data-theme và hai biến CSS trên thẻ <html>:
//   data-theme="dark" (khi dùng chế độ tối)
//   --app-zoom: phóng to/thu nhỏ menu, header và nội dung trang
//   --app-bg:   màu nền của khung chính (chế độ sáng)

const STORAGE_KEY = 'eduquiz.appearance'
export const APPEARANCE_CHANGE_EVENT = 'eduquiz:appearance-change'

// Cỡ chữ tính theo phần trăm
export const FONT_SCALE = { min: 80, max: 130, step: 10, default: 100 }

export const THEMES = [
  { id: 'light', label: 'Sáng' },
  { id: 'dark', label: 'Tối' },
] as const

export type ThemeId = (typeof THEMES)[number]['id']

export const BACKGROUNDS = [
  { id: 'default', label: 'Mặc định', color: '#f6f7ff' },
  { id: 'white', label: 'Trắng', color: '#ffffff' },
  { id: 'lavender', label: 'Tím nhạt', color: '#f1ecff' },
  { id: 'blue', label: 'Xanh nhạt', color: '#eaf4ff' },
  { id: 'pink', label: 'Hồng nhạt', color: '#fff0f5' },
] as const

export type BackgroundId = (typeof BACKGROUNDS)[number]['id']

export interface Appearance {
  theme: ThemeId
  fontScale: number
  background: BackgroundId
}

export const DEFAULT_APPEARANCE: Appearance = {
  theme: 'light',
  fontScale: FONT_SCALE.default,
  background: 'default',
}

function isThemeId(value: unknown): value is ThemeId {
  return value === 'light' || value === 'dark'
}

function isFontScale(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= FONT_SCALE.min &&
    value <= FONT_SCALE.max &&
    (value - FONT_SCALE.min) % FONT_SCALE.step === 0
  )
}

function isBackgroundId(value: unknown): value is BackgroundId {
  return BACKGROUNDS.some((background) => background.id === value)
}

// Giá trị hỏng hoặc bị sửa tay trong localStorage thì dùng mặc định cho phần đó
export function loadAppearance(): Appearance {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_APPEARANCE

    const value: unknown = JSON.parse(raw)
    if (typeof value !== 'object' || value === null) return DEFAULT_APPEARANCE

    const { theme, fontScale, background } = value as Record<string, unknown>

    return {
      theme: isThemeId(theme) ? theme : DEFAULT_APPEARANCE.theme,
      fontScale: isFontScale(fontScale)
        ? fontScale
        : DEFAULT_APPEARANCE.fontScale,
      background: isBackgroundId(background)
        ? background
        : DEFAULT_APPEARANCE.background,
    }
  } catch {
    return DEFAULT_APPEARANCE
  }
}

// Trả false khi trình duyệt chặn localStorage (ví dụ chế độ riêng tư)
export function saveAppearance(appearance: Appearance): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(appearance))
    return true
  } catch {
    return false
  }
}

export function clearAppearance(): boolean {
  try {
    localStorage.removeItem(STORAGE_KEY)
    return true
  } catch {
    return false
  }
}

export function applyAppearance(appearance: Appearance) {
  const root = document.documentElement
  const style = root.style

  if (appearance.theme === 'dark') {
    root.setAttribute('data-theme', 'dark')
  } else {
    root.removeAttribute('data-theme')
  }

  if (appearance.fontScale === FONT_SCALE.default) {
    style.removeProperty('--app-zoom')
  } else {
    style.setProperty('--app-zoom', String(appearance.fontScale / 100))
  }

  const background = BACKGROUNDS.find(
    (item) => item.id === appearance.background,
  )

  if (
    appearance.theme === 'dark' ||
    !background ||
    background.id === 'default'
  ) {
    style.removeProperty('--app-bg')
  } else {
    style.setProperty('--app-bg', background.color)
  }

  window.dispatchEvent(
    new CustomEvent<Appearance>(APPEARANCE_CHANGE_EVENT, {
      detail: appearance,
    }),
  )
}

export function toggleThemeMode(): Appearance {
  const current = loadAppearance()
  const next: Appearance = {
    ...current,
    theme: current.theme === 'dark' ? 'light' : 'dark',
  }
  applyAppearance(next)
  saveAppearance(next)
  return next
}
