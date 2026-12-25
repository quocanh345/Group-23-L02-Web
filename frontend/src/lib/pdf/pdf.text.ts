import type { PDFPageProxy } from 'pdfjs-dist'

import { buildPageText } from './pdf.layout'

import type { PdfColumnCount, PdfTextItem } from './pdf.types'

export function normalizePdfText(text: string): string {
  return text
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(/\u00A0/g, ' ')
    .replace(/[\u200B\uFEFF]/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export async function extractPageText(
  page: PDFPageProxy,
  columns: PdfColumnCount,
): Promise<string> {
  const viewport = page.getViewport({
    scale: 1,
  })

  const content = await page.getTextContent()

  const items: PdfTextItem[] = []

  for (const item of content.items) {
    if (!('str' in item)) {
      continue
    }

    if (!item.str.trim()) {
      continue
    }

    const [x, y] = viewport.convertToViewportPoint(
      item.transform[4],
      item.transform[5],
    )

    items.push({
      text: item.str,
      x,
      y,
      width: item.width,
      height: item.height,
    })
  }

  const text = buildPageText(items, viewport.width, columns)

  return normalizePdfText(text)
}
