// Chữ cái chỉ tiếng Việt có (nguyên âm có dấu, ă, â, ê, ô, ơ, ư, đ).
// Câu tiếng Anh, kể cả câu có code, không chứa các chữ này.
const VIETNAMESE_LETTERS =
  /[àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ]/iu

export function hasVietnameseLetters(text: string): boolean {
  return VIETNAMESE_LETTERS.test(text.normalize('NFC'))
}

// Đúng khi ít nhất một nửa số đoạn văn có chữ tiếng Việt
export function isMostlyVietnamese(texts: string[]): boolean {
  if (texts.length === 0) return false

  const vietnamese = texts.filter(hasVietnameseLetters).length
  return vietnamese * 2 >= texts.length
}
