import type { PDFPageProxy } from 'pdfjs-dist'
import type { LoggerMessage, RecognizeResult, Worker } from 'tesseract.js'

import { PDF_CONFIG } from './pdf.config'
import { layoutPage } from './pdf.layout'
import { releaseCanvas, renderPdfPageToCanvas } from './pdf.preview'

import type {
  PdfColumnCount,
  PdfPageResult,
  PdfSourceLine,
  PdfTextItem,
} from './pdf.types'

const OCR_LANGUAGES = ['vie', 'eng']

export interface PdfOcrNeedCheck {
  needed: boolean
  reason?: 'no-text' | 'unusable-text'
}

export interface PdfOcrStatus {
  phase: 'loading' | 'recognizing'
  progress: number
}

export interface PdfOcrSession {
  recognizePage: (
    page: PDFPageProxy,
    forcedColumns: PdfColumnCount | undefined,
    signal?: AbortSignal,
    onStatus?: (status: PdfOcrStatus) => void,
  ) => Promise<PdfPageResult>
  reset: () => Promise<void>
  terminate: () => Promise<void>
}

function getOcrLangPath(): string {
  const custom = import.meta.env.VITE_OCR_LANG_PATH

  if (typeof custom === 'string' && custom.trim()) {
    return custom.trim().replace(/\/+$/, '')
  }

  return PDF_CONFIG.ocrDefaultLangPath
}

function countChars(text: string): {
  nonSpace: number
  readable: number
  corrupt: number
} {
  let nonSpace = 0
  let readable = 0
  let corrupt = 0

  for (const ch of text) {
    if (/\s/.test(ch)) continue

    nonSpace++

    const code = ch.codePointAt(0) ?? 0

    // Ký tự thay thế, Private Use Area (lỗi font CID/TCVN3/VNI) hoặc ký tự điều khiển.
    if (
      code === 0xfffd ||
      (code >= 0xe000 && code <= 0xf8ff) ||
      (code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d)
    ) {
      corrupt++
      continue
    }

    if (/[\p{L}\p{N}]/u.test(ch)) {
      readable++
    }
  }

  return { nonSpace, readable, corrupt }
}

/**
 * Kiểm tra văn bản trích từ lớp text có bị lỗi font / ký tự rác không sử dụng được hay không.
 */
function hasUnusableText(lines: PdfSourceLine[]): boolean {
  if (lines.length === 0) return false

  const combined = lines.map((line) => line.text).join('\n')
  const { nonSpace, readable, corrupt } = countChars(combined)

  if (nonSpace === 0) return true

  // Có tỷ lệ ký tự lỗi mã hóa đáng kể.
  if (corrupt > 0 && corrupt / nonSpace >= 0.05) {
    return true
  }

  // Khi trang có đủ lượng ký tự nhưng phần lớn không phải chữ hay số hợp lệ.
  if (nonSpace >= 10 && readable / nonSpace < 0.45) {
    return true
  }

  return false
}

/**
 * Kiểm tra trang PDF có chứa ảnh bitmap (scan) hay không để tránh kích hoạt OCR
 * nhầm cho trang trắng hoặc trang cuối chỉ có vài chữ ngắn (ví dụ "--- Hết ---").
 */
async function pageHasRasterImage(page: PDFPageProxy): Promise<boolean> {
  try {
    const [pdfjs, operatorList] = await Promise.all([
      import('pdfjs-dist'),
      page.getOperatorList(),
    ])

    const { OPS } = pdfjs

    return operatorList.fnArray.some(
      (fn) =>
        fn === OPS.paintImageXObject ||
        fn === OPS.paintImageMaskXObject ||
        fn === OPS.paintInlineImageXObject ||
        fn === OPS.paintImageXObjectRepeat ||
        fn === OPS.paintImageMaskXObjectRepeat,
    )
  } catch {
    // Nếu không đọc được operator list, cho phép thử OCR để không bỏ sót trang scan.
    return true
  }
}

