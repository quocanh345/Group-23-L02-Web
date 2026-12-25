// Cài đặt giao diện (cỡ chữ, màu nền) chỉ lưu trong trình duyệt, không gửi lên server.
// Áp dụng bằng hai biến CSS trên thẻ <html>, App.css đọc lại:
//   --app-zoom: phóng to/thu nhỏ menu, header và nội dung trang
//   --app-bg:   màu nền của khung chính

const STORAGE_KEY = 'eduquiz.appearance'

// Cỡ chữ tính theo phần trăm
export const FONT_SCALE = { min: 80, max: 130, step: 10, default: 100 }

export const BACKGROUNDS = [
  { id: 'default', label: 'Mặc định', color: '#f6f7ff' },
  { id: 'white', label: 'Trắng', color: '#ffffff' },
  { id: 'lavender', label: 'Tím nhạt', color: '#f1ecff' },
  { id: 'blue', label: 'Xanh nhạt', color: '#eaf4ff' },
  { id: 'pink', label: 'Hồng nhạt', color: '#fff0f5' },
] as const

export type BackgroundId = (typeof BACKGROUNDS)[number]['id']

export interface Appearance {
  fontScale: number
  background: BackgroundId
}

export const DEFAULT_APPEARANCE: Appearance = {
  fontScale: FONT_SCALE.default,
  background: 'default',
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

    const { fontScale, background } = value as Record<string, unknown>

    return {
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
  const style = document.documentElement.style

  if (appearance.fontScale === FONT_SCALE.default) {
    style.removeProperty('--app-zoom')
  } else {
    style.setProperty('--app-zoom', String(appearance.fontScale / 100))
  }

  const background = BACKGROUNDS.find(
    (item) => item.id === appearance.background,
  )

  if (!background || background.id === 'default') {
    style.removeProperty('--app-bg')
  } else {
    style.setProperty('--app-bg', background.color)
  }
}
