import type { CreateQuestion } from './question.schema.js'
import { normalizeText } from '../../lib/normalize-text.js'

type ParsedQuestion = Pick<
  CreateQuestion,
  'content' | 'options' | 'explanation'
>

type ParseWarning = {
  index: number
  message: string
}

type RawOption = {
  label: string
  content: string
}

type RawQuestion = {
  number: number
  content: string
  options: RawOption[]
  answers: string[]
  explanation: string
}

type ParseTarget = 'question' | 'option' | 'explanation' | 'none'

// Nhận diện câu hỏi có số thứ tự.
const questionPattern =
  /^(?:(?:Câu(?:\s+hỏi)?|Question)\s*(\d+)(?:\s*[.:)\-–—]\s*|\s+|$)|(\d+)\s*(?:\.(?!\d)|\)|[:\-–—](?=\s|$))\s*)(.*)$/i

// Nhận diện lựa chọn ở đầu dòng hoặc nằm cùng một dòng.
const optionPattern =
  /(?:^([A-F])\s*[:\-–—]|(?:^|[ \t])(?:\(([A-F])\)|([A-F])[.)]))/g

// Nhận diện đáp án đúng của từng câu.
const answerPattern =
  /^(?:Đáp\s+án(?:\s+đúng)?|Answer|Correct\s+answer)\s*(?:[:.\-–—]\s*|\s+)([A-F])\s*[.)]?\s*$/i

// Nhận diện giải thích đáp án.
const explanationPattern =
  /^(?:Giải\s+thích|Lời\s+giải|Explanation)\s*[:\-–—]\s*(.*)$/i

// Nhận diện tiêu đề bảng đáp án.
const answerKeyPattern =
  /^(?:Bảng\s+đáp\s+án|Đáp\s+án(?:\s+tham\s+khảo)?|Answer\s+key)\s*:?\s*$/i

// Nhận diện các dòng không thuộc nội dung câu hỏi.
const ignoredLinePattern =
  /^(?:HẾT|THE END|---+|===+|Trang\s+\d+(?:\s*\/\s*\d+)?|Page\s+\d+(?:\s*of\s*\d+)?)$/i

const appendContent = (current: string, addition: string): string => {
  return current ? `${current}\n${addition}`.trim() : addition.trim()
}

// Đọc các cặp đáp án như 1.A, 2-B, 3: C hoặc 4 D.
const parseAnswerKeyLine = (
  line: string,
): { number: number; answer: string }[] => {
  const pattern =
    /(?:^|[\s,;|])(?:Câu\s*)?(\d+)(?:\s*[.):\-–—]\s*|\s+)([A-F])(?=$|[\s,;|])/gi

  return Array.from(line.matchAll(pattern), (match) => ({
    number: Number(match[1]),
    answer: match[2].toUpperCase(),
  }))
}

// Tách nhiều lựa chọn nằm trên cùng một dòng.
const parseOptionsFromLine = (
  line: string,
  inQuestion = false,
  explicitLabelsBelow = new Set<string>(),
) => {
  const getLabel = (match: RegExpMatchArray) => match[1] ?? match[2] ?? match[3]

  const candidates = Array.from(line.matchAll(optionPattern)).filter(
    (match) => {
      if (match.index === 0) return !inQuestion

      return (
        match[0].startsWith('\t') || /[ \t]/.test(line[match.index - 1] ?? '')
      )
    },
  )

  const start = candidates.findIndex((match) =>
    inQuestion ? getLabel(match) === 'A' : match.index === 0,
  )

  if (start < 0) return []

  const matches = [candidates[start]]

  for (const candidate of candidates.slice(start + 1)) {
    const previous = matches[matches.length - 1]
    const expected = String.fromCharCode(getLabel(previous).charCodeAt(0) + 1)

    if (
      getLabel(candidate) === expected &&
      !explicitLabelsBelow.has(expected)
    ) {
      matches.push(candidate)
    }
  }

  return matches.map((match, index) => {
    const start = match.index + match[0].length
    const end =
      index + 1 < matches.length ? matches[index + 1].index : line.length

    return {
      label: getLabel(match),
      content: line.slice(start, end).trim(),
      index: match.index,
    }
  })
}

