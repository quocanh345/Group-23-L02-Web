import type { PDFDocumentProxy, PDFPageProxy, RenderTask } from 'pdfjs-dist'

import { openPdfDocument } from './pdf.document'

import type { PdfDocumentHandle } from './pdf.types'

// Đủ nét để cắt hình minh họa và OCR mà không tốn quá nhiều bộ nhớ (trang A4 khoảng 1190 × 1684).
const MAX_RENDER_SCALE = 2

const MAX_RENDER_PIXELS = 4_000_000

export interface RenderPdfPageOptions {
  maxScale?: number
  maxPixels?: number
  /** Mặc định true: tự gọi page.cleanup() sau khi vẽ xong. Truyền false nếu caller tự cleanup. */
  cleanup?: boolean
}

export interface RenderedPdfPage {
  canvas: HTMLCanvasElement
  /** Kích thước trang ở tỉ lệ 1, cùng hệ tọa độ với PdfSourceLine. */
  width: number
  height: number
  /** Điểm ảnh trên canvas = tọa độ trang × scale. */
  scale: number
}

export interface PdfPreviewSource {
  readonly file: File
  getPageCount: () => Promise<number>
  renderPage: (
    pageNumber: number,
    signal: AbortSignal,
  ) => Promise<RenderedPdfPage>
  destroy: () => Promise<void>
}

export function releaseCanvas(canvas: HTMLCanvasElement | null | undefined) {
  if (!canvas) return

  // Thu nhỏ về 0 để trình duyệt trả lại bộ nhớ của canvas ngay.
  canvas.width = 0
  canvas.height = 0
}

/**
 * Vẽ một PDFPageProxy lên canvas dùng chung cho xem trước/cắt ảnh (#193) và OCR (#195).
 */
export async function renderPdfPageToCanvas(
  page: PDFPageProxy,
  signal?: AbortSignal,
  options: RenderPdfPageOptions = {},
): Promise<RenderedPdfPage> {
  const {
    maxScale = MAX_RENDER_SCALE,
    maxPixels = MAX_RENDER_PIXELS,
    cleanup = true,
  } = options

  const canvas = document.createElement('canvas')

  let task: RenderTask | null = null

  const cancel = () => task?.cancel()

  signal?.addEventListener('abort', cancel)

  try {
    signal?.throwIfAborted()

    const base = page.getViewport({ scale: 1 })

    const scale = Math.min(
      maxScale,
      Math.sqrt(maxPixels / (base.width * base.height)),
    )

    const viewport = page.getViewport({ scale })

    canvas.width = Math.floor(viewport.width)
    canvas.height = Math.floor(viewport.height)

    task = page.render({ canvas, viewport })

    await task.promise

    signal?.throwIfAborted()

    return {
      canvas,
      width: base.width,
      height: base.height,
      scale,
    }
  } catch (error) {
    releaseCanvas(canvas)
    throw error
  } finally {
    signal?.removeEventListener('abort', cancel)

    if (cleanup) {
      page.cleanup()
    }
  }
}

// Giữ file PDF trong phiên nhập để mở lại trang gốc của từng câu.
// Tài liệu chỉ được mở khi cần, mỗi lần vẽ một trang, và phải gọi destroy()
// khi đổi file hoặc rời form nhập.
export function createPdfPreviewSource(file: File): PdfPreviewSource {
  let handle: Promise<PdfDocumentHandle> | null = null
  let destroyed = false

  function open(): Promise<PDFDocumentProxy> {
    if (destroyed) {
      return Promise.reject(new Error('Tài liệu PDF đã được đóng.'))
    }

    if (!handle) {
      const opening = openPdfDocument(file)

      handle = opening

      // Mở lỗi thì lần sau thử mở lại.
      opening.catch(() => {
        if (handle === opening) handle = null
      })
    }

    return handle.then((value) => value.document)
  }

  async function renderPage(
    pageNumber: number,
    signal: AbortSignal,
  ): Promise<RenderedPdfPage> {
    const pdf = await open()

    signal.throwIfAborted()

    if (pageNumber < 1 || pageNumber > pdf.numPages) {
      throw new Error('Trang này không có trong file PDF.')
    }

    const page = await pdf.getPage(pageNumber)

    return renderPdfPageToCanvas(page, signal)
  }

  async function destroy() {
    destroyed = true

    const current = handle

    handle = null

    if (!current) return

    try {
      await (await current).loadingTask.destroy()
    } catch {
      // Tài liệu mở lỗi thì không còn gì để đóng.
    }
  }

  return {
    file,
    getPageCount: async () => (await open()).numPages,
    renderPage,
    destroy,
  }
}
