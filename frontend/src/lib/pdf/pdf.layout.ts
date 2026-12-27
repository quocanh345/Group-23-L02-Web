import { PDF_CONFIG } from './pdf.config'

import type { PdfColumn, PdfColumnCount, PdfTextItem } from './pdf.types'

export function detectColumns(
  items: PdfTextItem[],
  pageWidth: number,
  columnCount: PdfColumnCount,
): PdfColumn[] {
  if (columnCount === 1) {
    return [
      {
        startX: 0,
        endX: pageWidth,
      },
    ]
  }

  const columnWidth = pageWidth / columnCount

  const boundaries: number[] = [0]

  for (let i = 1; i < columnCount; i++) {
    const expectedX = columnWidth * i

    const searchRange = columnWidth * 0.2

    const startX = Math.floor(expectedX - searchRange)
    const endX = Math.ceil(expectedX + searchRange)

    let bestX = expectedX
    let bestScore = Infinity

    for (let x = startX; x <= endX; x++) {
      let overlapCount = 0

      for (const item of items) {
        const itemStart = item.x
        const itemEnd = item.x + item.width

        if (itemStart < x && itemEnd > x) {
          overlapCount++
        }
      }

      const distance = Math.abs(x - expectedX)

      const score = overlapCount + distance * 0.01

      if (score < bestScore) {
        bestScore = score
        bestX = x
      }
    }

    boundaries.push(bestX)
  }

  boundaries.push(pageWidth)

  return boundaries.slice(0, -1).map((startX, index) => ({
    startX,
    endX: boundaries[index + 1],
  }))
}

export function groupIntoLines(items: PdfTextItem[]): PdfTextItem[][] {
  const sortedItems = [...items].sort((a, b) => a.y - b.y)

  const lines: PdfTextItem[][] = []

  for (const item of sortedItems) {
    const lastLine = lines.at(-1)

    if (
      lastLine &&
      Math.abs(lastLine[0].y - item.y) <= PDF_CONFIG.lineTolerance
    ) {
      lastLine.push(item)
    } else {
      lines.push([item])
    }
  }

  for (const line of lines) {
    line.sort((a, b) => a.x - b.x)
  }

  return lines
}

function buildLineText(line: PdfTextItem[]): string {
  let result = ''

  for (let i = 0; i < line.length; i++) {
    const current = line[i]

    const previous = line[i - 1]

    if (previous) {
      const previousEndX = previous.x + previous.width

      const gap = current.x - previousEndX

      if (
        gap > PDF_CONFIG.wordGap &&
        !/\s$/.test(result) &&
        !/^\s/.test(current.text)
      ) {
        result += ' '
      }
    }

    result += current.text
  }

  return result.trim()
}

export function buildPageText(
  items: PdfTextItem[],
  pageWidth: number,
  columnCount: PdfColumnCount,
): string {
  const columns = detectColumns(items, pageWidth, columnCount)

  const columnTexts: string[] = []

  for (const [index, column] of columns.entries()) {
    const columnItems = items.filter((item) => {
      const centerX = item.x + item.width / 2

      const isLastColumn = index === columns.length - 1

      const afterStart = index === 0 || centerX >= column.startX

      const beforeEnd = isLastColumn || centerX < column.endX

      return afterStart && beforeEnd
    })

    const lines = groupIntoLines(columnItems)

    const text = lines.map(buildLineText).filter(Boolean).join('\n')

    if (text.trim()) {
      columnTexts.push(text)
    }
  }

  return columnTexts.join('\n\n').trim()
}
