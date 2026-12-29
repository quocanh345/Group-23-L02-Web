import { useConfirmation } from '../hooks/useConfirmation'
import { useEffect, useMemo, useRef, useState } from 'react'

import type { CSSProperties, PointerEvent } from 'react'

import {
  cropCanvasToWebp,
  findAnswerLines,
  MIN_CROP_SIZE,
  normalizeRect,
  padRect,
  unionRect,
} from '../lib/pdf/pdf.crop'
import type { PdfPoint, PdfRect } from '../lib/pdf/pdf.crop'
import { detectQuestionImageRegions } from '../lib/pdf/pdf.detect'
import type { PdfImageSuggestion } from '../lib/pdf/pdf.detect'
import { releaseCanvas } from '../lib/pdf/pdf.preview'
import type { PdfPreviewSource } from '../lib/pdf/pdf.preview'
import type { PdfSourceLine } from '../lib/pdf/pdf.types'
import { MAX_IMAGES_PER_QUESTION } from '../lib/questionDraft'
import type { QuestionDraft } from '../lib/questionDraft'

import './DraftSourceDialog.css'

interface DraftSourceDialogProps {
  source: PdfPreviewSource
  draft: QuestionDraft
  /** Số thứ tự câu đang hiện trong danh sách bản nháp. */
  number: number
  /** Toàn bộ dòng chữ của file, dùng để phát hiện vùng cắt chứa đáp án và ranh giới câu cạnh. */
  documentLines: PdfSourceLine[]
  onChangeImages: (images: string[]) => void
  onClose: () => void
}

interface PageSize {
  width: number
  height: number
  scale: number
}

function toPercentStyle(rect: PdfRect, page: PageSize): CSSProperties {
  return {
    left: `${(rect.x / page.width) * 100}%`,
    top: `${(rect.y / page.height) * 100}%`,
    width: `${(rect.width / page.width) * 100}%`,
    height: `${(rect.height / page.height) * 100}%`,
  }
}

