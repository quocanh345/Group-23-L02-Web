import { PDF_CONFIG } from './pdf.config'
import { openPdfDocument } from './pdf.document'
import { extractPageText } from './pdf.text'

import type {
  PdfPageResult,
  PdfReadOptions,
  PdfSourceLine,
  PdfTextResult,
} from './pdf.types'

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
  const sourceLines: PdfSourceLine[] = []

  let totalLength = 0

  try {
    onProgress?.({
      currentPage: 0,
      totalPages: document.numPages,
      percentage: 0,
    })

    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
      signal?.throwIfAborted()

      const page = await document.getPage(pageNumber)

      try {
        signal?.throwIfAborted()

        const forcedColumns =
          pageColumns[pageNumber] ?? (columns === 'auto' ? undefined : columns)

        const result = await extractPageText(page, forcedColumns)

        signal?.throwIfAborted()

        pages.push(result)

        if (result.lines.length === 0) {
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
        })
      } finally {
        page.cleanup()
      }
    }

    signal?.throwIfAborted()

    const text = sourceLines.map((line) => line.text).join('\n')

    if (!text) {
      throw new Error(
        `Không tìm thấy văn bản trong ${document.numPages} trang. ` +
          'File có thể là PDF scan hoặc chỉ chứa hình ảnh.',
      )
    }

    return {
      text,
      pageCount: document.numPages,
      emptyPages,
      pages,
      sourceLines,
    }
  } finally {
    await loadingTask.destroy()
  }
}
