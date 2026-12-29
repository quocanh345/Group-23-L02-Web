import {
  cropCanvasToWebp,
  findAnswerLines,
  isAnswerLine,
  normalizeRect,
} from './pdf.crop'
import type { PdfRect } from './pdf.crop'
import { releaseCanvas } from './pdf.preview'
import type { PdfPreviewSource } from './pdf.preview'
import type { PdfSourceLine } from './pdf.types'

export interface PdfImageSuggestion {
  id: string
  label: string
  rect: PdfRect
}

export interface DetectQuestionImageRegionsParams {
  canvas: HTMLCanvasElement
  pageSize: { width: number; height: number; scale: number }
  page: number
  draftLines: PdfSourceLine[]
  documentLines: PdfSourceLine[]
  maxSuggestions?: number
}

interface SearchZone {
  x: number
  y: number
  width: number
  height: number
}

interface GraphicComponent {
  x: number
  y: number
  width: number
  height: number
  inkCells: number
}

// Kích thước mỗi ô lưới theo đơn vị tọa độ trang (pt). 4pt giúp lưới gọn và chạy < 15ms.
const CELL_SIZE = 4

// Ngưỡng nhận diện điểm mực (bỏ qua nền trắng/rất nhạt).
const INK_THRESHOLD = 236

// Đệm khi che dòng chữ để tránh viền khử răng cưa (anti-aliasing) tạo nhiễu.
const TEXT_MASK_PAD_X = 2.5
const TEXT_MASK_PAD_Y = 2

// Khoảng cách tối đa (pt) để gộp các nét vẽ thuộc cùng một sơ đồ/công thức.
const MERGE_GAP = 14

// Kích thước tối thiểu (pt) của một vùng ảnh minh họa hợp lệ.
const MIN_REGION_WIDTH = 28
const MIN_REGION_HEIGHT = 24
const MIN_INK_CELLS = 10

// Khoảng đệm mở rộng quanh khung hình phát hiện được để không cắt sát mép nét vẽ.
const SUGGESTION_PADDING = 6

const DEFAULT_MAX_SUGGESTIONS = 3

function lineIdentity(line: PdfSourceLine): string {
  return `${line.page}:${line.column}:${Math.round(line.x * 10)}:${Math.round(line.y * 10)}:${line.text}`
}

function rectsOverlap(a: PdfRect, b: PdfRect): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  )
}

function intersectionArea(a: PdfRect, b: PdfRect): number {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
  return w > 0 && h > 0 ? w * h : 0
}

function mergeRects(a: PdfRect, b: PdfRect): PdfRect {
  const x = Math.min(a.x, b.x)
  const y = Math.min(a.y, b.y)
  return {
    x,
    y,
    width: Math.max(a.x + a.width, b.x + b.width) - x,
    height: Math.max(a.y + a.height, b.y + b.height) - y,
  }
}

function gapBetweenRects(a: PdfRect, b: PdfRect): { dx: number; dy: number } {
  const dx = Math.max(
    0,
    Math.max(a.x, b.x) - Math.min(a.x + a.width, b.x + b.width),
  )
  const dy = Math.max(
    0,
    Math.max(a.y, b.y) - Math.min(a.y + a.height, b.y + b.height),
  )
  return { dx, dy }
}

function clampRectToZone(rect: PdfRect, zone: SearchZone): PdfRect {
  const x1 = Math.max(zone.x, rect.x)
  const y1 = Math.max(zone.y, rect.y)
  const x2 = Math.min(zone.x + zone.width, rect.x + rect.width)
  const y2 = Math.min(zone.y + zone.height, rect.y + rect.height)
  return {
    x: x1,
    y: y1,
    width: Math.max(0, x2 - x1),
    height: Math.max(0, y2 - y1),
  }
}

/**
 * Xác định các vùng tìm kiếm an toàn của câu hỏi trên trang `page`:
 * - Ngang: bị chặn tại điểm giữa khe cột với cột bên trái/phải để không lấn sang câu ở cột cạnh.
 * - Dọc: bắt đầu từ đầu câu hỏi, dừng ngay trước dòng đáp án hoặc dòng đầu của câu kế tiếp cùng cột.
 */
