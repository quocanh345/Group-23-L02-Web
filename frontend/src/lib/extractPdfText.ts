import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

const MAX_FILE_SIZE = 10 * 1024 * 1024
const MAX_PAGES = 100

export interface PdfTextResult {
  text: string
  pageCount: number
  emptyPages: number[]
}

export async function extractPdfText(
  file: File,
  maxCharacters = 50000,
): Promise<PdfTextResult> {
  if (!file.name.toLowerCase().endsWith('.pdf')) {
    throw new Error('Vui lòng chọn file PDF.')
  }

  if (file.size === 0) {
    throw new Error('File PDF không có dữ liệu.')
  }

  if (file.size > MAX_FILE_SIZE) {
    throw new Error('File PDF không được vượt quá 10 MB.')
  }

  const pdfjs = await import('pdfjs-dist')

  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

  const buffer = await file.arrayBuffer()

const loadingTask = pdfjs.getDocument({
  data: new Uint8Array(buffer),
})

  try {
    const pdf = await loadingTask.promise

    if (pdf.numPages > MAX_PAGES) {
      throw new Error('Chỉ hỗ trợ PDF tối đa 100 trang.')
    }

    const pages: string[] = []
    const emptyPages: number[] = []

    let totalLength = 0

    for (
      let pageNumber = 1;
      pageNumber <= pdf.numPages;
      pageNumber++
    ) {
      const page = await pdf.getPage(pageNumber)

      try {
        const content = await page.getTextContent()

        let pageText = ''
        let previousY: number | undefined
        let previousEndX: number | undefined

        for (const item of content.items) {
          if (!('str' in item)) continue

          const x = item.transform[4]
          const y = item.transform[5]

          const lineChanged =
            previousY !== undefined &&
            Math.abs(y - previousY) > 4

          if (lineChanged && !pageText.endsWith('\n')) {
            pageText += '\n'
          } else if (
            previousEndX !== undefined &&
            x - previousEndX > 1.5 &&
            !/\s$/.test(pageText) &&
            !/^\s/.test(item.str)
          ) {
            pageText += ' '
          }

          pageText += item.str

          if (item.hasEOL) {
            pageText += '\n'
            previousY = undefined
            previousEndX = undefined
          } else {
            previousY = y
            previousEndX = x + item.width
          }
        }

        const normalizedPage = pageText
          .normalize('NFC')
          .replace(/\u00A0/g, ' ')
          .replace(/[ \t]+/g, ' ')
          .replace(/\n{3,}/g, '\n\n')
          .trim()

        if (!normalizedPage) {
          emptyPages.push(pageNumber)
          continue
        }

        totalLength +=
          normalizedPage.length + (pages.length > 0 ? 2 : 0)

        if (totalLength > maxCharacters) {
          throw new Error(
            `Nội dung vượt quá ${maxCharacters.toLocaleString(
              'vi-VN',
            )} ký tự. Vui lòng chia nhỏ tài liệu.`,
          )
        }

        pages.push(normalizedPage)
      } finally {
        page.cleanup()
      }
    }

    const text = pages.join('\n\n').trim()

    if (!text) {
      throw new Error(
        'Không tìm thấy văn bản. File có thể là PDF scan hoặc chứa toàn hình ảnh.',
      )
    }

    return {
      text,
      pageCount: pdf.numPages,
      emptyPages,
    }
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === 'PasswordException') {
        throw new Error('File PDF đang được bảo vệ bằng mật khẩu.')
      }

      if (error.name === 'InvalidPDFException') {
        throw new Error('File PDF bị hỏng hoặc không hợp lệ.')
      }

      throw error
    }

    throw new Error('Không thể đọc file PDF.')
  } finally {
    await loadingTask.destroy()
  }
}