const getExplicitLabelsBelow = (lines: string[], index: number) => {
  const labels = new Set<string>()

  for (let i = index + 1; i < lines.length; i++) {
    const line = lines[i].trim()
    const nextQuestion = line.match(questionPattern)

    if (
      nextQuestion?.[1] ||
      (nextQuestion && labels.size > 0) ||
      answerPattern.test(line) ||
      answerKeyPattern.test(line) ||
      explanationPattern.test(line)
    ) {
      break
    }

    const match = line.matchAll(optionPattern).next().value

    if (match?.index === 0) {
      labels.add(match[1] ?? match[2] ?? match[3])
    }
  }

  return labels
}

const getInlineOptions = (
  content: string,
  explicitLabelsBelow: Set<string>,
) => {
  if (explicitLabelsBelow.has('A')) return []

  const options = parseOptionsFromLine(content, true, explicitLabelsBelow)

  const start = options.findIndex(
    (option, index) =>
      option.label === 'A' && options[index + 1]?.label === 'B',
  )

  return start < 0 ? [] : options.slice(start)
}

// Kiểm tra xem các dòng phía sau có chứa lựa chọn trước khi gặp câu hỏi tiếp theo hay không.
const hasOptionsBelow = (lines: string[], index: number) => {
  let firstLabel: string | undefined

  for (let i = index + 1; i < lines.length; i++) {
    const line = lines[i].trim()

    if (questionPattern.test(line) || answerKeyPattern.test(line)) {
      return false
    }

    const options = parseOptionsFromLine(line)

    if (options[0]?.index !== 0) continue

    for (const option of options) {
      firstLabel ??= option.label

      if (option.label !== firstLabel) return true
    }
  }

  return false
}

