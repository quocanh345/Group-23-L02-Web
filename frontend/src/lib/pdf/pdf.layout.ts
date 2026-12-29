import { PDF_CONFIG } from './pdf.config'

import type {
  PdfColumn,
  PdfColumnCount,
  PdfPageResult,
  PdfPageSource,
  PdfTextItem,
} from './pdf.types'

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

export function normalizePdfText(text: string): string {
  return text
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(/\u00A0/g, ' ')
    .replace(/[\u200B\uFEFF]/g, '')
    .replace(/[ \t]+/g, ' ')
    .trim()
}

export function layoutPage(
  items: PdfTextItem[],
  width: number,
  page: number,
  forced?: PdfColumnCount,
  source: PdfPageSource = 'text',
): PdfPageResult {
  const rows = groupIntoLines(items)

  function split(count: PdfColumnCount) {
    const columns = detectColumns(items, width, count)

    return columns.map(({ startX, endX }, index) =>
      groupIntoLines(
        items.filter((item) => {
          const x = item.x + item.width / 2

          return (
            (index === 0 || x >= startX) && (index === count - 1 || x < endX)
          )
        }),
      ),
    )
  }

  let count: PdfColumnCount = forced ?? 1

  let review = !forced && rows.length < 4

  if (!forced) {
    for (const n of [3, 2] as const) {
      const cols = split(n)

      const cuts = detectColumns(items, width, n).slice(1)

      // Đếm số dòng có khoảng trắng tại vị trí chia cột.
      const spaces = cuts.map(
        ({ startX: x }) =>
          rows.filter((row) =>
            row.some((item, index) => {
              if (index === 0) return false

              const previous = row[index - 1]
              const previousEnd = previous.x + previous.width

              return (
                previousEnd <= x &&
                item.x >= x &&
                item.x - previousEnd >= width * 0.025
              )
            }),
          ).length,
      )

      // Kiểm tra đường chia cột có cắt ngang nhiều chữ không.
      const clear = cuts.every(
        ({ startX: x }) =>
          items.filter((item) => item.x < x && item.x + item.width > x)
            .length <=
          rows.length * 0.08,
      )

      if (!clear || cols.some((col) => col.length < 2)) {
        continue
      }

      // Mỗi cột có ít nhất một dấu hiệu bắt đầu câu hỏi.
      const anchored = cols.every((col) =>
        col.some((row) =>
          /^(?:(?:Câu|Question)\s*\d+|\d+[.)])/i.test(buildLineText(row)),
        ),
      )

      const parallel = spaces.every(
        (value) => value >= Math.max(2, rows.length * 0.25),
      )

      if (parallel || anchored) {
        review = true
      }

      if (anchored && (parallel || cols.every((col) => col.length >= 3))) {
        count = n
        review = !parallel
        break
      }
    }
  }

  const lines = split(count).flatMap((column, index) =>
    column.flatMap((row) => {
      const x = Math.min(...row.map((item) => item.x))

      const y = Math.min(...row.map((item) => item.y - item.height))

      const lineWidth = Math.max(...row.map((item) => item.x + item.width)) - x

      const lineHeight = Math.max(...row.map((item) => item.y)) - y

      return buildLineText(row)
        .split(/[\r\n\f]+/)
        .map(normalizePdfText)
        .filter(Boolean)
        .map((text) => ({
          page,
          column: index + 1,
          x,
          y,
          width: lineWidth,
          height: lineHeight,
          text,
        }))
    }),
  )

  return {
    page,
    count,
    review,
    lines,
    source,
  }
}
