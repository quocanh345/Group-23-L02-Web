import { useEffect, useRef, useState } from 'react'

import type { ChangeEvent, DragEvent } from 'react'

import { extractPdfText } from '../lib/extractPdfText'

import type {
  PdfColumnCount,
  PdfLayoutMode,
  PdfReadProgress,
  PdfTextResult,
} from '../lib/pdf/pdf.types'

import './PdfTextInput.css'

interface PdfTextInputProps {
  /** Nhận cả file để form nhập giữ lại, mở trang gốc khi kiểm tra từng câu. */
  onExtract: (
    result: PdfTextResult,
    file: File,
    signal: AbortSignal,
  ) => Promise<boolean>

  maxCharacters?: number
  disabled?: boolean
  onReadingChange?: (reading: boolean) => void
  variant?: 'questions' | 'document'
}

export default function PdfTextInput({
  onExtract,
  maxCharacters = 50000,
  disabled = false,
  onReadingChange,
  variant = 'questions',
}: PdfTextInputProps) {
  const [reading, setReading] = useState(false)

  const [error, setError] = useState('')

  const [message, setMessage] = useState('')

  const documentMode = variant === 'document'

  const [dragging, setDragging] = useState(false)

  const [columns, setColumns] = useState<PdfLayoutMode>('auto')

  const [selectedFile, setSelectedFile] = useState<File | null>(null)

  const fileName = selectedFile?.name

  const [pdfResult, setPdfResult] = useState<PdfTextResult | null>(null)

  const [pageColumns, setPageColumns] = useState<
    Record<number, PdfColumnCount>
  >({})

  const [progress, setProgress] = useState<PdfReadProgress | null>(null)

  const inputRef = useRef<HTMLInputElement>(null)

  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    return () => {
      abortRef.current?.abort()
    }
  }, [])

  async function handleFile(file: File, retry = false) {
    if (disabled || reading || abortRef.current) {
      return
    }

    const controller = new AbortController()

    abortRef.current = controller

    setReading(true)
    onReadingChange?.(true)

    setError('')
    setProgress(null)
    if (!documentMode) {
      setMessage('')
      if (!retry) {
        setSelectedFile(file)
        setPageColumns({})
        setPdfResult(null)
      }
    }

    try {
      const result = await extractPdfText(file, maxCharacters, {
        columns,
        pageColumns: retry ? pageColumns : {},
        signal: controller.signal,
        onProgress: setProgress,
      })

      controller.signal.throwIfAborted()

      // Form nhập câu hỏi vẫn cần bố cục để thử lại nếu không phân tích được.
      if (!documentMode) setPdfResult(result)

      const accepted = await onExtract(result, file, controller.signal)

      controller.signal.throwIfAborted()

      if (!accepted) {
        return
      }

      if (documentMode) {
        setSelectedFile(file)
        setPdfResult(result)
        if (!retry) setPageColumns({})
      }

      const reviewPages = result.pages
        .filter(
          (page) =>
            page.review &&
            !page.lowConfidence &&
            !page.ocrError &&
            page.lines.length > 0,
        )
        .map((page) => page.page)

      const messages = [
        `Đã đọc ${result.pageCount} trang.`,
        `${result.text.length.toLocaleString('vi-VN')} ký tự.`,
      ]

      if (result.ocrPages.length > 0) {
        messages.push(
          `Đã tự nhận dạng OCR cho ${result.ocrPages.length} trang (${result.ocrPages.join(', ')}).`,
        )
      }

      if (reviewPages.length > 0) {
        messages.push(`Nên kiểm tra bố cục trang ${reviewPages.join(', ')}.`)
      }

      setMessage(messages.join(' '))
    } catch (err) {
      if (controller.signal.aborted) {
        setMessage('Đã hủy xử lý PDF.')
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
    <section className="pdf-input" aria-label="Nhập tài liệu PDF">
      {!documentMode && (
        <div className="pdf-input-heading">
          <div>
            <h3>Nhập tài liệu PDF</h3>
            <p>
              Chọn file PDF để tự động nhận dạng bố cục và phân tích câu hỏi.
            </p>
          </div>
        </div>
      )}

      {(!documentMode || pdfResult) && (
        <div className="pdf-layout-options">
          <details>
            <summary>Tùy chọn nâng cao</summary>

            <label>
              Bố cục mặc định
              <select
                value={columns}
                disabled={disabled || reading}
                onChange={(event) => {
                  const value = event.target.value

                  setColumns(
                    value === 'auto'
                      ? 'auto'
                      : (Number(value) as PdfColumnCount),
                  )

                  setPageColumns({})
                }}
              >
                <option value="auto">Tự động nhận dạng</option>
                <option value="1">1 cột</option>
                <option value="2">2 cột</option>
                <option value="3">3 cột</option>
              </select>
            </label>

            {pdfResult?.pages.map((page) => (
              <div key={page.page}>
                <label>
                  Trang {page.page}
                  {page.ocrError
                    ? ' — Lỗi OCR'
                    : page.lines.length === 0
                      ? ' — Không có chữ'
                      : ` — ${page.count} cột`}
                  {page.source === 'ocr' && !page.ocrError
                    ? ` — OCR${typeof page.ocrConfidence === 'number' ? ` (${page.ocrConfidence}%)` : ''}`
                    : ''}
                  {page.lowConfidence ? ' — Độ tin cậy thấp' : ''}
                  {page.review &&
                  !page.lowConfidence &&
                  !page.ocrError &&
                  page.lines.length > 0
                    ? ' — Nên kiểm tra'
                    : ''}
                  <select
                    value={pageColumns[page.page] ?? 'default'}
                    disabled={disabled || reading || page.lines.length === 0}
                    onChange={(event) => {
                      const value = event.target.value

                      setPageColumns((current) => {
                        const updated = { ...current }

                        if (value === 'default') {
                          delete updated[page.page]
                        } else {
                          updated[page.page] = Number(value) as PdfColumnCount
                        }

                        return updated
                      })
                    }}
                  >
                    <option value="default">Theo mặc định</option>
                    <option value="1">1 cột</option>
                    <option value="2">2 cột</option>
                    <option value="3">3 cột</option>
                  </select>
                </label>

                {page.lines.length > 0 && (
                  <details>
                    <summary>Xem thứ tự đọc</summary>

                    <pre style={{ whiteSpace: 'pre-wrap' }}>
                      {page.lines
                        .map((line) => `[Cột ${line.column}] ${line.text}`)
                        .join('\n')}
                    </pre>
                  </details>
                )}
              </div>
            ))}

            {selectedFile && (
              <button
                type="button"
                disabled={disabled || reading}
                onClick={() => void handleFile(selectedFile, true)}
              >
                {documentMode ? 'Đọc lại PDF' : 'Đọc và phân tích lại'}
              </button>
            )}
          </details>
        </div>
      )}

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
        onDragLeave={(event) => {
          if (!(
            event.relatedTarget instanceof Node &&
            event.currentTarget.contains(event.relatedTarget)
          ))
            setDragging(false)
        }}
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
            className={
              documentMode
                ? 'ui-button ui-button-secondary pdf-select-button'
                : 'pdf-select-button'
            }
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
              {progress?.percentage === 100
                ? documentMode
                  ? 'Đã đọc xong tài liệu.'
                  : 'Đang phân tích câu hỏi...'
                : progress?.detail
                  ? progress.detail
                  : progress
                    ? `Đang đọc trang ${progress.currentPage}/${progress.totalPages}`
                    : 'Đang mở tài liệu...'}
            </span>

            <strong>{progress?.percentage ?? 0}%</strong>
          </div>

          <progress
            aria-label="Tiến độ đọc PDF"
            max={100}
            value={progress?.percentage ?? 0}
          />

          <button
            type="button"
            className="pdf-cancel-button"
            onClick={handleCancel}
          >
            Hủy xử lý
          </button>
        </div>
      )}

      {pdfResult && pdfResult.emptyPages.length > 0 && (
        <p className="pdf-input-message" role="status">
          Không có văn bản ở trang {pdfResult.emptyPages.join(', ')}. Vui lòng
          kiểm tra tài liệu gốc.
        </p>
      )}

      {pdfResult && pdfResult.lowConfidencePages.length > 0 && (
        <p className="pdf-input-warning" role="status">
          Trang {pdfResult.lowConfidencePages.join(', ')} nhận dạng OCR có độ
          tin cậy thấp. Hãy đối chiếu với trang gốc bên dưới trước khi lưu.
        </p>
      )}

      {pdfResult && pdfResult.ocrErrorPages.length > 0 && (
        <p className="pdf-input-warning" role="alert">
          Không thể OCR trang{' '}
          {pdfResult.ocrErrorPages.map((item) => item.page).join(', ')}. Hệ
          thống vẫn giữ nguyên kết quả của các trang còn lại.
        </p>
      )}

      {message && !reading && !error && (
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