function buildQuestionSearchZones(
  draftLines: PdfSourceLine[],
  documentLines: PdfSourceLine[],
  page: number,
  bounds: { width: number; height: number },
): SearchZone[] {
  const pageDraftLines = draftLines.filter((line) => line.page === page)
  if (pageDraftLines.length === 0) return []

  const pageLines = documentLines.filter((line) => line.page === page)
  const draftLineIds = new Set(pageDraftLines.map(lineIdentity))

  const columns = [...new Set(pageDraftLines.map((line) => line.column))].sort(
    (a, b) => a - b,
  )

  const zones: SearchZone[] = []

  for (const column of columns) {
    const qLines = pageDraftLines.filter((line) => line.column === column)
    const nonAnswerQLines = qLines.filter((line) => !isAnswerLine(line.text))
    const anchorLines = nonAnswerQLines.length > 0 ? nonAnswerQLines : qLines

    const colLines = pageLines.filter((line) => line.column === column)
    const leftColLines = pageLines.filter((line) => line.column === column - 1)
    const rightColLines = pageLines.filter((line) => line.column === column + 1)

    const qMinX = Math.min(...anchorLines.map((line) => line.x))
    const qMaxX = Math.max(...anchorLines.map((line) => line.x + line.width))

    const colMinX =
      colLines.length > 0
        ? Math.min(qMinX, ...colLines.map((line) => line.x))
        : qMinX
    const colMaxX =
      colLines.length > 0
        ? Math.max(qMaxX, ...colLines.map((line) => line.x + line.width))
        : qMaxX

    let zoneLeft: number
    if (leftColLines.length > 0) {
      const leftMaxX = Math.max(
        ...leftColLines.map((line) => line.x + line.width),
      )
      zoneLeft = Math.min(qMinX, Math.max(0, (leftMaxX + colMinX) / 2))
    } else {
      zoneLeft = Math.max(0, colMinX - 24)
    }

    let zoneRight: number
    if (rightColLines.length > 0) {
      const rightMinX = Math.min(...rightColLines.map((line) => line.x))
      zoneRight = Math.max(
        qMaxX,
        Math.min(bounds.width, (colMaxX + rightMinX) / 2),
      )
    } else {
      zoneRight = Math.min(
        bounds.width,
        Math.max(colMaxX + 24, bounds.width * 0.96),
      )
    }

    const qTop = Math.min(...anchorLines.map((line) => line.y))
    const qBottom = Math.max(...anchorLines.map((line) => line.y + line.height))

    // Tìm ranh giới dưới: dòng đáp án (nếu nằm trong hoặc dưới câu) hoặc dòng đầu của câu kế tiếp
    let nextBoundaryY: number | null = null

    for (const line of colLines) {
      const isOwnLine = draftLineIds.has(lineIdentity(line))
      const isAnswerBoundary = isAnswerLine(line.text) && line.y >= qTop
      const isNextContentBoundary = !isOwnLine && line.y >= qBottom - 2

      if (isAnswerBoundary || isNextContentBoundary) {
        if (nextBoundaryY === null || line.y < nextBoundaryY) {
          nextBoundaryY = line.y
        }
      }
    }

    const zoneTop = Math.max(0, qTop - 4)
    const zoneBottom =
      nextBoundaryY !== null
        ? Math.min(bounds.height, nextBoundaryY - 3)
        : Math.min(
            bounds.height - 16,
            qBottom + Math.min(bounds.height * 0.42, 320),
          )

    const width = zoneRight - zoneLeft
    const height = zoneBottom - zoneTop

    if (width >= MIN_REGION_WIDTH && height >= MIN_REGION_HEIGHT) {
      zones.push({
        x: zoneLeft,
        y: zoneTop,
        width,
        height,
      })
    }
  }

  return zones
}

function coversLongTextLine(rect: PdfRect, lines: PdfSourceLine[]): boolean {
  return lines.some((line) => {
    if (line.text.trim().length < 16) return false
    const area = intersectionArea(rect, line)
    const lineArea = Math.max(1, line.width * line.height)
    return area / lineArea > 0.35
  })
}