export default function DraftSourceDialog({
  source,
  draft,
  number,
  documentLines,
  onChangeImages,
  onClose,
}: DraftSourceDialogProps) {
  const questionPages = useMemo(
    () =>
      [...new Set(draft.sourceLines.map((line) => line.page))].sort(
        (a, b) => a - b,
      ),
    [draft.sourceLines],
  )

  const [page, setPage] = useState(questionPages[0] ?? 1)
  const [pageCount, setPageCount] = useState<number | null>(null)
  const [pageSize, setPageSize] = useState<PageSize | null>(null)
  const [loading, setLoading] = useState(true)
  const [renderError, setRenderError] = useState('')

  const [suggestions, setSuggestions] = useState<PdfImageSuggestion[]>([])
  const [activeSuggestionId, setActiveSuggestionId] = useState<string | null>(
    null,
  )

  const [selection, setSelection] = useState<PdfRect | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [cropping, setCropping] = useState(false)
  const [previewError, setPreviewError] = useState('')
  const [replaceIndex, setReplaceIndex] = useState<number | null>(null)
  const [notice, setNotice] = useState('')

  const dialogRef = useRef<HTMLDialogElement>(null)
  const canvasHostRef = useRef<HTMLDivElement>(null)
  const overlayRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const dragStartRef = useRef<PdfPoint | null>(null)
  const previewRequestRef = useRef(0)
  const imagesCountRef = useRef(draft.images.length)

  useEffect(() => {
    imagesCountRef.current = draft.images.length
  }, [draft.images.length])

  const images = draft.images
  const isFull = images.length >= MAX_IMAGES_PER_QUESTION

  useEffect(() => {
    const dialog = dialogRef.current

    if (dialog && !dialog.open) dialog.showModal()

    return () => {
      // Đóng hộp thoại thì trả lại bộ nhớ của trang đang vẽ.
      releaseCanvas(canvasRef.current)
      canvasRef.current = null
    }
  }, [])

  useEffect(() => {
    let active = true

    source
      .getPageCount()
      .then((count) => {
        if (active) setPageCount(count)
      })
      .catch(() => {
        // Lỗi mở file đã được báo ở phần vẽ trang.
      })

    return () => {
      active = false
    }
  }, [source])

  async function makePreviewForCanvas(
    canvas: HTMLCanvasElement,
    rect: PdfRect,
    scale: number,
  ) {
    const requestId = ++previewRequestRef.current

    setCropping(true)
    setPreviewError('')

    try {
      const url = await cropCanvasToWebp(canvas, rect, scale)

      if (requestId === previewRequestRef.current) setPreview(url)
    } catch (error) {
      if (requestId === previewRequestRef.current) {
        setPreviewError(
          error instanceof Error
            ? error.message
            : 'Không thể tạo ảnh từ vùng này.',
        )
      }
    } finally {
      if (requestId === previewRequestRef.current) setCropping(false)
    }
  }

  // Chỉ vẽ trang đang xem. Đổi trang thì hủy lượt vẽ cũ, giải phóng canvas cũ
  // và tự động phát hiện vùng hình minh họa của câu hỏi trên trang mới.
  useEffect(() => {
    const controller = new AbortController()

    source
      .renderPage(page, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) {
          releaseCanvas(result.canvas)
          return
        }

        releaseCanvas(canvasRef.current)

        result.canvas.className = 'draft-source-canvas'
        result.canvas.setAttribute('aria-hidden', 'true')

        canvasRef.current = result.canvas
        canvasHostRef.current?.replaceChildren(result.canvas)

        const nextPageSize: PageSize = {
          width: result.width,
          height: result.height,
          scale: result.scale,
        }

        setPageSize(nextPageSize)
        setLoading(false)

        const detected = detectQuestionImageRegions({
          canvas: result.canvas,
          pageSize: nextPageSize,
          page,
          draftLines: draft.sourceLines,
          documentLines,
          maxSuggestions: MAX_IMAGES_PER_QUESTION,
        })

        setSuggestions(detected)

        // Tự chọn trước đề xuất đầu tiên khi câu chưa có ảnh để người dùng xem trước và xác nhận ngay
        if (detected.length > 0 && imagesCountRef.current === 0) {
          setActiveSuggestionId(detected[0].id)
          setSelection(detected[0].rect)
          void makePreviewForCanvas(
            result.canvas,
            detected[0].rect,
            nextPageSize.scale,
          )
        } else {
          setActiveSuggestionId(null)
        }
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return

        setRenderError(
          error instanceof Error
            ? error.message
            : 'Không thể hiển thị trang PDF.',
        )
        setLoading(false)
      })

    return () => controller.abort()
  }, [source, page, draft.sourceLines, documentLines])

  const highlights = useMemo(() => {
    if (!pageSize) return []

    // Gộp các dòng của câu theo từng cột trên trang đang xem.
    const columns = new Map<number, PdfRect>()

    for (const line of draft.sourceLines) {
      if (line.page !== page) continue

      columns.set(line.column, unionRect(columns.get(line.column), line))
    }

    return [...columns.values()].map((rect) => padRect(rect, 4, pageSize))
  }, [draft.sourceLines, page, pageSize])

  const answerLines = useMemo(
    () => (selection ? findAnswerLines(selection, documentLines, page) : []),
    [selection, documentLines, page],
  )

  function resetSelection() {
    previewRequestRef.current++
    dragStartRef.current = null
    setActiveSuggestionId(null)
    setSelection(null)
    setPreview(null)
    setPreviewError('')
    setCropping(false)
  }

  function goToPage(next: number) {
    if (next === page || next < 1 || (pageCount !== null && next > pageCount)) {
      return
    }

    resetSelection()
    setSuggestions([])
    setNotice('')
    setRenderError('')
    setLoading(true)
    setPage(next)
  }

  function selectSuggestion(suggestion: PdfImageSuggestion) {
    const canvas = canvasRef.current
    if (!canvas || !pageSize) return

    setNotice('')
    setActiveSuggestionId(suggestion.id)
    setSelection(suggestion.rect)
    void makePreviewForCanvas(canvas, suggestion.rect, pageSize.scale)
  }

  function toPagePoint(event: PointerEvent<HTMLDivElement>): PdfPoint | null {
    const overlay = overlayRef.current

    if (!overlay || !pageSize) return null

    const box = overlay.getBoundingClientRect()

    return {
      x: ((event.clientX - box.left) / box.width) * pageSize.width,
      y: ((event.clientY - box.top) / box.height) * pageSize.height,
    }
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || loading) return

    const point = toPagePoint(event)

    if (!point) return

    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)

    resetSelection()
    setNotice('')
    dragStartRef.current = point
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const start = dragStartRef.current
    const point = toPagePoint(event)

    if (!start || !point || !pageSize) return

    setSelection(normalizeRect(start, point, pageSize))
  }

  function handlePointerUp(event: PointerEvent<HTMLDivElement>) {
    const start = dragStartRef.current
    const point = toPagePoint(event)

    dragStartRef.current = null

    if (!start || !point || !pageSize) return

    const rect = normalizeRect(start, point, pageSize)

    if (rect.width < MIN_CROP_SIZE || rect.height < MIN_CROP_SIZE) {
      setSelection(null)
      return
    }

    setActiveSuggestionId(null)
    setSelection(rect)

    const canvas = canvasRef.current
    if (canvas) {
      void makePreviewForCanvas(canvas, rect, pageSize.scale)
    }
  }

  const { ask, confirmation } = useConfirmation()
  async function applyPreview() {
    if (!preview || cropping) return

    if (replaceIndex === null && isFull) return

    if (
      answerLines.length > 0 &&
      !(await ask({
        title: 'Ảnh có thể chứa đáp án',
        description:
          `Vùng chọn có chứa đáp án hoặc lời giải ("${answerLines[0].text}").\n` +
          'Ảnh sẽ hiện khi làm bài nên người làm có thể thấy đáp án. Vẫn dùng ảnh này?',
        confirmLabel: 'Vẫn dùng ảnh',
      }))
    ) {
      return
    }

    if (replaceIndex !== null) {
      onChangeImages(
        images.map((image, index) =>
          index === replaceIndex ? preview : image,
        ),
      )
      setNotice(`Đã thay ảnh ${replaceIndex + 1}.`)
    } else {
      onChangeImages([...images, preview])
      setNotice(
        `Đã thêm ảnh ${images.length + 1}/${MAX_IMAGES_PER_QUESTION} cho câu ${number}.`,
      )
    }

    setReplaceIndex(null)
    resetSelection()
  }

  async function removeImage(index: number) {
    if (
      !(await ask({
        title: 'Xóa ảnh?',
        description: `Xóa ảnh ${index + 1} của câu ${number}?`,
        confirmLabel: 'Xóa ảnh',
        tone: 'danger',
      }))
    )
      return

    onChangeImages(images.filter((_, imageIndex) => imageIndex !== index))
    setReplaceIndex(null)
    setNotice(`Đã xóa ảnh ${index + 1}.`)
  }

  return (
    <dialog
      ref={dialogRef}
      className="draft-source-dialog"
      aria-labelledby="draft-source-title"
      onCancel={(event) => {
        event.preventDefault()
        if (event.target === event.currentTarget) onClose()
      }}
    >
      {confirmation}
      <header className="draft-source-dialog-header">
        <div>
          <h2 id="draft-source-title">Trang gốc · Câu {number}</h2>
          <p className="draft-source-question">
            {draft.question.content || '(Chưa có nội dung)'}
          </p>
        </div>

        <button type="button" className="draft-source-close" onClick={onClose}>
          Đóng
        </button>
      </header>

      <div className="draft-source-dialog-body">
        <section className="draft-source-viewer" aria-label="Trang PDF">
          <nav className="draft-source-pages" aria-label="Chọn trang">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => goToPage(page - 1)}
            >
              ‹ Trang trước
            </button>

            <span className="draft-source-page-number">
              Trang {page}
              {pageCount !== null && `/${pageCount}`}
            </span>

            <button
              type="button"
              disabled={pageCount === null || page >= pageCount}
              onClick={() => goToPage(page + 1)}
            >
              Trang sau ›
            </button>

            {questionPages.length > 0 && (
              <span className="draft-source-question-pages">
                Câu này ở:
                {questionPages.map((questionPage) => (
                  <button
                    key={questionPage}
                    type="button"
                    aria-pressed={questionPage === page}
                    onClick={() => goToPage(questionPage)}
                  >
                    Trang {questionPage}
                  </button>
                ))}
              </span>
            )}
          </nav>

          <p className="draft-source-hint">
            Khung tím là vùng câu hỏi, khung cam nét đứt là vùng ảnh đề xuất.
            Bấm xác nhận ở cột phải hoặc kéo chuột trên trang để cắt lại thủ
            công.
          </p>

          {questionPages.length === 0 && (
            <p className="draft-source-warning" role="status">
              Không xác định được vị trí của câu này trong file. Hãy chuyển
              trang để tìm.
            </p>
          )}

          <div
            className="draft-source-stage"
            style={
              pageSize
                ? { aspectRatio: `${pageSize.width} / ${pageSize.height}` }
                : undefined
            }
          >
            <div ref={canvasHostRef} className="draft-source-canvas-host" />

            {pageSize && !loading && (
              <div
                ref={overlayRef}
                className="draft-source-overlay"
                role="presentation"
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={() => {
                  dragStartRef.current = null
                }}
              >
                {highlights.map((rect, index) => (
                  <div
                    key={index}
                    className="draft-source-highlight"
                    style={toPercentStyle(rect, pageSize)}
                  />
                ))}

                {suggestions.map((suggestion) => (
                  <div
                    key={suggestion.id}
                    className={
                      activeSuggestionId === suggestion.id
                        ? 'draft-source-suggestion is-active'
                        : 'draft-source-suggestion'
                    }
                    style={toPercentStyle(suggestion.rect, pageSize)}
                  >
                    <span>{suggestion.label}</span>
                  </div>
                ))}

                {selection && (
                  <div
                    className={
                      answerLines.length > 0
                        ? 'draft-source-selection has-answer'
                        : 'draft-source-selection'
                    }
                    style={toPercentStyle(selection, pageSize)}
                  />
                )}
              </div>
            )}

            {loading && !renderError && (
              <p className="draft-source-loading" role="status">
                Đang hiển thị trang {page}...
              </p>
            )}
          </div>

          {renderError && (
            <p className="status-error" role="alert">
              {renderError}
            </p>
          )}
        </section>

        <aside className="draft-source-sidebar">
          {!loading && suggestions.length > 0 && (
            <div className="draft-source-suggestions-panel">
              <h3>Vùng ảnh đề xuất ({suggestions.length})</h3>
              <p className="draft-source-muted">
                Hệ thống tự gợi ý vùng hình trong phạm vi câu hỏi. Kiểm tra bản
                xem trước rồi xác nhận hoặc kéo chuột trên trang để cắt lại.
              </p>

              <div className="draft-source-suggestion-list">
                {suggestions.map((suggestion) => (
                  <button
                    key={suggestion.id}
                    type="button"
                    aria-pressed={activeSuggestionId === suggestion.id}
                    onClick={() => selectSuggestion(suggestion)}
                  >
                    {suggestion.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {!loading &&
            suggestions.length === 0 &&
            questionPages.includes(page) && (
              <p className="draft-source-muted">
                Không phát hiện vùng hình minh họa rõ ràng ở trang này. Bạn có
                thể kéo chuột trên trang để cắt thủ công.
              </p>
            )}

          <h3>
            {activeSuggestionId ? 'Xem trước vùng đề xuất' : 'Vùng đã chọn'}
          </h3>

          {!selection && !cropping && (
            <p className="draft-source-muted">Chưa chọn vùng nào.</p>
          )}

          {cropping && <p role="status">Đang tạo ảnh xem trước...</p>}

          {previewError && (
            <p className="status-error" role="alert">
              {previewError}
            </p>
          )}

          {preview && (
            <img
              className="draft-source-preview"
              src={preview}
              alt="Xem trước vùng đã chọn"
            />
          )}

          {answerLines.length > 0 && (
            <p className="draft-source-warning" role="alert">
              Vùng chọn có chứa đáp án hoặc lời giải: “{answerLines[0].text}”.
              Ảnh sẽ hiện khi làm bài nên có thể lộ đáp án.
            </p>
          )}

          <div className="draft-source-actions">
            {replaceIndex === null ? (
              <button
                type="button"
                className="draft-source-primary"
                disabled={!preview || cropping || isFull}
                onClick={applyPreview}
              >
                {activeSuggestionId
                  ? `Xác nhận vùng đề xuất (${images.length}/${MAX_IMAGES_PER_QUESTION})`
                  : `Thêm vào câu (${images.length}/${MAX_IMAGES_PER_QUESTION})`}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="draft-source-primary"
                  disabled={!preview || cropping}
                  onClick={applyPreview}
                >
                  Thay ảnh {replaceIndex + 1}
                </button>

                <button type="button" onClick={() => setReplaceIndex(null)}>
                  Hủy thay
                </button>
              </>
            )}

            {selection && (
              <button
                type="button"
                disabled={cropping}
                onClick={() => {
                  resetSelection()
                  setNotice('Kéo chuột trên trang PDF để cắt lại vùng ảnh.')
                }}
              >
                Cắt lại thủ công
              </button>
            )}
          </div>

          {isFull && replaceIndex === null && (
            <p className="draft-source-muted">
              Câu này đã có đủ {MAX_IMAGES_PER_QUESTION} ảnh. Bấm “Thay” ở một
              ảnh bên dưới nếu muốn đổi.
            </p>
          )}

          <h3>
            Ảnh của câu ({images.length}/{MAX_IMAGES_PER_QUESTION})
          </h3>

          {images.length === 0 ? (
            <p className="draft-source-muted">Chưa có ảnh.</p>
          ) : (
            <ul className="draft-source-images">
              {images.map((image, index) => (
                <li
                  key={`${index}-${image.length}`}
                  className={replaceIndex === index ? 'is-replacing' : ''}
                >
                  <img src={image} alt={`Ảnh ${index + 1} của câu ${number}`} />

                  <div>
                    <button
                      type="button"
                      aria-pressed={replaceIndex === index}
                      onClick={() =>
                        setReplaceIndex(replaceIndex === index ? null : index)
                      }
                    >
                      Thay
                    </button>

                    <button
                      type="button"
                      className="draft-source-danger"
                      onClick={() => removeImage(index)}
                    >
                      Xóa
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {replaceIndex !== null && (
            <p className="draft-source-muted">
              Chọn một vùng đề xuất hoặc kéo chuột trên trang rồi bấm “Thay ảnh{' '}
              {replaceIndex + 1}”.
            </p>
          )}

          {notice && (
            <p className="draft-source-notice" role="status">
              {notice}
            </p>
          )}
        </aside>
      </div>
    </dialog>
  )
}