/**
 * Tự động xác định một trang PDF có cần chạy OCR hay không.
 */
export async function needsPageOcr(
  lines: PdfSourceLine[],
  page: PDFPageProxy,
): Promise<PdfOcrNeedCheck> {
  if (lines.length === 0) {
    const hasImage = await pageHasRasterImage(page)
    return hasImage ? { needed: true, reason: 'no-text' } : { needed: false }
  }

  if (hasUnusableText(lines)) {
    return { needed: true, reason: 'unusable-text' }
  }

  const combined = lines.map((line) => line.text).join('')
  const { nonSpace } = countChars(combined)

  // Trang scan đôi khi vẫn có lớp chữ nhỏ như số trang ("Trang 2") hoặc watermark.
  if (nonSpace < PDF_CONFIG.ocrMinUsableChars) {
    const hasImage = await pageHasRasterImage(page)
    return hasImage
      ? { needed: true, reason: 'unusable-text' }
      : { needed: false }
  }

  return { needed: false }
}

function raceWithAbort<T>(
  promise: Promise<T>,
  signal: AbortSignal | undefined,
  onAbort: () => void,
): Promise<T> {
  if (!signal) return promise

  signal.throwIfAborted()

  return new Promise<T>((resolve, reject) => {
    const handleAbort = () => {
      onAbort()
      reject(signal.reason ?? new DOMException('Aborted', 'AbortError'))
    }

    signal.addEventListener('abort', handleAbort, { once: true })

    promise.then(
      (value) => {
        signal.removeEventListener('abort', handleAbort)
        resolve(value)
      },
      (error: unknown) => {
        signal.removeEventListener('abort', handleAbort)
        reject(error)
      },
    )
  })
}

function extractItemsAndConfidence(
  result: RecognizeResult,
  scale: number,
): { items: PdfTextItem[]; confidence: number } {
  const items: PdfTextItem[] = []
  let weightedConfidence = 0
  let totalWeight = 0

  for (const block of result.data.blocks ?? []) {
    for (const paragraph of block.paragraphs) {
      for (const line of paragraph.lines) {
        const lineHeight = Math.max(1, (line.bbox.y1 - line.bbox.y0) / scale)
        // Dùng chung đường đáy của cả dòng để groupIntoLines() trong pdf.layout.ts
        // không tách nhầm các từ có ký tự thấp/cao khác nhau (g, p, y, ạ).
        const lineBottomY = line.bbox.y1 / scale

        const validWords = line.words.filter((word) => word.text.trim() !== '')

        if (validWords.length > 0) {
          for (const word of validWords) {
            const text = word.text.trim()
            const width = Math.max(1, (word.bbox.x1 - word.bbox.x0) / scale)

            items.push({
              text,
              x: word.bbox.x0 / scale,
              y: lineBottomY,
              width,
              height: lineHeight,
            })

            const weight = text.length
            weightedConfidence += word.confidence * weight
            totalWeight += weight
          }
        } else if (line.text.trim()) {
          const text = line.text.trim()

          items.push({
            text,
            x: line.bbox.x0 / scale,
            y: lineBottomY,
            width: Math.max(1, (line.bbox.x1 - line.bbox.x0) / scale),
            height: lineHeight,
          })

          const weight = text.length
          weightedConfidence += line.confidence * weight
          totalWeight += weight
        }
      }
    }
  }

  const confidence =
    totalWeight > 0
      ? Math.round(weightedConfidence / totalWeight)
      : Math.round(result.data.confidence ?? 0)

  return { items, confidence }
}

/**
 * Tạo phiên OCR dùng chung một Web Worker cho cả lượt đọc file PDF.
 * Thư viện tesseract.js và dữ liệu ngôn ngữ vie+eng chỉ được tải ở lần gọi recognizePage đầu tiên.
 */
