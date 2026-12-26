import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

import { PDF_CONFIG } from './pdf.config'

import type { PdfDocumentHandle } from './pdf.types'

function validatePdfFile(file: File): void {
  if (!file.name.toLowerCase().endsWith('.pdf')) {
    throw new Error('Vui lòng chọn file PDF.')
  }

  if (file.size === 0) {
    throw new Error('File PDF không có dữ liệu.')
  }

  if (file.size > PDF_CONFIG.maxFileSize) {
    throw new Error('File PDF không được vượt quá 10 MB.')
  }
}

export async function openPdfDocument(
  file: File,
  signal?: AbortSignal,
): Promise<PdfDocumentHandle> {
  validatePdfFile(file)

  signal?.throwIfAborted()

  const pdfjs = await import('pdfjs-dist')

  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

  const buffer = await file.arrayBuffer()

  signal?.throwIfAborted()

  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(buffer),
  })

  try {
    const document = await loadingTask.promise

    signal?.throwIfAborted()

    if (document.numPages > PDF_CONFIG.maxPages) {
      throw new Error(`Chỉ hỗ trợ PDF tối đa ${PDF_CONFIG.maxPages} trang.`)
    }

    return {
      document,
      loadingTask,
    }
  } catch (error) {
    await loadingTask.destroy()

    if (error instanceof Error) {
      if (error.name === 'PasswordException') {
        throw new Error('File PDF đang được bảo vệ bằng mật khẩu.')
      }

      if (error.name === 'InvalidPDFException') {
        throw new Error('File PDF bị hỏng hoặc không hợp lệ.')
      }

      throw error
    }

    throw new Error('Không thể mở file PDF.')
  }
}
