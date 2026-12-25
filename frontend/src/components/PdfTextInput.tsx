import { useState } from 'react'
import type { ChangeEvent } from 'react'
import { extractPdfText } from '../lib/extractPdfText'

interface PdfTextInputProps {
  onExtract: (text: string, fileName: string) => void
  maxCharacters?: number
  disabled?: boolean
  onReadingChange?: (reading: boolean) => void
}

export default function PdfTextInput({
  onExtract,
  maxCharacters = 50000,
  disabled = false,
  onReadingChange,
}: PdfTextInputProps) {
  const [reading, setReading] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  async function handleFileChange(
    event: ChangeEvent<HTMLInputElement>,
  ) {
    const file = event.target.files?.[0]

    event.target.value = ''

    if (!file || reading || disabled) return

    setReading(true)
    onReadingChange?.(true)
    setError('')
    setMessage('')

    try {
      const result = await extractPdfText(
        file,
        maxCharacters,
      )

      onExtract(result.text, file.name)

      const warning = result.emptyPages.length
        ? ` Không đọc được văn bản ở trang ${result.emptyPages.join(', ')}.`
        : ''

      setMessage(
        `Đã đọc ${file.name} — ${result.pageCount} trang, ` +
          `${result.text.length.toLocaleString('vi-VN')} ký tự.` +
          warning,
      )
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Không thể đọc file PDF.',
      )
    } finally {
      setReading(false)
      onReadingChange?.(false)
    }
  }

  return (
    <div className="pdf-text-input">
      <label>
        <strong>Chọn tài liệu PDF</strong>

        <input
          type="file"
          accept=".pdf,application/pdf"
          disabled={disabled || reading}
          onChange={(event) => void handleFileChange(event)}
        />
      </label>

      <p>
        Tối đa 10 MB, 100 trang và{' '}
        {maxCharacters.toLocaleString('vi-VN')} ký tự.
      </p>

      {reading && (
        <p role="status">Đang đọc nội dung PDF...</p>
      )}

      {message && (
        <p role="status">{message}</p>
      )}

      {error && (
        <p className="status-error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}