import type { PDFPageProxy } from 'pdfjs-dist'

import { layoutPage } from './pdf.layout'

import type { PdfColumnCount, PdfPageResult, PdfTextItem } from './pdf.types'

export async function extractPageText(
  page: PDFPageProxy,
  columns?: PdfColumnCount,
): Promise<PdfPageResult> {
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

  return layoutPage(items, viewport.width, page.pageNumber, columns)
}
