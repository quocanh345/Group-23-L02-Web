import { releaseCanvas } from './pdf.preview'

import type { PdfSourceLine } from './pdf.types'

/** Hình chữ nhật trong hệ tọa độ trang ở tỉ lệ 1, gốc ở góc trên bên trái. */
export interface PdfRect {
  x: number
  y: number
  width: number
  height: number
}

export interface PdfPoint {
  x: number
  y: number
}

// Giới hạn theo backend/src/lib/question-image.ts: WebP, tối đa 512 KB,
// 2,56 triệu điểm ảnh, cạnh dài được thu về 1600 px.
const MAX_IMAGE_DIMENSION = 1600

const MAX_IMAGE_PIXELS = 2_560_000

// Để dư so với 512 KB vì backend nén lại ảnh với chất lượng 88.
const TARGET_IMAGE_BYTES = 400 * 1024

const WEBP_QUALITY = 0.85

/** Vùng chọn nhỏ hơn mức này (đơn vị trang) được coi là bấm nhầm. */
export const MIN_CROP_SIZE = 8

export function normalizeRect(
  start: PdfPoint,
  end: PdfPoint,
  bounds: { width: number; height: number },
): PdfRect {
  const clampX = (value: number) => Math.min(Math.max(value, 0), bounds.width)
  const clampY = (value: number) => Math.min(Math.max(value, 0), bounds.height)

  const x1 = clampX(Math.min(start.x, end.x))
  const x2 = clampX(Math.max(start.x, end.x))
  const y1 = clampY(Math.min(start.y, end.y))
  const y2 = clampY(Math.max(start.y, end.y))

  return { x: x1, y: y1, width: x2 - x1, height: y2 - y1 }
}

export function padRect(
  rect: PdfRect,
  padding: number,
  bounds: { width: number; height: number },
): PdfRect {
  return normalizeRect(
    { x: rect.x - padding, y: rect.y - padding },
    { x: rect.x + rect.width + padding, y: rect.y + rect.height + padding },
    bounds,
  )
}

export function unionRect(a: PdfRect | undefined, b: PdfRect): PdfRect {
  if (!a) return { ...b }

  const x = Math.min(a.x, b.x)
  const y = Math.min(a.y, b.y)

  return {
    x,
    y,
    width: Math.max(a.x + a.width, b.x + b.width) - x,
    height: Math.max(a.y + a.height, b.y + b.height) - y,
  }
}

// Dòng mở đầu phần đáp án hoặc lời giải.
const ANSWER_HEADING_PATTERN =
  /^(?:Bảng\s+đáp\s+án|Đáp\s+án|Answer|Correct\s+answer|Lời\s+giải|Giải\s+thích|Explanation)(?=$|[\s:.\-–—])/i

// Một mục của bảng đáp án, ví dụ "1.A", "2-B", "Câu 3: C".
const ANSWER_KEY_ENTRY_PATTERN =
  /(?:^|[\s,;|])(?:Câu\s*)?\d+\s*[.):\-–—]?\s*[A-F](?=$|[\s,;|])/gi

export function isAnswerLine(text: string): boolean {
  const value = text.trim()

  if (ANSWER_HEADING_PATTERN.test(value)) return true

  // Dòng chỉ gồm các mục bảng đáp án, ví dụ "1.A 2.B 3.C".
  const entries = value.match(ANSWER_KEY_ENTRY_PATTERN) ?? []

  return (
    entries.length >= 2 &&
    value.replace(ANSWER_KEY_ENTRY_PATTERN, '').replace(/[\s,;|]/g, '') === ''
  )
}

function coversLine(rect: PdfRect, line: PdfSourceLine): boolean {
  const overlapWidth =
    Math.min(rect.x + rect.width, line.x + line.width) -
    Math.max(rect.x, line.x)

  const overlapHeight =
    Math.min(rect.y + rect.height, line.y + line.height) -
    Math.max(rect.y, line.y)

  // Chỉ chạm mép dòng thì không tính.
  return (
    overlapWidth > Math.min(12, line.width / 2) &&
    overlapHeight > line.height / 2
  )
}

/** Các dòng đáp án hoặc lời giải nằm trong vùng chọn trên trang `page`. */
export function findAnswerLines(
  rect: PdfRect,
  lines: PdfSourceLine[],
  page: number,
): PdfSourceLine[] {
  return lines.filter(
    (line) =>
      line.page === page && isAnswerLine(line.text) && coversLine(rect, line),
  )
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()

    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Không thể đọc ảnh vừa cắt.'))

    reader.readAsDataURL(blob)
  })
}

/**
 * Cắt vùng `rect` (tọa độ trang) từ canvas đã vẽ với tỉ lệ `scale`
 * và trả về data URL WebP vừa giới hạn của backend.
 */
export async function cropCanvasToWebp(
  canvas: HTMLCanvasElement,
  rect: PdfRect,
  scale: number,
): Promise<string> {
  const sx = Math.max(0, Math.floor(rect.x * scale))
  const sy = Math.max(0, Math.floor(rect.y * scale))
  const sw = Math.min(canvas.width - sx, Math.ceil(rect.width * scale))
  const sh = Math.min(canvas.height - sy, Math.ceil(rect.height * scale))

  if (sw < 4 || sh < 4) {
    throw new Error('Vùng chọn quá nhỏ.')
  }

  let factor = Math.min(
    1,
    MAX_IMAGE_DIMENSION / Math.max(sw, sh),
    Math.sqrt(MAX_IMAGE_PIXELS / (sw * sh)),
  )

  for (let attempt = 0; attempt < 6; attempt++) {
    const output = document.createElement('canvas')

    output.width = Math.max(1, Math.round(sw * factor))
    output.height = Math.max(1, Math.round(sh * factor))

    const context = output.getContext('2d')

    if (!context) {
      throw new Error('Trình duyệt không hỗ trợ cắt ảnh.')
    }

    context.fillStyle = '#fff'
    context.fillRect(0, 0, output.width, output.height)
    context.drawImage(canvas, sx, sy, sw, sh, 0, 0, output.width, output.height)

    const blob = await new Promise<Blob | null>((resolve) =>
      output.toBlob(resolve, 'image/webp', WEBP_QUALITY),
    )

    releaseCanvas(output)

    if (!blob || blob.type !== 'image/webp') {
      throw new Error(
        'Trình duyệt này không lưu được ảnh WebP. Hãy dùng Chrome, Edge hoặc Firefox bản mới.',
      )
    }

    if (blob.size <= TARGET_IMAGE_BYTES) {
      return blobToDataUrl(blob)
    }

    // Thu nhỏ kích thước thay vì giảm chất lượng để chữ trong ảnh vẫn rõ.
    factor *= Math.max(0.5, Math.sqrt(TARGET_IMAGE_BYTES / blob.size) * 0.9)
  }

  throw new Error('Vùng chọn quá lớn để lưu thành ảnh. Hãy chọn vùng nhỏ hơn.')
}