export function createPdfOcrSession(): PdfOcrSession {
  let worker: Worker | null = null
  let activeStatusCallback: ((status: PdfOcrStatus) => void) | null = null

  async function terminate(): Promise<void> {
    const current = worker
    worker = null
    activeStatusCallback = null

    if (!current) return

    try {
      await current.terminate()
    } catch {
      // Bỏ qua lỗi khi worker đã đóng hoặc đang dừng do hủy.
    }
  }

  async function ensureWorker(
    signal: AbortSignal | undefined,
    onStatus?: (status: PdfOcrStatus) => void,
  ): Promise<Worker> {
    if (worker) return worker

    signal?.throwIfAborted()

    onStatus?.({ phase: 'loading', progress: 0 })

    const tesseractModule = await raceWithAbort(
      import('tesseract.js'),
      signal,
      () => {
        void terminate()
      },
    )

    // Vite production (Rolldown) đóng gói module CommonJS tesseract.js dưới `default`,
    // còn dev server có thể gắn trực tiếp lên namespace. Hỗ trợ cả hai.
    const tesseract =
      'createWorker' in tesseractModule &&
      typeof tesseractModule.createWorker === 'function'
        ? tesseractModule
        : ((
            tesseractModule as unknown as {
              default?: typeof tesseractModule
            }
          ).default ?? tesseractModule)

    const { createWorker, OEM } = tesseract

    signal?.throwIfAborted()

    const handleLogger = (message: LoggerMessage) => {
      const progress = Math.max(0, Math.min(1, message.progress ?? 0))

      if (message.status === 'recognizing text') {
        activeStatusCallback?.({ phase: 'recognizing', progress })
      } else {
        activeStatusCallback?.({ phase: 'loading', progress })
      }
    }

    activeStatusCallback = onStatus ?? null

    const created = await raceWithAbort(
      createWorker(OCR_LANGUAGES, OEM.LSTM_ONLY, {
        langPath: getOcrLangPath(),
        logger: handleLogger,
      }),
      signal,
      () => {
        void terminate()
      },
    )

    if (signal?.aborted) {
      await created.terminate().catch(() => undefined)
      signal.throwIfAborted()
    }

    worker = created
    return created
  }

  async function recognizePage(
    page: PDFPageProxy,
    forcedColumns: PdfColumnCount | undefined,
    signal?: AbortSignal,
    onStatus?: (status: PdfOcrStatus) => void,
  ): Promise<PdfPageResult> {
    signal?.throwIfAborted()

    const activeWorker = await ensureWorker(signal, onStatus)

    signal?.throwIfAborted()

    // Tái sử dụng bộ render từ #193; caller (pdf.reader.ts) tự gọi page.cleanup().
    const rendered = await renderPdfPageToCanvas(page, signal, {
      maxScale: PDF_CONFIG.ocrRenderScale,
      maxPixels: PDF_CONFIG.ocrMaxRenderPixels,
      cleanup: false,
    })

    try {
      signal?.throwIfAborted()

      activeStatusCallback = onStatus ?? null
      onStatus?.({ phase: 'recognizing', progress: 0 })

      const result = await raceWithAbort(
        activeWorker.recognize(rendered.canvas, {}, { blocks: true }),
        signal,
        () => {
          void terminate()
        },
      )

      signal?.throwIfAborted()

      const { items, confidence } = extractItemsAndConfidence(
        result,
        rendered.scale,
      )

      const laidOut = layoutPage(
        items,
        rendered.width,
        page.pageNumber,
        forcedColumns,
        'ocr',
      )

      const lowConfidence =
        laidOut.lines.length > 0 &&
        (confidence < PDF_CONFIG.ocrLowConfidenceThreshold ||
          hasUnusableText(laidOut.lines))

      return {
        ...laidOut,
        source: 'ocr',
        ocrConfidence: confidence,
        lowConfidence,
        review: laidOut.review || lowConfidence,
      }
    } finally {
      activeStatusCallback = null
      releaseCanvas(rendered.canvas)
    }
  }

  return {
    recognizePage,
    reset: terminate,
    terminate,
  }
}
