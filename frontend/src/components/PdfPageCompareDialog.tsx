import { useEffect, useRef, useState } from 'react'

import { releaseCanvas } from '../lib/pdf/pdf.preview'
import type { PdfPreviewSource } from '../lib/pdf/pdf.preview'
import type { PdfPageResult } from '../lib/pdf/pdf.types'

import './PdfPageCompareDialog.css'

interface PdfPageCompareDialogProps {
  source: PdfPreviewSource
  initialPage: number
  pages: PdfPageResult[]
  onClose: () => void
}

export default function PdfPageCompareDialog({
  source,
  initialPage,
  pages,
  onClose,
}: PdfPageCompareDialogProps) {
  const [page, setPage] = useState(initialPage)
  const [pageCount, setPageCount] = useState<number | null>(
    pages.length > 0 ? pages.length : null,
  )
  const [loading, setLoading] = useState(true)
  const [renderError, setRenderError] = useState('')

  const dialogRef = useRef<HTMLDialogElement>(null)
  const canvasHostRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  const pageMeta = pages.find((item) => item.page === page)

  useEffect(() => {
    const dialog = dialogRef.current

    if (dialog && !dialog.open) dialog.showModal()

    return () => {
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
        // Lỗi mở file sẽ được báo khi render trang.
      })

    return () => {
      active = false
    }
  }, [source])

  useEffect(() => {
    const controller = new AbortController()

    source
      .renderPage(page, controller.signal)
      .then((rendered) => {
        if (controller.signal.aborted) {
          releaseCanvas(rendered.canvas)
          return
        }

        releaseCanvas(canvasRef.current)
        rendered.canvas.className = 'pdf-compare-canvas'
        rendered.canvas.setAttribute('aria-label', `Ảnh trang gốc ${page}`)

        canvasRef.current = rendered.canvas
        canvasHostRef.current?.replaceChildren(rendered.canvas)
        setLoading(false)
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return

        setRenderError(
          err instanceof Error ? err.message : 'Không thể hiển thị trang PDF.',
        )
        setLoading(false)
      })

    return () => controller.abort()
  }, [source, page])

  function goToPage(next: number) {
    if (next === page || next < 1 || (pageCount !== null && next > pageCount)) {
      return
    }

    setRenderError('')
    setLoading(true)
    setPage(next)
  }

  function closePreview() {
    // Đóng dialog trước khi tháo khỏi DOM để trình duyệt trả focus về nút mở.
    dialogRef.current?.close()
    onClose()
  }

  return (
    <dialog
      ref={dialogRef}
      className="pdf-compare-dialog"
      aria-labelledby="pdf-compare-title"
      onCancel={(event) => {
        event.preventDefault()
        closePreview()
      }}
    >
      <header className="pdf-compare-header">
        <div>
          <h2 id="pdf-compare-title">Đối chiếu trang gốc · Trang {page}</h2>
          <p className="pdf-compare-subtitle">
            {pageMeta?.ocrError
              ? `Trang này gặp lỗi OCR: ${pageMeta.ocrError}`
              : pageMeta?.lowConfidence
                ? `Độ tin cậy OCR thấp (${pageMeta.ocrConfidence ?? 0}%). Hãy đối chiếu nội dung gốc để bổ sung hoặc sửa câu hỏi.`
                : pageMeta?.source === 'ocr'
                  ? `Đã nhận dạng OCR (${pageMeta.ocrConfidence ?? 0}%).`
                  : 'Trang có lớp văn bản gốc.'}
          </p>
        </div>

        <button
          type="button"
          className="pdf-compare-close"
          onClick={closePreview}
        >
          Đóng
        </button>
      </header>

      <div className="pdf-compare-body">
        <section className="pdf-compare-viewer" aria-label="Trang PDF gốc">
          <nav className="pdf-compare-nav" aria-label="Chuyển trang">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => goToPage(page - 1)}
            >
              ‹ Trang trước
            </button>

            <span aria-live="polite">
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
          </nav>

          <div className="pdf-compare-stage">
            <div
              ref={canvasHostRef}
              className="pdf-compare-canvas-host"
              hidden={loading || !!renderError}
            />
            {loading && !renderError && (
              <p className="pdf-compare-status" role="status">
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

        <aside
          className="pdf-compare-text"
          aria-label="Văn bản đã đọc từ trang"
        >
          <h3>Văn bản nhận dạng được ({pageMeta?.lines.length ?? 0} dòng)</h3>

          {pageMeta && pageMeta.lines.length > 0 ? (
            <pre>
              {pageMeta.lines
                .map((line) => `[Cột ${line.column}] ${line.text}`)
                .join('\n')}
            </pre>
          ) : (
            <p className="pdf-compare-empty">
              Không trích xuất được dòng văn bản nào ở trang này. Bạn có thể đọc
              trực tiếp từ ảnh trang gốc bên trái để bổ sung câu hỏi.
            </p>
          )}
        </aside>
      </div>
    </dialog>
  )
}