function detectComponentsInZone(
  canvas: HTMLCanvasElement,
  scale: number,
  zone: SearchZone,
  pageLines: PdfSourceLine[],
  documentLines: PdfSourceLine[],
  page: number,
): PdfRect[] {
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return []

  const sx = Math.max(0, Math.floor(zone.x * scale))
  const sy = Math.max(0, Math.floor(zone.y * scale))
  const sw = Math.min(canvas.width - sx, Math.ceil(zone.width * scale))
  const sh = Math.min(canvas.height - sy, Math.ceil(zone.height * scale))

  if (sw < 8 || sh < 8) return []

  const cols = Math.ceil(zone.width / CELL_SIZE)
  const rows = Math.ceil(zone.height / CELL_SIZE)
  if (cols <= 0 || rows <= 0) return []

  const gridSize = cols * rows
  const textMask = new Uint8Array(gridSize)
  const graphicGrid = new Uint8Array(gridSize)

  // Che toàn bộ vùng dòng chữ trên trang nằm trong vùng tìm kiếm
  for (const line of pageLines) {
    if (!rectsOverlap(zone, line)) continue

    const minGx = Math.max(
      0,
      Math.floor((line.x - TEXT_MASK_PAD_X - zone.x) / CELL_SIZE),
    )
    const maxGx = Math.min(
      cols - 1,
      Math.floor((line.x + line.width + TEXT_MASK_PAD_X - zone.x) / CELL_SIZE),
    )
    const minGy = Math.max(
      0,
      Math.floor((line.y - TEXT_MASK_PAD_Y - zone.y) / CELL_SIZE),
    )
    const maxGy = Math.min(
      rows - 1,
      Math.floor((line.y + line.height + TEXT_MASK_PAD_Y - zone.y) / CELL_SIZE),
    )

    for (let gy = minGy; gy <= maxGy; gy++) {
      const rowOffset = gy * cols
      for (let gx = minGx; gx <= maxGx; gx++) {
        textMask[rowOffset + gx] = 1
      }
    }
  }

  let pixels: Uint8ClampedArray
  try {
    pixels = context.getImageData(sx, sy, sw, sh).data
  } catch {
    return []
  }

  const cellPixelSize = CELL_SIZE * scale

  // Quét pixel không phải nền trắng và nằm ngoài vùng chữ -> đánh dấu ô đồ họa
  for (let py = 0; py < sh; py++) {
    const gy = Math.min(rows - 1, Math.floor(py / cellPixelSize))
    const rowOffset = gy * cols
    const pixelRowOffset = py * sw * 4

    for (let px = 0; px < sw; px++) {
      const idx = pixelRowOffset + px * 4
      const alpha = pixels[idx + 3]
      if (alpha <= 20) continue

      if (
        pixels[idx] < INK_THRESHOLD ||
        pixels[idx + 1] < INK_THRESHOLD ||
        pixels[idx + 2] < INK_THRESHOLD
      ) {
        const gx = Math.min(cols - 1, Math.floor(px / cellPixelSize))
        const cellIdx = rowOffset + gx
        if (textMask[cellIdx] === 0) {
          graphicGrid[cellIdx] = 1
        }
      }
    }
  }

  // BFS 8 hướng để tìm các cụm đồ họa liên thông
  const visited = new Uint8Array(gridSize)
  const queue = new Int32Array(gridSize)
  const rawComponents: GraphicComponent[] = []

  for (let start = 0; start < gridSize; start++) {
    if (graphicGrid[start] === 0 || visited[start] === 1) continue

    let head = 0
    let tail = 0
    queue[tail++] = start
    visited[start] = 1

    let minGx = start % cols
    let maxGx = minGx
    let minGy = Math.floor(start / cols)
    let maxGy = minGy
    let inkCells = 0

    while (head < tail) {
      const current = queue[head++]
      const cx = current % cols
      const cy = Math.floor(current / cols)
      inkCells++

      if (cx < minGx) minGx = cx
      if (cx > maxGx) maxGx = cx
      if (cy < minGy) minGy = cy
      if (cy > maxGy) maxGy = cy

      for (let dy = -1; dy <= 1; dy++) {
        const ny = cy + dy
        if (ny < 0 || ny >= rows) continue
        const nRowOffset = ny * cols

        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue
          const nx = cx + dx
          if (nx < 0 || nx >= cols) continue

          const next = nRowOffset + nx
          if (graphicGrid[next] === 1 && visited[next] === 0) {
            visited[next] = 1
            queue[tail++] = next
          }
        }
      }
    }

    if (inkCells < 3) continue

    rawComponents.push({
      x: zone.x + minGx * CELL_SIZE,
      y: zone.y + minGy * CELL_SIZE,
      width: (maxGx - minGx + 1) * CELL_SIZE,
      height: (maxGy - minGy + 1) * CELL_SIZE,
      inkCells,
    })
  }

  // Giới hạn số cụm đầu vào cho vòng lặp gộp để tránh chậm trên trang scan nhiều hạt nhiễu
  const merged =
    rawComponents.length > 150
      ? [...rawComponents].sort((a, b) => b.inkCells - a.inkCells).slice(0, 150)
      : [...rawComponents]
  let changed = true

  while (changed) {
    changed = false

    for (let i = 0; i < merged.length; i++) {
      for (let j = i + 1; j < merged.length; j++) {
        const { dx, dy } = gapBetweenRects(merged[i], merged[j])
        if (dx > MERGE_GAP || dy > MERGE_GAP) continue

        const combined = mergeRects(merged[i], merged[j])

        if (findAnswerLines(combined, documentLines, page).length > 0) {
          continue
        }

        if (coversLongTextLine(combined, pageLines)) {
          continue
        }

        merged[i] = {
          ...combined,
          inkCells: merged[i].inkCells + merged[j].inkCells,
        }
        merged.splice(j, 1)
        changed = true
        break
      }

      if (changed) break
    }
  }

  // Lọc nhiễu (đường kẻ ngang/dọc mảnh, dấu chấm nhỏ) và thêm đệm an toàn
  const candidates: PdfRect[] = []

  for (const item of merged) {
    if (
      item.width < MIN_REGION_WIDTH ||
      item.height < MIN_REGION_HEIGHT ||
      item.inkCells < MIN_INK_CELLS
    ) {
      continue
    }

    // Bỏ qua đường kẻ phân tách trang hoặc đường kẻ ngăn cột
    const isThinHorizontalRule =
      item.height < 18 && item.width > zone.width * 0.75
    const isThinVerticalRule =
      item.width < 16 && item.height > zone.height * 0.75
    if (isThinHorizontalRule || isThinVerticalRule) {
      continue
    }

    const padded = clampRectToZone(
      {
        x: item.x - SUGGESTION_PADDING,
        y: item.y - SUGGESTION_PADDING,
        width: item.width + SUGGESTION_PADDING * 2,
        height: item.height + SUGGESTION_PADDING * 2,
      },
      zone,
    )

    // Hậu kiểm chắc chắn không chứa dòng đáp án
    const chosen =
      findAnswerLines(padded, documentLines, page).length === 0
        ? padded
        : clampRectToZone(item, zone)

    if (
      chosen.width >= MIN_REGION_WIDTH &&
      chosen.height >= MIN_REGION_HEIGHT &&
      findAnswerLines(chosen, documentLines, page).length === 0
    ) {
      candidates.push(chosen)
    }
  }

  return candidates
}

