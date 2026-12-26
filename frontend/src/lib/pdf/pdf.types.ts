import type { PDFDocumentProxy, PDFDocumentLoadingTask } from 'pdfjs-dist'

export type PdfColumnCount = 1 | 2 | 3

export type PdfLayoutMode = 'auto' | PdfColumnCount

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

export interface PdfSourceLine extends PdfTextItem {
  page: number
  column: number
}

export interface PdfPageResult {
  page: number
  count: PdfColumnCount
  review: boolean
  lines: PdfSourceLine[]
}

export interface PdfReadProgress {
  currentPage: number
  totalPages: number
  percentage: number
}

export interface PdfReadOptions {
  columns?: PdfLayoutMode
  pageColumns?: Record<number, PdfColumnCount>
  maxCharacters?: number
  onProgress?: (progress: PdfReadProgress) => void
  signal?: AbortSignal
}

export interface PdfTextResult {
  text: string
  pageCount: number
  emptyPages: number[]
  pages: PdfPageResult[]
  sourceLines: PdfSourceLine[]
}

export interface PdfDocumentHandle {
  document: PDFDocumentProxy
  loadingTask: PDFDocumentLoadingTask
}
