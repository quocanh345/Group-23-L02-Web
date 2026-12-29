const MAX_BATCH_SIZE = 10
const MAX_BATCH_IMAGES = 6
export const MAX_BATCH_CHARS = 20000

export function createAiBatches<T extends { images?: readonly unknown[] }>(
  questions: T[],
  questionLength: (question: T) => number,
): T[][] {
  const batches: T[][] = []
  let current: T[] = []
  let currentChars = 0
  let imageCount = 0

  for (const question of questions) {
    const chars = questionLength(question)
    const images = question.images?.length ?? 0

    if (
      current.length > 0 &&
      (current.length >= MAX_BATCH_SIZE ||
        currentChars + chars > MAX_BATCH_CHARS ||
        imageCount + images > MAX_BATCH_IMAGES)
    ) {
      batches.push(current)
      current = []
      currentChars = 0
      imageCount = 0
    }

    current.push(question)
    currentChars += chars
    imageCount += images
  }

  if (current.length > 0) {
    batches.push(current)
  }

  return batches
}