/**
 * Tự động đề xuất các vùng hình minh họa (sơ đồ, đồ thị, mạch điện, công thức...)
 * thuộc phạm vi câu hỏi trên trang PDF đang hiển thị.
 */
export function detectQuestionImageRegions({
  canvas,
  pageSize,
  page,
  draftLines,
  documentLines,
  maxSuggestions = DEFAULT_MAX_SUGGESTIONS,
}: DetectQuestionImageRegionsParams): PdfImageSuggestion[] {
  const bounds = { width: pageSize.width, height: pageSize.height }
  const zones = buildQuestionSearchZones(
    draftLines,
    documentLines,
    page,
    bounds,
  )

  if (zones.length === 0) return []

  const pageLines = documentLines.filter((line) => line.page === page)
  const detected: PdfRect[] = []

  for (const zone of zones) {
    const rects = detectComponentsInZone(
      canvas,
      pageSize.scale,
      zone,
      pageLines,
      documentLines,
      page,
    )
    detected.push(...rects)
  }

  // Sắp xếp từ trên xuống dưới, từ trái sang phải và loại vùng trùng lặp
  const sorted = detected
    .map((rect) =>
      normalizeRect(
        { x: rect.x, y: rect.y },
        { x: rect.x + rect.width, y: rect.y + rect.height },
        bounds,
      ),
    )
    .sort((a, b) => (Math.abs(a.y - b.y) > 12 ? a.y - b.y : a.x - b.x))

  const unique: PdfRect[] = []
  for (const rect of sorted) {
    const isDuplicate = unique.some((existing) => {
      const overlap = intersectionArea(existing, rect)
      const minArea = Math.min(
        existing.width * existing.height,
        rect.width * rect.height,
      )
      return minArea > 0 && overlap / minArea > 0.75
    })

    if (!isDuplicate) {
      unique.push(rect)
    }

    if (unique.length >= maxSuggestions) break
  }

  return unique.map((rect, index) => ({
    id: `p${page}-s${index + 1}`,
    label: `Đề xuất ${index + 1}`,
    rect,
  }))
}

