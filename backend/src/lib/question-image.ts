import sharp from 'sharp'
import { AppError } from './errors.js'

export const IMAGE_PREFIX = 'data:image/webp;base64,'

export const MAX_IMAGES_PER_QUESTION = 3

export const MAX_IMAGE_BYTES = 512 * 1024

export const MAX_TOTAL_IMAGE_BYTES = 8 * 1024 * 1024

const MAX_IMAGE_PIXELS = 2_560_000

const MAX_IMAGE_DIMENSION = 1600

export type QuestionImageData = Uint8Array<ArrayBuffer>

export function isValidWebpBytes(data: Uint8Array): boolean {
  if (data.byteLength <= 12 || data.byteLength > MAX_IMAGE_BYTES) {
    return false
  }

  // Kiểm tra chữ ký file WebP: "RIFF" (byte 0..3) và "WEBP" (byte 8..11)
  return (
    data[0] === 0x52 &&
    data[1] === 0x49 &&
    data[2] === 0x46 &&
    data[3] === 0x46 &&
    data[8] === 0x57 &&
    data[9] === 0x45 &&
    data[10] === 0x42 &&
    data[11] === 0x50
  )
}

export function toWebpDataUrl(data: Uint8Array): string {
  return `${IMAGE_PREFIX}${Buffer.from(data).toString('base64')}`
}

export async function normalizeQuestionImage(
  dataUrl: string,
): Promise<QuestionImageData> {
  if (!dataUrl.startsWith(IMAGE_PREFIX)) {
    throw new AppError('VALIDATION_ERROR', 'Hình ảnh phải có định dạng WebP')
  }

  const encoded = dataUrl.slice(IMAGE_PREFIX.length)

  if (!encoded || encoded.length > 700000) {
    throw new AppError(
      'VALIDATION_ERROR',
      'Dữ liệu hình ảnh không hợp lệ hoặc quá lớn',
    )
  }

  const buffer = Buffer.from(encoded, 'base64')

  if (
    buffer.length === 0 ||
    buffer.length > MAX_IMAGE_BYTES ||
    buffer.toString('base64') !== encoded
  ) {
    throw new AppError(
      'VALIDATION_ERROR',
      'Hình ảnh không hợp lệ hoặc vượt quá 512 KB',
    )
  }

  try {
    const image = sharp(buffer, {
      limitInputPixels: MAX_IMAGE_PIXELS,
      failOn: 'error',
    })

    const metadata = await image.metadata()

    if (
      metadata.format !== 'webp' ||
      !metadata.width ||
      !metadata.height ||
      (metadata.pages ?? 1) > 1
    ) {
      throw new Error('Invalid image')
    }

    const output = await image
      .resize({
        width: MAX_IMAGE_DIMENSION,
        height: MAX_IMAGE_DIMENSION,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({
        quality: 88,
      })
      .toBuffer()

    if (output.length > MAX_IMAGE_BYTES) {
      throw new Error('Image too large')
    }

    return new Uint8Array(output)
  } catch {
    throw new AppError(
      'VALIDATION_ERROR',
      'Không thể xử lý hình ảnh. Hãy chọn vùng ảnh nhỏ hơn.',
    )
  }
}

export async function normalizeQuestionImageList(
  images: readonly string[],
): Promise<QuestionImageData[]> {
  if (images.length > MAX_IMAGES_PER_QUESTION) {
    throw new AppError(
      'VALIDATION_ERROR',
      `Mỗi câu hỏi chỉ được có tối đa ${MAX_IMAGES_PER_QUESTION} hình ảnh`,
    )
  }

  const normalized: QuestionImageData[] = []

  for (const dataUrl of images) {
    normalized.push(await normalizeQuestionImage(dataUrl))
  }

  return normalized
}

export async function prepareQuestionImages(
  questions: { images?: string[] }[],
): Promise<QuestionImageData[][]> {
  const result: QuestionImageData[][] = []

  let totalBytes = 0

  for (const [questionIndex, question] of questions.entries()) {
    const images: QuestionImageData[] = []

    for (const dataUrl of question.images ?? []) {
      let image: QuestionImageData

      try {
        image = await normalizeQuestionImage(dataUrl)
      } catch (error) {
        if (error instanceof AppError) {
          throw new AppError(
            'VALIDATION_ERROR',
            `Câu ${questionIndex + 1}: ${error.message}`,
          )
        }

        throw error
      }

      totalBytes += image.byteLength

      if (totalBytes > MAX_TOTAL_IMAGE_BYTES) {
        throw new AppError(
          'VALIDATION_ERROR',
          'Tổng dung lượng ảnh không được vượt quá 8 MB',
        )
      }

      images.push(image)
    }

    result.push(images)
  }

  return result
}
