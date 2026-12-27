import { useState } from 'react'

import {
  BACKGROUNDS,
  DEFAULT_APPEARANCE,
  FONT_SCALE,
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
  const [appearance, setAppearance] = useState(loadAppearance)
  const [storageError, setStorageError] = useState(false)

  const isDefault =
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
    setStorageError(!clearAppearance())
  }

  return (
    <section
      className="settings-card"
      aria-labelledby="settings-appearance-title"
    >
      <h2 id="settings-appearance-title">Tùy chỉnh giao diện</h2>
      <p className="settings-hint">
        Áp dụng ngay cho mọi trang và chỉ lưu trên trình duyệt này.
      </p>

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
              />
              <span>{background.label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {storageError && (
        <p role="alert" className="status-error">
          Trình duyệt không cho lưu cài đặt, tải lại trang sẽ trở về mặc định.
        </p>
      )}

      <div className="settings-actions">
        <button
          type="button"
          className="settings-secondary"
          onClick={reset}
          disabled={isDefault}
        >
          Về mặc định
        </button>
      </div>
    </section>
  )
}