export interface ScanDraftItem {
  id: string
  sourceLines: PdfSourceLine[]
  existingImageCount: number
}

export interface ScanDraftImagesProgress {
  currentPage: number
  totalPages: number
  detectedImages: number
}

export interface ScanDraftImagesOptions {
  source: PdfPreviewSource
  items: readonly ScanDraftItem[]
  documentLines: PdfSourceLine[]
  signal: AbortSignal
  maxImagesPerQuestion?: number
  maxTotalBytes?: number
  onProgress?: (progress: ScanDraftImagesProgress) => void
  onPageDetected?: (pageSuggestedById: Map<string, string[]>) => void
}

function estimateDataUrlBytes(dataUrl: string): number {
  const encoded = dataUrl.slice(dataUrl.indexOf(',') + 1)
  const padding = encoded.endsWith('==') ? 2 : encoded.endsWith('=') ? 1 : 0
  return Math.floor((encoded.length * 3) / 4) - padding
}

/**
 * Quét tuần tự từng trang PDF có chứa câu hỏi để tự phát hiện và cắt sẵn ảnh WebP đề xuất.
 * Mỗi thời điểm chỉ giữ 1 canvas trang trong bộ nhớ và giải phóng ngay sau khi cắt xong.
 */
export async function scanDraftImagesFromPdf({
  source,
  items,
  documentLines,
  signal,
  maxImagesPerQuestion = DEFAULT_MAX_SUGGESTIONS,
  maxTotalBytes = 8 * 1024 * 1024,
  onProgress,
  onPageDetected,
}: ScanDraftImagesOptions): Promise<Map<string, string[]>> {
  const pagesSet = new Set<number>()

  for (const item of items) {
    if (item.existingImageCount >= maxImagesPerQuestion) continue
    for (const line of item.sourceLines) {
      pagesSet.add(line.page)
    }
  }

  const pagesToScan = [...pagesSet].sort((a, b) => a - b)
  const result = new Map<string, string[]>()

  if (pagesToScan.length === 0) {
    return result
  }

  let totalDetected = 0
  let totalBytes = 0

  for (let index = 0; index < pagesToScan.length; index++) {
    signal.throwIfAborted()

    const pageNumber = pagesToScan[index]
    const pageItems = items.filter((item) => {
      const currentCount =
        item.existingImageCount + (result.get(item.id)?.length ?? 0)
      return (
        currentCount < maxImagesPerQuestion &&
        item.sourceLines.some((line) => line.page === pageNumber)
      )
    })

    if (pageItems.length === 0) {
      onProgress?.({
        currentPage: index + 1,
        totalPages: pagesToScan.length,
        detectedImages: totalDetected,
      })
      continue
    }

    const rendered = await source.renderPage(pageNumber, signal)
    const pageDetected = new Map<string, string[]>()

    try {
      signal.throwIfAborted()

      const pageSize = {
        width: rendered.width,
        height: rendered.height,
        scale: rendered.scale,
      }

      for (const item of pageItems) {
        signal.throwIfAborted()

        const existing = result.get(item.id) ?? []
        const remainingSlots =
          maxImagesPerQuestion - item.existingImageCount - existing.length

        if (remainingSlots <= 0) continue

        const suggestions = detectQuestionImageRegions({
          canvas: rendered.canvas,
          pageSize,
          page: pageNumber,
          draftLines: item.sourceLines,
          documentLines,
          maxSuggestions: remainingSlots,
        })

        let addedForItem = false

        for (const suggestion of suggestions) {
          signal.throwIfAborted()

          try {
            const dataUrl = await cropCanvasToWebp(
              rendered.canvas,
              suggestion.rect,
              rendered.scale,
            )

            const bytes = estimateDataUrlBytes(dataUrl)
            if (totalBytes + bytes > maxTotalBytes) {
              continue
            }

            existing.push(dataUrl)
            totalBytes += bytes
            totalDetected += 1
            addedForItem = true
          } catch {
            // Bỏ qua vùng cắt không hợp lệ để không làm gián đoạn các câu khác
          }
        }

        if (existing.length > 0) {
          result.set(item.id, existing)
          if (addedForItem) {
            pageDetected.set(item.id, [...existing])
          }
        }
      }
    } finally {
      releaseCanvas(rendered.canvas)
    }

    if (pageDetected.size > 0) {
      onPageDetected?.(pageDetected)
    }

    onProgress?.({
      currentPage: index + 1,
      totalPages: pagesToScan.length,
      detectedImages: totalDetected,
    })
  }

  return result
}
