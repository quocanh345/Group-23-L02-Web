import type { PDFDocumentLoadingTask, PDFDocumentProxy } from 'pdfjs-dist'

export type PdfColumnCount = 1 | 2 | 3

export type PdfLayoutMode = 'auto' | PdfColumnCount

export type PdfPageSource = 'text' | 'ocr'

export type PdfReadStage = 'reading' | 'ocr-loading' | 'ocr-recognizing'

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
  source: PdfPageSource
  ocrConfidence?: number
  lowConfidence?: boolean
  ocrError?: string
}

export interface PdfOcrErrorPage {
  page: number
  message: string
}

export interface PdfReadProgress {
  currentPage: number
  totalPages: number
  percentage: number
  stage?: PdfReadStage
  detail?: string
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
  ocrPages: number[]
  lowConfidencePages: number[]
  ocrErrorPages: PdfOcrErrorPage[]
  pages: PdfPageResult[]
  sourceLines: PdfSourceLine[]
}

export interface PdfDocumentHandle {
  document: PDFDocumentProxy
  loadingTask: PDFDocumentLoadingTask
}
