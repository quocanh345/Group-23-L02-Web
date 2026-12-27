import type { PDFDocumentProxy, PDFDocumentLoadingTask } from 'pdfjs-dist'

export type PdfColumnCount = 1 | 2 | 3

export interface PdfTextItem {
  text: string
  x: number
  y: number
  width: number
  height: number
}

export interface PdfColumn {
  startX: number
  endX: number
}

export interface PdfReadProgress {
  currentPage: number
  totalPages: number
  percentage: number
}

export interface PdfReadOptions {
  columns?: PdfColumnCount

  maxCharacters?: number

  onProgress?: (progress: PdfReadProgress) => void

  signal?: AbortSignal
}

export interface PdfTextResult {
  text: string
  pageCount: number
  emptyPages: number[]
}

export interface PdfDocumentHandle {
  document: PDFDocumentProxy
  loadingTask: PDFDocumentLoadingTask
}
