import type { CreateQuestion } from './question.schema.js'

type ParsedQuestion = Pick<CreateQuestion, 'content' | 'options'>

type ParseWarning = {
  index: number
  massage: string
}

type RawOption = {
  label: string
  content: string
}

type RawQuestion = {
  content: string
  options: RawOption[]
  answer: string | null
}

export const parseQuestionsFromText = (text: string) => {
  const questions: ParsedQuestion[] = []
  const warnings: ParseWarning[] = []

  const questionPattern = /^(?:Câu\s+\d+:|\d+\.)\s*(.+)$/i
  const optionPattern = /^([A-F])[.)]\s*(.+)$/i
  const answerPattern = /^Đáp án\s*:\s*([A-F])\s*$/i

  const lines = text.split(/\r?\n/)

  let currentQuestion: RawQuestion | null = null
  const finishQuestion = () => {
    if (!currentQuestion) return

    const question = currentQuestion
    const index = questions.length

    const addWarning = (message: string) => {
      warnings.push({
        index,
        massage: `Câu ${index + 1}: ${message}`,
      })
    }

    const matchedOptions = question.options.filter(
      (option) => option.label === question.answer,
    )

    if (question.answer === null) {
      addWarning("Không có dòng 'Đáp án' hợp lệ ")
    } else if (matchedOptions.length !== 1) {
      addWarning('Đáp án không khớp duy nhất với 1 lựa chọn')
    }

    if (question.options.length < 2 || question.options.length > 6) {
      addWarning('Phải có từ 2 đến 6 lựa chọn')
    }

    const labels = question.options.map((option) => option.label)

    if (new Set(labels).size !== labels.length) {
      addWarning('Có lựa chọn bị trùng ký hiệu')
    }

    if (question.content.length > 5000) {
      addWarning('Nội dung câu hỏi vượt quá 5000 ký tự')
    }

    if (question.options.some((option) => option.content.length > 1000)) {
      addWarning('Nội dung lựa chọn vượt quá 1000 ký tự')
    }

    questions.push({
      content: question.content,
      options: question.options.map((option) => ({
        content: option.content,
        isCorrect:
          matchedOptions.length === 1 && option.label === question.answer,
      })),
    })

    currentQuestion = null
  }

  for (const rawLine of lines) {
    const line = rawLine.trim()

    if (!line) continue

    const questionMatch = line.match(questionPattern)

    if (questionMatch) {
      finishQuestion()

      currentQuestion = {
        content: questionMatch[1].trim(),
        options: [],
        answer: null,
      }

      continue
    }

    if (!currentQuestion) continue

    const optionMatch = line.match(optionPattern)

    if (optionMatch) {
      currentQuestion.options.push({
        label: optionMatch[1].toUpperCase(),
        content: optionMatch[2].trim(),
      })

      continue
    }

    const answerMatch = line.match(answerPattern)

    if (answerMatch) {
      currentQuestion.answer = answerMatch[1].toUpperCase()
    }
  }

  finishQuestion()

  return {
    questions,
    warnings,
  }
}
