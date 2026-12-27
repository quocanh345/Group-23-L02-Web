import { useEffect, useRef, useState } from 'react'

import type { ChangeEvent, DragEvent } from 'react'

import { extractPdfText } from '../lib/extractPdfText'

import type { PdfColumnCount, PdfReadProgress } from '../lib/pdf/pdf.types'

import './PdfTextInput.css'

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

  const [fileName, setFileName] = useState('')

  const [dragging, setDragging] = useState(false)

  const [columns, setColumns] = useState<PdfColumnCount>(1)

  const [progress, setProgress] = useState<PdfReadProgress | null>(null)

  const inputRef = useRef<HTMLInputElement>(null)

  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    return () => {
      abortRef.current?.abort()
    }
  }, [])

  async function handleFile(file: File) {
    if (disabled || reading || abortRef.current) {
      return
    }

    const controller = new AbortController()

    abortRef.current = controller

    setReading(true)
    onReadingChange?.(true)

    setError('')
    setMessage('')
    setProgress(null)

    try {
      const result = await extractPdfText(file, maxCharacters, {
        columns,

        signal: controller.signal,

        onProgress: (value) => {
          setProgress(value)
        },
      })

      controller.signal.throwIfAborted()

      onExtract(result.text, file.name)

      setFileName(file.name)

      const warning = result.emptyPages.length
        ? ` Không có văn bản ở trang ${result.emptyPages.join(', ')}.`
        : ''

      setMessage(
        `Đã đọc ${result.pageCount} trang, ` +
          `${result.text.length.toLocaleString('vi-VN')} ký tự.` +
          warning,
      )
    } catch (err) {
      if (controller.signal.aborted) {
        setMessage('Đã hủy quá trình đọc PDF.')
      } else {
        setError(err instanceof Error ? err.message : 'Không thể đọc file PDF.')
      }
    } finally {
      abortRef.current = null

      setReading(false)

      onReadingChange?.(false)
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]

    event.target.value = ''

    if (file) {
      void handleFile(file)
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()

    setDragging(false)

    if (reading || disabled) return

    if (event.dataTransfer.files.length !== 1) {
      setError('Vui lòng chọn một file PDF mỗi lần.')
      return
    }

    const file = event.dataTransfer.files[0]

    if (file) {
      void handleFile(file)
    }
  }

  function handleCancel() {
    abortRef.current?.abort()
  }

  return (
    <section className="pdf-input">
      <div className="pdf-input-heading">
        <div>
          <h3>Nhập tài liệu PDF</h3>

          <p>Chọn bố cục phù hợp với đề thi của bạn.</p>
        </div>
      </div>

      <div className="pdf-layout-options">
        {([1, 2, 3] as const).map((value) => (
          <button
            key={value}
            type="button"
            className={
              columns === value
                ? 'pdf-layout-option is-selected'
                : 'pdf-layout-option'
            }
            aria-pressed={columns === value}
            disabled={disabled || reading}
            onClick={() => setColumns(value)}
          >
            <span className="pdf-layout-icon" aria-hidden="true">
              {Array.from({ length: value }, (_, index) => (
                <span key={index} />
              ))}
            </span>
            {value} cột
          </button>
        ))}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept=".pdf,application/pdf"
        hidden
        disabled={disabled || reading}
        onChange={handleFileChange}
      />

      <div
        className={dragging ? 'pdf-drop-zone is-dragging' : 'pdf-drop-zone'}
        onDragOver={(event) => {
          event.preventDefault()

          if (!disabled && !reading) {
            setDragging(true)
          }
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
      >
        <div className="pdf-file-icon" aria-hidden="true">
          <svg
            width="32"
            height="32"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
            <path d="M14 2v6h6" />
            <path d="M12 18v-7" />
            <path d="m9 14 3-3 3 3" />
          </svg>
        </div>

        <strong>
          {reading
            ? 'Đang xử lý tài liệu...'
            : fileName || 'Kéo thả file PDF vào đây'}
        </strong>

        <p>
          Tối đa 10 MB · 100 trang · {maxCharacters.toLocaleString('vi-VN')} ký
          tự
        </p>

        {!reading && (
          <button
            type="button"
            className="pdf-select-button"
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
          >
            {fileName ? 'Chọn file khác' : 'Chọn file PDF'}
          </button>
        )}
      </div>

      {reading && (
        <div className="pdf-progress">
          <div className="pdf-progress-heading">
            <span role="status">
              {progress
                ? `Đang đọc trang ${progress.currentPage}/${progress.totalPages}`
                : 'Đang mở tài liệu...'}
            </span>

            <strong>{progress?.percentage ?? 0}%</strong>
          </div>

          <progress max={100} value={progress?.percentage ?? 0} />

          <button
            type="button"
            className="pdf-cancel-button"
            onClick={handleCancel}
          >
            Hủy xử lý
          </button>
        </div>
      )}

      {message && (
        <p className="pdf-input-message" role="status">
          {message}
        </p>
      )}

      {error && (
        <p className="pdf-input-error" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}
