import { PDF_CONFIG } from './pdf.config'
import { openPdfDocument } from './pdf.document'
import { createPdfOcrSession, needsPageOcr } from './pdf.ocr'
import { extractPageText } from './pdf.text'

import type { PdfOcrSession } from './pdf.ocr'
import type {
  PdfOcrErrorPage,
  PdfPageResult,
  PdfReadOptions,
  PdfSourceLine,
  PdfTextResult,
} from './pdf.types'

function formatOcrError(error: unknown): string {
  if (error instanceof Error && error.message.trim()) {
    if (/network|fetch|failed to fetch|load/i.test(error.message)) {
      return 'Không thể tải dữ liệu nhận dạng chữ (kiểm tra kết nối mạng).'
    }

    return error.message
  }

  return 'Không thể nhận dạng chữ trên trang này.'
}

export async function readPdf(
  file: File,
  options: PdfReadOptions = {},
): Promise<PdfTextResult> {
  const {
    columns = 'auto',
    pageColumns = {},
    maxCharacters = PDF_CONFIG.maxCharacters,
    onProgress,
    signal,
  } = options

  const { document, loadingTask } = await openPdfDocument(file, signal)

  const pages: PdfPageResult[] = []
  const emptyPages: number[] = []
  const ocrPages: number[] = []
  const lowConfidencePages: number[] = []
  const ocrErrorPages: PdfOcrErrorPage[] = []
  const sourceLines: PdfSourceLine[] = []

  let totalLength = 0
  let ocrSession: PdfOcrSession | null = null

  try {
    onProgress?.({
      currentPage: 0,
      totalPages: document.numPages,
      percentage: 0,
      stage: 'reading',
    })

    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
      signal?.throwIfAborted()

      const page = await document.getPage(pageNumber)

      try {
        signal?.throwIfAborted()

        const forcedColumns =
          pageColumns[pageNumber] ?? (columns === 'auto' ? undefined : columns)

        let result = await extractPageText(page, forcedColumns)

        signal?.throwIfAborted()

        const ocrCheck = await needsPageOcr(result.lines, page)

        signal?.throwIfAborted()

        if (ocrCheck.needed) {
          if (!ocrSession) {
            ocrSession = createPdfOcrSession()
          }

          try {
            // Thay thế hoàn toàn kết quả của trang scan/chữ lỗi bằng kết quả OCR
            // để không bao giờ chèn trùng chữ trên PDF hỗn hợp.
            result = await ocrSession.recognizePage(
              page,
              forcedColumns,
              signal,
              (status) => {
                if (signal?.aborted) return

                const baseRatio = (pageNumber - 1) / document.numPages
                const pageSlice = 1 / document.numPages
                const subProgress =
                  status.phase === 'loading'
                    ? status.progress * 0.25
                    : 0.25 + status.progress * 0.75

                const percentage = Math.min(
                  99,
                  Math.round((baseRatio + pageSlice * subProgress) * 100),
                )

                onProgress?.({
                  currentPage: pageNumber,
                  totalPages: document.numPages,
                  percentage,
                  stage:
                    status.phase === 'loading'
                      ? 'ocr-loading'
                      : 'ocr-recognizing',
                  detail:
                    status.phase === 'loading'
                      ? 'Đang tải bộ nhận dạng chữ (Việt + Anh)...'
                      : `Đang nhận dạng chữ (OCR) trang ${pageNumber}/${document.numPages}...`,
                })
              },
            )

            ocrPages.push(pageNumber)

            if (result.lowConfidence) {
              lowConfidencePages.push(pageNumber)
            }
          } catch (ocrErr) {
            if (signal?.aborted) {
              throw ocrErr
            }

            const message = formatOcrError(ocrErr)

            ocrErrorPages.push({ page: pageNumber, message })

            // Khởi động lại worker nếu worker cũ bị lỗi, đồng thời giữ nguyên kết quả các trang khác.
            await ocrSession.reset()

            result = {
              ...result,
              lines: [],
              source: 'ocr',
              review: true,
              ocrError: message,
            }
          }
        }

        signal?.throwIfAborted()

        pages.push(result)

        if (result.lines.length === 0 && !result.ocrError) {
          emptyPages.push(pageNumber)
        }

        for (const line of result.lines) {
          const separatorLength = sourceLines.length > 0 ? 1 : 0

          totalLength += line.text.length + separatorLength

          if (totalLength > maxCharacters) {
            throw new Error(
              `Nội dung vượt quá ${maxCharacters.toLocaleString(
                'vi-VN',
              )} ký tự. Vui lòng chia nhỏ tài liệu.`,
            )
          }

          sourceLines.push(line)
        }

        onProgress?.({
          currentPage: pageNumber,
          totalPages: document.numPages,
          percentage: Math.round((pageNumber / document.numPages) * 100),
          stage: 'reading',
        })
      } finally {
        page.cleanup()
      }
    }

    signal?.throwIfAborted()

    const text = sourceLines.map((line) => line.text).join('\n')

    if (!text) {
      if (ocrErrorPages.length > 0) {
        throw new Error(
          `Không thể nhận dạng chữ từ ${document.numPages} trang (${ocrErrorPages[0].message})`,
        )
      }

      throw new Error(
        `Không tìm thấy văn bản trong ${document.numPages} trang (đã thử nhận dạng OCR). ` +
          'Tài liệu có thể quá mờ hoặc chỉ chứa hình vẽ.',
      )
    }

    return {
      text,
      pageCount: document.numPages,
      emptyPages,
      ocrPages,
      lowConfidencePages,
      ocrErrorPages,
      pages,
      sourceLines,
    }
  } finally {
    await ocrSession?.terminate()
    await loadingTask.destroy()
  }
}
