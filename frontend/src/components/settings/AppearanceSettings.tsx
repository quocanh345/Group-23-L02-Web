import { useEffect, useState } from 'react'
import { Check, Moon, Palette, RotateCcw, Sun } from 'lucide-react'
import { useToast } from '../../context/toast-context'
import {
  APPEARANCE_CHANGE_EVENT,
  BACKGROUNDS,
  DEFAULT_APPEARANCE,
  FONT_SCALE,
  THEMES,
  applyAppearance,
  clearAppearance,
  loadAppearance,
  saveAppearance,
  type Appearance,
} from '../../utils/appearance'

const FONT_SCALES: number[] = []
for (
  let value = FONT_SCALE.min;
  value <= FONT_SCALE.max;
  value += FONT_SCALE.step
) {
  FONT_SCALES.push(value)
}

export default function AppearanceSettings() {
  const toast = useToast()
  const [appearance, setAppearance] = useState(loadAppearance)
  const [storageError, setStorageError] = useState(false)

  useEffect(() => {
    function handleSync(event: Event) {
      const custom = event as CustomEvent<Appearance>
      if (custom.detail) {
        setAppearance(custom.detail)
      }
    }

    window.addEventListener(APPEARANCE_CHANGE_EVENT, handleSync)
    return () => window.removeEventListener(APPEARANCE_CHANGE_EVENT, handleSync)
  }, [])

  const isDefault =
    appearance.theme === DEFAULT_APPEARANCE.theme &&
    appearance.fontScale === DEFAULT_APPEARANCE.fontScale &&
    appearance.background === DEFAULT_APPEARANCE.background

  // Bấm là áp dụng và lưu ngay, không cần nút Lưu
  function update(next: Appearance) {
    setAppearance(next)
    applyAppearance(next)
    setStorageError(!saveAppearance(next))
  }

  function reset() {
    setAppearance(DEFAULT_APPEARANCE)
    applyAppearance(DEFAULT_APPEARANCE)
    const saved = clearAppearance()
    setStorageError(!saved)
    if (saved) {
      toast.info('Đã khôi phục giao diện về mặc định.')
    }
  }

  return (
    <section
      className="ui-card settings-card"
      aria-labelledby="settings-appearance-title"
    >
      <h2 id="settings-appearance-title">
        <span className="study-icon cyan">
          <Palette size={21} aria-hidden="true" />
        </span>
        Tùy chỉnh giao diện
      </h2>
      <p className="settings-hint">
        Áp dụng ngay cho mọi trang và lưu trên trình duyệt này.
      </p>

      <fieldset className="settings-choice">
        <legend>Chế độ hiển thị</legend>

        <div className="settings-theme-grid">
          {THEMES.map((themeItem) => {
            const Icon = themeItem.id === 'dark' ? Moon : Sun
            return (
              <label
                key={themeItem.id}
                className={themeItem.id === appearance.theme ? 'selected' : ''}
              >
                <input
                  type="radio"
                  name="settings-theme"
                  value={themeItem.id}
                  checked={themeItem.id === appearance.theme}
                  onChange={() =>
                    update({ ...appearance, theme: themeItem.id })
                  }
                />
                <span
                  className={`theme-preview ${themeItem.id}`}
                  aria-hidden="true"
                >
                  <span />
                </span>
                <Icon size={17} aria-hidden="true" />
                <span>{themeItem.label}</span>
              </label>
            )
          })}
        </div>
      </fieldset>

      <fieldset className="settings-choice">
        <legend>Cỡ chữ</legend>

        <div className="settings-scale">
          {FONT_SCALES.map((value) => (
            <label
              key={value}
              className={value === appearance.fontScale ? 'selected' : ''}
            >
              <input
                type="radio"
                name="settings-font-scale"
                value={value}
                checked={value === appearance.fontScale}
                onChange={() => update({ ...appearance, fontScale: value })}
              />
              <span>{value}%</span>
            </label>
          ))}
        </div>
      </fieldset>

      {appearance.theme === 'light' && (
        <fieldset className="settings-choice">
          <legend>Màu nền</legend>

          <div className="settings-swatches">
            {BACKGROUNDS.map((background) => (
              <label
                key={background.id}
                className={
                  background.id === appearance.background ? 'selected' : ''
                }
              >
                <input
                  type="radio"
                  name="settings-background"
                  value={background.id}
                  checked={background.id === appearance.background}
                  onChange={() =>
                    update({ ...appearance, background: background.id })
                  }
                />
                <span
                  className="settings-swatch"
                  style={{ background: background.color }}
                >
                  {background.id === appearance.background && (
                    <Check size={16} aria-hidden="true" />
                  )}
                </span>
                <span>{background.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {storageError && (
        <p role="alert" className="status-error">
          Trình duyệt không cho lưu cài đặt, tải lại trang sẽ trở về mặc định.
        </p>
      )}

      <div className="settings-actions">
        <button
          type="button"
          className="ui-button ui-button-secondary"
          onClick={reset}
          disabled={isDefault}
        >
          <RotateCcw size={16} aria-hidden="true" />
          Về mặc định
        </button>
      </div>
    </section>
  )
}
