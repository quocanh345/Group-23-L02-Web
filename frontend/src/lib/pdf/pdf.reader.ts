import { PDF_CONFIG } from './pdf.config'
import { openPdfDocument } from './pdf.document'
import { extractPageText } from './pdf.text'

import type { PdfReadOptions, PdfTextResult } from './pdf.types'

export async function readPdf(
  file: File,
  options: PdfReadOptions = {},
): Promise<PdfTextResult> {
  const {
    columns = PDF_CONFIG.defaultColumns,
    maxCharacters = PDF_CONFIG.maxCharacters,
    onProgress,
    signal,
  } = options

  const { document, loadingTask } = await openPdfDocument(file, signal)

  const pages: string[] = []
  const emptyPages: number[] = []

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

        const pageText = await extractPageText(page, columns)

        signal?.throwIfAborted()

        if (!pageText) {
          emptyPages.push(pageNumber)
        } else {
          const separatorLength = pages.length > 0 ? 2 : 0

          totalLength += pageText.length + separatorLength

          if (totalLength > maxCharacters) {
            throw new Error(
              `Nội dung vượt quá ${maxCharacters.toLocaleString(
                'vi-VN',
              )} ký tự. Vui lòng chia nhỏ tài liệu.`,
            )
          }

          pages.push(pageText)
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

    const text = pages.join('\n\n').trim()

    if (!text) {
      throw new Error(
        'Không tìm thấy văn bản. File có thể là PDF scan hoặc chứa toàn hình ảnh.',
      )
    }

    return {
      text,
      pageCount: document.numPages,
      emptyPages,
    }
  } finally {
    await loadingTask.destroy()
  }
}