export const parseQuestionsFromText = (text: string) => {
  const questions: ParsedQuestion[] = []
  const warnings: ParseWarning[] = []
  const rawQuestions: RawQuestion[] = []

  const answerKey = new Map<number, string[]>()

  const lines = normalizeText(text).split('\n')

  let currentQuestion: RawQuestion | null = null
  let target: ParseTarget = 'none'
  let readingAnswerKey = false

  const finishQuestion = () => {
    if (!currentQuestion) return

    rawQuestions.push(currentQuestion)

    currentQuestion = null
    target = 'none'
  }

  const addAnswerKey = (number: number, answer: string) => {
    const answers = answerKey.get(number) ?? []

    if (!answers.includes(answer)) {
      answers.push(answer)
    }

    answerKey.set(number, answers)
  }

  for (const [index, rawLine] of lines.entries()) {
    const line = rawLine.trim()

    if (!line) continue
    if (ignoredLinePattern.test(line)) continue

    // Bắt đầu đọc bảng đáp án cuối đề.
    if (answerKeyPattern.test(line)) {
      finishQuestion()
      readingAnswerKey = true
      continue
    }

    if (readingAnswerKey) {
      const entries = parseAnswerKeyLine(line)

      if (entries.length > 0) {
        for (const entry of entries) {
          addAnswerKey(entry.number, entry.answer)
        }

        continue
      }

      // Cho phép quay lại đọc câu hỏi nếu có phần mới.
      if (!questionPattern.test(line)) {
        continue
      }

      readingAnswerKey = false
    }

    // Nhận diện câu hỏi mới.
    const questionMatch = line.match(questionPattern)
    const content = questionMatch?.[3].trim() ?? ''
    const inlineOptions = questionMatch
      ? getInlineOptions(content, getExplicitLabelsBelow(lines, index))
      : []

    const isExplicitQuestion = Boolean(questionMatch?.[1])
    const isInsideQuestionWithoutOptions =
      currentQuestion !== null &&
      currentQuestion.options.length === 0 &&
      target === 'question'

    if (
      questionMatch &&
      (isExplicitQuestion ||
        (!isInsideQuestionWithoutOptions &&
          (target !== 'explanation' ||
            inlineOptions.length > 0 ||
            hasOptionsBelow(lines, index))))
    ) {
      finishQuestion()

      const number = Number(questionMatch[1] ?? questionMatch[2])

      currentQuestion = {
        number,
        content:
          inlineOptions.length >= 2
            ? content.slice(0, inlineOptions[0].index).trim()
            : content,
        options:
          inlineOptions.length >= 2
            ? inlineOptions.map((option) => ({
                label: option.label,
                content: option.content,
              }))
            : [],
        answers: [],
        explanation: '',
      }

      target = currentQuestion.options.length > 0 ? 'option' : 'question'

      continue
    }

    if (!currentQuestion) continue

    // Nhận diện đáp án của câu hỏi hiện tại.
    const answerMatch = line.match(answerPattern)

    if (answerMatch) {
      const answer = answerMatch[1].toUpperCase()

      if (!currentQuestion.answers.includes(answer)) {
        currentQuestion.answers.push(answer)
      }

      target = 'none'
      continue
    }

    // Nhận diện giải thích.
    const explanationMatch = line.match(explanationPattern)

    if (explanationMatch) {
      currentQuestion.explanation = appendContent(
        currentQuestion.explanation,
        explanationMatch[1],
      )

      target = 'explanation'
      continue
    }

    // Nhận diện một hoặc nhiều lựa chọn.
    let options = target === 'explanation' ? [] : parseOptionsFromLine(line)

    if (options.length > 1) {
      options = parseOptionsFromLine(
        line,
        false,
        getExplicitLabelsBelow(lines, index),
      )
    }
    if (options.length > 0 && options[0].index === 0) {
      currentQuestion.options.push(
        ...options.map((option) => ({
          label: option.label,
          content: option.content,
        })),
      )

      target = 'option'
      continue
    }

    // Ghép các dòng nội dung bị xuống dòng.
    switch (target) {
      case 'question':
        currentQuestion.content = appendContent(currentQuestion.content, line)
        break

      case 'option': {
        const lastOption =
          currentQuestion.options[currentQuestion.options.length - 1]

        if (lastOption) {
          lastOption.content = appendContent(lastOption.content, line)
        }

        break
      }

      case 'explanation':
        currentQuestion.explanation = appendContent(
          currentQuestion.explanation,
          line,
        )
        break

      case 'none':
        break
    }
  }

  finishQuestion()

  // Đếm số lần xuất hiện của số thứ tự câu hỏi.
  const questionNumberCounts = new Map<number, number>()

  for (const question of rawQuestions) {
    questionNumberCounts.set(
      question.number,
      (questionNumberCounts.get(question.number) ?? 0) + 1,
    )
  }

  // Hoàn thiện câu hỏi sau khi đã đọc toàn bộ văn bản.
  for (const question of rawQuestions) {
    const index = questions.length

    const addWarning = (message: string) => {
      warnings.push({ index, message })
    }

    const duplicatedNumber =
      (questionNumberCounts.get(question.number) ?? 0) > 1

    const keyAnswers = duplicatedNumber
      ? []
      : (answerKey.get(question.number) ?? [])

    const answers = [...new Set([...question.answers, ...keyAnswers])]

    const answer = answers.length === 1 ? answers[0] : null

    if (duplicatedNumber) {
      addWarning('Số thứ tự câu hỏi bị trùng')
    }

    if (answers.length === 0) {
      addWarning("Không có dòng 'Đáp án' hợp lệ")
    } else if (answers.length > 1) {
      addWarning('Có nhiều đáp án khác nhau, cần kiểm tra lại')
    }

    const matchedOptions = question.options.filter(
      (option) => option.label === answer,
    )

    if (answer && matchedOptions.length !== 1) {
      addWarning('Đáp án không khớp duy nhất với 1 lựa chọn')
    }

    if (question.options.length < 2 || question.options.length > 6) {
      addWarning('Phải có từ 2 đến 6 lựa chọn')
    }

    const labels = question.options.map((option) => option.label)

    const hasDuplicateLabels = new Set(labels).size !== labels.length

    if (hasDuplicateLabels) {
      addWarning('Có lựa chọn bị trùng ký hiệu')
    }

    if (!question.content.trim()) {
      addWarning('Nội dung câu hỏi bị thiếu')
    }

    if (question.content.length > 5000) {
      addWarning('Nội dung câu hỏi vượt quá 5000 ký tự')
    }

    if (question.options.some((option) => !option.content.trim())) {
      addWarning('Có lựa chọn bị thiếu nội dung')
    }

    if (question.options.some((option) => option.content.length > 1000)) {
      addWarning('Nội dung lựa chọn vượt quá 1000 ký tự')
    }

    if (question.explanation.length > 5000) {
      addWarning('Giải thích vượt quá 5000 ký tự')
    }

    questions.push({
      content: question.content,
      ...(question.explanation ? { explanation: question.explanation } : {}),
      options: question.options.map((option) => ({
        content: option.content,
        isCorrect:
          !hasDuplicateLabels &&
          answer !== null &&
          matchedOptions.length === 1 &&
          option.label === answer,
      })),
    })
  }

  return {
    questions,
    warnings,
  }
}
