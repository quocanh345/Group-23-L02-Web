import { readPdf } from './pdf/pdf.reader'

import type { PdfReadOptions, PdfTextResult } from './pdf/pdf.types'

export type { PdfTextResult } from './pdf/pdf.types'

export async function extractPdfText(
  file: File,
  maxCharacters = 50000,
  options: Omit<PdfReadOptions, 'maxCharacters'> = {},
): Promise<PdfTextResult> {
  return readPdf(file, {
    ...options,
    maxCharacters,
  })
}
