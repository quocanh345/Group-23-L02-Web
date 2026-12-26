import type { CreateQuestion } from './question.schema.js'
import { normalizeText } from '../../lib/normalize-text.js'

type ParsedQuestion = Pick<
  CreateQuestion,
  'content' | 'options' | 'explanation'
>

type ParseWarning = {
  /** Vị trí của câu hỏi trong mảng `questions` trả về. */
  index: number
  /** Số thứ tự câu hỏi như ghi trong văn bản gốc. */
  number: number
  message: string
}

type SkippedLine = {
  /** Số dòng (bắt đầu từ 1) sau khi chuẩn hóa văn bản. */
  line: number
  text: string
}

type RawOption = {
  label: string
  content: string
}

type RawQuestion = {
  startLine: number
  number: number
  content: string
  options: RawOption[]
  answers: string[]
  invalidAnswer: boolean
  describedAnswers: { label: string; content: string }[]
  explicitNumber: boolean
  numberedList: boolean
  explanation: string
}

type LineOption = RawOption & { index: number }

type ParseTarget = 'question' | 'option' | 'explanation' | 'none'

// Nhận diện câu hỏi có số thứ tự.
const questionPattern =
  /^(?:(?:Câu(?:\s+hỏi)?|Question)\s*(\d+)(?:\s*[.:)\-–—]\s*|\s+|$)|(\d+)\s*(?:\.(?!\d)|\)|[:\-–—](?=\s|$))\s*)(.*)$/i

// Nhận diện lựa chọn ở đầu dòng hoặc nằm cùng một dòng.
// Dấu :/- chỉ nhận chữ hoa; dạng . / ) / (A) nhận cả chữ thường.
const optionPattern =
  /(?:^([A-F])\s*[:\-–—]|(?:^|[ \t])(?:\(([A-Fa-f])\)|([A-Fa-f])[.)]|([A-F])[:\-–—](?=\s)))/g

// Phần đầu của dòng đáp án; phần còn lại được phân tích bởi parseAnswerLetters.
const answerPrefixPattern =
  /^(?:Đáp\s+án(?:\s+đúng)?|Answer|Correct\s+answer)(?:\s+(?:là|is))?(\s*[:.\-–—]\s*|\s+)(.*)$/i

// Dòng chỉ gồm một ký tự đáp án, ví dụ "B" hoặc "B.".
const loneAnswerPattern = /^[A-F][.)]?$/i

// Nhận diện giải thích đáp án.
const explanationPattern =
  /^(?:Giải\s+thích|Lời\s+giải|Explanation)\s*[:\-–—]\s*(.*)$/i

// Nhận diện tiêu đề bảng đáp án.
const answerKeyPattern =
  /^(?:Bảng\s+đáp\s+án|Đáp\s+án(?:\s+tham\s+khảo)?|Answer(?:\s+key)?)\s*:?\s*$/i

// Nhận diện các dòng không thuộc nội dung câu hỏi.
const ignoredLinePattern =
  /^(?:HẾT|THE END|---+|===+|Trang\s+\d+(?:\s*\/\s*\d+)?|Page\s+\d+(?:\s*of\s*\d+)?)$/i

// Chuẩn hóa khoảng trắng thường gặp khi trích xuất PDF, giữ nguyên nội dung công thức.
const prepareText = (text: string): string =>
  normalizeText(text)
    .replace(/\f/g, '\n')
    .replace(/[\u2000-\u200A\u202F\u3000]/g, ' ')
    .replace(/[\uFF01-\uFF5E]/g, (char) =>
      String.fromCharCode(char.charCodeAt(0) - 0xfee0),
    )

    // Chuẩn hóa định dạng câu hỏi có mã HA trong đề thi.
    // Ví dụ: Câu 67< HA(67) > : -> Câu 67:
    .replace(
      /^(Câu[ \t]*\d+)[ \t]*<[ \t]*HA[ \t]*\([ \t]*\d+[ \t]*\)[ \t]*>[ \t]*:/gim,
      '$1:',
    )

const appendContent = (current: string, addition: string): string => {
  return current ? `${current}\n${addition}`.trim() : addition.trim()
}

const getRawLabel = (match: RegExpExecArray): string =>
  match[1] ?? match[2] ?? match[3] ?? match[4]

const getLabel = (match: RegExpExecArray): string =>
  getRawLabel(match).toUpperCase()

const isLowerCaseLabel = (match: RegExpExecArray): boolean => {
  const raw = getRawLabel(match)

  return raw === raw.toLowerCase()
}

// Một dãy lựa chọn phải thống nhất kiểu chữ (tránh nhầm "e.g." thành lựa chọn E).
const isSameCase = (a: RegExpExecArray, b: RegExpExecArray): boolean =>
  isLowerCaseLabel(a) === isLowerCaseLabel(b)

// Chỉ tin đáp án có ký hiệu rõ ràng. Nội dung sau ký hiệu được đối chiếu
// với lựa chọn thực tế, tránh tự nhận "A. hoặc B" là A.
type AnswerReading = {
  letters: string[]
  description?: string
  invalid: boolean
}

const parseAnswerLetters = (text: string): AnswerReading => {
  const rest = text.trim()
  const parts = rest
    .split(/\s*[,;/&+]\s*|\s+(?:và|and|hoặc|or)\s+/i)
    .map((part) => part.trim())

  if (parts.every((part) => /^[A-F][.)]?$/i.test(part))) {
    return {
      letters: parts.map((part) => part[0].toUpperCase()),
      invalid: false,
    }
  }

  if (/^[A-F][.)]?\s*(?:hoặc|or|và|and)\s+[A-F]\b/i.test(rest)) {
    return { letters: [], invalid: true }
  }

  const described = rest.match(/^([A-F])\s*[.)\-–—:]\s*(\S.*)$/i)

  if (described) {
    return {
      letters: [described[1].toUpperCase()],
      description: described[2],
      invalid: false,
    }
  }

  return { letters: [], invalid: true }
}

const parseAnswerLine = (line: string): AnswerReading | null => {
  const match = line.match(answerPrefixPattern)
  if (!match) return null

  const [, separator, rest] = match
  const explicitSeparator = /[:.\-–—]/.test(separator)
  const reading = parseAnswerLetters(rest)

  // "Đáp án nào ..." hoặc "Answer the question" là nội dung, không phải đáp án.
  // Khi thiếu dấu phân cách, chỉ nhận ký hiệu/chuỗi ký hiệu rõ ràng.
  if (!explicitSeparator) {
    if (!/^[A-F](?:$|[\s.,;:)/&+–—-])/i.test(rest)) return null
    if (reading.invalid && !/^[A-F][.)]/i.test(rest)) return null
  }

  return reading
}

// Kiểm tra từng mục độc lập. Ví dụ 1.A 2.Z giữ A của câu 1,
// nhưng cảnh báo câu 2. Phần dư của một mục không được bỏ qua.
const parseAnswerKeyLine = (line: string) => {
  const pattern = /(?:^|(?<=[\s,;|]))(?:Câu\s*)?(\d+)(?:\s*[.):\-–—]\s*|\s+)/gi

  const markers = Array.from(line.matchAll(pattern))

  return markers.map((marker, index) => {
    const start = marker.index + marker[0].length
    const end = markers[index + 1]?.index ?? line.length
    const answer = line.slice(start, end).replace(/^[\s,;|]+|[\s,;|]+$/g, '')
    const validPrefix =
      index !== 0 || /^[\s,;|]*$/.test(line.slice(0, marker.index))

    return {
      number: Number(marker[1]),
      answer: answer.toUpperCase(),
      valid: validPrefix && /^[A-F]$/i.test(answer),
    }
  })
}

// Tách nhiều lựa chọn nằm trên cùng một dòng.
const parseOptionsFromLine = (
  line: string,
  inQuestion = false,
  explicitLabelsBelow = new Set<string>(),
): LineOption[] => {
  const candidates = Array.from(line.matchAll(optionPattern)).filter(
    (match) => !inQuestion || match.index !== 0,
  )

  const hasStrongSeparator = (match: RegExpExecArray) =>
    match.index === 0 ||
    match[0].startsWith('\t') ||
    /[ \t]/.test(line[match.index - 1] ?? '')

  const collectMatches = (markers: RegExpExecArray[]) => {
    const start = markers.findIndex((match) =>
      inQuestion ? getLabel(match) === 'A' : match.index === 0,
    )

    if (start < 0) return []

    const matches = [markers[start]]

    for (const candidate of markers.slice(start + 1)) {
      const previous = matches[matches.length - 1]
      const expected = String.fromCharCode(getLabel(previous).charCodeAt(0) + 1)

      if (
        getLabel(candidate) === expected &&
        !explicitLabelsBelow.has(expected) &&
        isSameCase(candidate, matches[0])
      ) {
        matches.push(candidate)
      }
    }

    return matches
  }

  const toOptions = (matches: RegExpExecArray[]): LineOption[] =>
    matches.map((match, index) => {
      const start = match.index + match[0].length
      const end =
        index + 1 < matches.length ? matches[index + 1].index : line.length

      return {
        label: getLabel(match),
        content: line.slice(start, end).trim(),
        index: match.index,
      }
    })

  // Ưu tiên cách tách cũ: hai dấu cách hoặc một Tab.
  const strongMatches = collectMatches(candidates.filter(hasStrongSeparator))

  // Fallback: hỗ trợ lựa chọn phân cách bằng một dấu cách.
  const start = candidates.findIndex((match) =>
    inQuestion ? getLabel(match) === 'A' : match.index === 0,
  )

  const inlineMatches = start < 0 ? [] : candidates.slice(start)

  const validSequence =
    inlineMatches.length >= 2 &&
    inlineMatches.every(
      (match, index) =>
        !explicitLabelsBelow.has(getLabel(match)) &&
        isSameCase(match, inlineMatches[0]) &&
        (index === 0 ||
          getLabel(match).charCodeAt(0) ===
            getLabel(inlineMatches[index - 1]).charCodeAt(0) + 1),
    )

  if (validSequence && inlineMatches.length > strongMatches.length) {
    const options = toOptions(inlineMatches)

    // Với hai lựa chọn cách một khoảng trắng, chỉ mở rộng khi có
    // dấu hiệu mạnh: cặp số, Có/Không, Đúng/Sai hoặc hai nhãn trong ngoặc.
    const pair = options.map((option) => option.content.toLowerCase()).join('|')
    const clearPair =
      options.length >= 3 ||
      options.every((option) =>
        /^[+-]?\d+(?:[.,]\d+)?%?$/.test(option.content),
      ) ||
      /^(?:có\|không|không\|có|đúng\|sai|sai\|đúng|yes\|no|no\|yes|true\|false|false\|true)$/.test(
        pair,
      ) ||
      inlineMatches.every((match) => Boolean(match[2]))

    if (clearPair && options.every((option) => option.content.length > 0)) {
      return options
    }
  }

  return toOptions(strongMatches)
}

// Kết quả phân loại từng dòng, tính một lần để các bước nhìn trước không phải chạy lại regex.
type LineInfo = {
  sourceLine: number
  text: string
  question: RegExpMatchArray | null
  answerReading: AnswerReading | null
  isAnswerKey: boolean
  isExplanation: boolean
  /** Nhãn lựa chọn đầu tiên nếu dòng bắt đầu bằng một lựa chọn. */
  startLabel: string | null
  /** Nhãn đầu dòng viết thường, ví dụ "a." hoặc "b)". */
  startsWithLowerCase: boolean
  options: LineOption[]
}

// PDF đôi khi đặt đáp án ngay sau lựa chọn cuối. Chỉ tách khi
// có nhãn lựa chọn phía trước và hậu tố đáp án là một ký hiệu rõ ràng.
const splitInlineAnswer = (line: string): string[] => {
  const suffix = line.match(
    /[ \t]+((?:Đáp\s+án(?:\s+đúng)?|Answer|Correct\s+answer)(?:\s+(?:là|is))?\s*[:.\-–—]\s*[A-F][.)]?\s*)$/i,
  )

  if (!suffix || suffix.index === undefined) return [line]

  const before = line.slice(0, suffix.index).trim()
  const question = before.match(questionPattern)
  if (
    !parseOptionsFromLine(before).length &&
    !(question && parseOptionsFromLine(question[3], true).length >= 2)
  ) {
    return [line]
  }

  return [before, suffix[1]]
}

const buildLineInfos = (lines: string[]): LineInfo[] =>
  lines.flatMap((rawLine, index) =>
    splitInlineAnswer(rawLine.trim()).map((text) => {
      const firstMarker = text.matchAll(optionPattern).next().value
      const startMarker = firstMarker?.index === 0 ? firstMarker : null

      return {
        sourceLine: index + 1,
        text,
        question: text.match(questionPattern),
        answerReading: parseAnswerLine(text),
        isAnswerKey: answerKeyPattern.test(text),
        isExplanation: explanationPattern.test(text),
        startLabel: startMarker ? getLabel(startMarker) : null,
        startsWithLowerCase: startMarker
          ? isLowerCaseLabel(startMarker)
          : false,
        options: parseOptionsFromLine(text),
      }
    }),
  )

const findNextNonEmpty = (infos: LineInfo[], from: number): number => {
  for (let i = from + 1; i < infos.length; i++) {
    if (infos[i].text) return i
  }

  return -1
}

const getExplicitLabelsBelow = (infos: LineInfo[], index: number) => {
  const labels = new Set<string>()
  const heading = infos[index].question
  const explicitHeading = Boolean(heading?.[1])
  const headingNumber = heading ? Number(heading[1] ?? heading[2]) : 0
  let numberedList = false

  for (let i = index + 1; i < infos.length; i++) {
    const info = infos[i]

    if (
      info.question?.[1] ||
      info.answerReading ||
      info.isAnswerKey ||
      info.isExplanation
    ) {
      break
    }

    if (info.question) {
      // Chỉ nhìn qua danh sách đánh số trong thân câu có tiền tố Câu/Question.
      // Từ dòng lựa chọn, hoặc khi gặp câu số trần kế tiếp, phải dừng.
      const number = Number(info.question[2])
      if (
        !explicitHeading ||
        labels.size > 0 ||
        (!numberedList && number === headingNumber + 1) ||
        parseOptionsFromLine(info.question[3], true).length >= 2
      ) {
        break
      }
      numberedList = true
      continue
    }

    if (info.startLabel) labels.add(info.startLabel)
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
const hasOptionsBelow = (infos: LineInfo[], index: number) => {
  let firstLabel: string | undefined

  for (let i = index + 1; i < infos.length; i++) {
    const info = infos[i]

    if (
      info.question ||
      info.isAnswerKey ||
      info.answerReading ||
      info.isExplanation
    )
      return false

    if (info.options[0]?.index !== 0) continue

    for (const option of info.options) {
      firstLabel ??= option.label

      if (option.label !== firstLabel) return true
    }
  }

  return false
}

// Đề có ý nhỏ a., b. trong nội dung rồi mới đến lựa chọn A., B.:
// tìm dòng bắt đầu bằng lựa chọn viết hoa trước câu hỏi tiếp theo.
const hasUpperCaseOptionsBelow = (infos: LineInfo[], index: number) => {
  for (let i = index + 1; i < infos.length; i++) {
    const info = infos[i]

    if (
      info.question ||
      info.isAnswerKey ||
      info.answerReading ||
      info.isExplanation
    )
      return false

    if (info.startLabel && !info.startsWithLowerCase) return true
  }

  return false
}

// Kiểm tra một câu hỏi đã đọc xong và trả về danh sách cảnh báo.
const validateQuestion = (
  question: RawQuestion,
  answers: string[],
  duplicatedNumber: boolean,
): string[] => {
  const messages: string[] = []
  const answer = answers.length === 1 ? answers[0] : null

  if (duplicatedNumber) {
    messages.push('Số thứ tự câu hỏi bị trùng')
  }

  if (question.invalidAnswer) {
    messages.push('Dòng đáp án hoặc bảng đáp án không hợp lệ, cần kiểm tra lại')
  }

  if (answers.length === 0 && !question.invalidAnswer) {
    messages.push("Không có dòng 'Đáp án' hợp lệ")
  } else if (answers.length > 1) {
    messages.push('Có nhiều đáp án khác nhau, cần kiểm tra lại')
  }

  const matchedOptions = question.options.filter(
    (option) => option.label === answer,
  )

  if (answer && matchedOptions.length !== 1) {
    messages.push('Đáp án không khớp duy nhất với 1 lựa chọn')
  }

  if (question.options.length < 2 || question.options.length > 6) {
    messages.push('Phải có từ 2 đến 6 lựa chọn')
  }

  const labels = question.options.map((option) => option.label)
  const hasDuplicateLabels = new Set(labels).size !== labels.length

  if (hasDuplicateLabels) {
    messages.push('Có lựa chọn bị trùng ký hiệu')
  } else if (labels.some((label, i) => label !== String.fromCharCode(65 + i))) {
    messages.push('Ký hiệu lựa chọn không liên tục hoặc sai thứ tự')
  }

  if (!question.content.trim()) {
    messages.push('Nội dung câu hỏi bị thiếu')
  }

  if (question.content.length > 5000) {
    messages.push('Nội dung câu hỏi vượt quá 5000 ký tự')
  }

  if (question.options.some((option) => !option.content.trim())) {
    messages.push('Có lựa chọn bị thiếu nội dung')
  }

  if (question.options.some((option) => option.content.length > 1000)) {
    messages.push('Nội dung lựa chọn vượt quá 1000 ký tự')
  }

  if (question.explanation.length > 5000) {
    messages.push('Giải thích vượt quá 5000 ký tự')
  }

  return messages
}

const addUnique = (list: string[], value: string) => {
  if (!list.includes(value)) list.push(value)
}

export const parseQuestionsFromText = (text: string) => {
  const questions: ParsedQuestion[] = []
  const warnings: ParseWarning[] = []
  const skippedLines: SkippedLine[] = []
  const rawQuestions: RawQuestion[] = []

  const answerKey = new Map<number, string[]>()
  const invalidKeyNumbers = new Set<number>()

  const infos = buildLineInfos(prepareText(text).split('\n'))

  let currentQuestion: RawQuestion | null = null
  let target: ParseTarget = 'none'
  let readingAnswerKey = false
  let skipUntil = -1

  const sourceRanges: {
    startLine: number
    endLine: number
  }[] = []

  const finishQuestion = (endLine = infos.at(-1)?.sourceLine ?? 0) => {
    if (!currentQuestion) return

    sourceRanges.push({
      startLine: currentQuestion.startLine,
      endLine,
    })

    rawQuestions.push(currentQuestion)

    currentQuestion = null
    target = 'none'
  }

  const addAnswerKey = (number: number, answer: string) => {
    const answers = answerKey.get(number) ?? []

    addUnique(answers, answer)
    answerKey.set(number, answers)
  }

  for (const [index, info] of infos.entries()) {
    if (index <= skipUntil) continue

    const line = info.text

    if (!line) continue
    if (ignoredLinePattern.test(line)) continue

    // Tiêu đề "Đáp án" có thể mở đầu bảng đáp án cuối đề,
    // hoặc đứng riêng một dòng rồi mới đến ký tự đáp án của câu hiện tại.
    if (info.isAnswerKey) {
      const nextIndex = findNextNonEmpty(infos, index)
      const afterIndex = nextIndex < 0 ? -1 : findNextNonEmpty(infos, nextIndex)

      const isLoneAnswer = (i: number) =>
        i >= 0 && loneAnswerPattern.test(infos[i].text)

      if (
        currentQuestion &&
        /^(?:Đáp\s+án|Answer)\s*:?$/i.test(line) &&
        isLoneAnswer(nextIndex) &&
        !isLoneAnswer(afterIndex)
      ) {
        addUnique(
          currentQuestion.answers,
          infos[nextIndex].text[0].toUpperCase(),
        )

        target = 'none'
        skipUntil = nextIndex

        continue
      }

      finishQuestion(info.sourceLine - 1)
      readingAnswerKey = true
      continue
    }

    if (readingAnswerKey) {
      const entries = parseAnswerKeyLine(line)
      const allValid =
        entries.length > 0 && entries.every((entry) => entry.valid)
      const newQuestion =
        info.question &&
        (hasOptionsBelow(infos, index) ||
          getInlineOptions(info.question[3], new Set<string>()).length > 0)

      if (!allValid && newQuestion) {
        readingAnswerKey = false
      } else {
        for (const entry of entries) {
          if (entry.valid) addAnswerKey(entry.number, entry.answer)
          else invalidKeyNumbers.add(entry.number)
        }

        if (!allValid) {
          if (entries.length === 0 && info.question) {
            invalidKeyNumbers.add(Number(info.question[1] ?? info.question[2]))
          }
          skippedLines.push({ line: info.sourceLine, text: line })
        }

        continue
      }
    }

    // Nhận diện câu hỏi mới.
    const questionMatch = info.question
    const content = questionMatch?.[3].trim() ?? ''
    const inlineOptions = questionMatch
      ? getInlineOptions(content, getExplicitLabelsBelow(infos, index))
      : []

    const isExplicitQuestion = Boolean(questionMatch?.[1])
    const isInsideQuestionWithoutOptions =
      currentQuestion !== null &&
      currentQuestion.options.length === 0 &&
      target === 'question'

    let startsQuestion = false

    if (questionMatch) {
      const hasOptions = () =>
        inlineOptions.length > 0 || hasOptionsBelow(infos, index)

      if (isExplicitQuestion) {
        startsQuestion = true
      } else if (isInsideQuestionWithoutOptions) {
        // Câu có tiền tố "Câu" có thể chứa danh sách đánh số.
        // Hai câu chỉ đánh số 1., 2. phải được giữ riêng kể cả câu trước thiếu lựa chọn.
        startsQuestion =
          !currentQuestion?.explicitNumber ||
          inlineOptions.length > 0 ||
          (!currentQuestion.numberedList &&
            Number(questionMatch[2]) === currentQuestion.number + 1 &&
            hasOptionsBelow(infos, index))

        if (!startsQuestion && currentQuestion) {
          currentQuestion.numberedList = true
        }
      } else if (target === 'explanation') {
        startsQuestion = hasOptions()
      } else if (
        target === 'option' &&
        currentQuestion !== null &&
        Number(questionMatch[2]) !== currentQuestion.number + 1
      ) {
        // Dòng "4. ..." nằm giữa các lựa chọn mà số không nối tiếp câu trước
        // và phía dưới không có lựa chọn: coi là phần nội dung của lựa chọn.
        startsQuestion = hasOptions()
      } else {
        startsQuestion = true
      }
    }

    if (questionMatch && startsQuestion) {
      finishQuestion(info.sourceLine - 1)

      const number = Number(questionMatch[1] ?? questionMatch[2])

      currentQuestion = {
        startLine: info.sourceLine,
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
        invalidAnswer: false,
        describedAnswers: [],
        explicitNumber: isExplicitQuestion,
        numberedList: false,
        explanation: '',
      }

      target = currentQuestion.options.length > 0 ? 'option' : 'question'

      continue
    }

    if (!currentQuestion) {
      skippedLines.push({ line: info.sourceLine, text: line })
      continue
    }

    // Nhận diện đáp án của câu hỏi hiện tại.
    if (info.answerReading) {
      if (info.answerReading.invalid) currentQuestion.invalidAnswer = true

      for (const answer of info.answerReading.letters) {
        if (info.answerReading.description) {
          currentQuestion.describedAnswers.push({
            label: answer,
            content: info.answerReading.description,
          })
        }
        addUnique(currentQuestion.answers, answer)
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

    // Nhãn chữ thường chỉ là lựa chọn khi câu không có lựa chọn viết hoa.
    // Ngược lại, "a. ...", "b) ..." là ý nhỏ thuộc nội dung câu hỏi.
    if (
      target === 'question' &&
      info.startsWithLowerCase &&
      hasUpperCaseOptionsBelow(infos, index)
    ) {
      currentQuestion.content = appendContent(currentQuestion.content, line)
      continue
    }

    // Nhận diện một hoặc nhiều lựa chọn.
    let options = target === 'explanation' ? [] : info.options

    if (options.length > 1) {
      options = parseOptionsFromLine(
        line,
        false,
        getExplicitLabelsBelow(infos, index),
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
        skippedLines.push({ line: info.sourceLine, text: line })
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

    const duplicatedNumber =
      (questionNumberCounts.get(question.number) ?? 0) > 1

    const keyAnswers = duplicatedNumber
      ? []
      : (answerKey.get(question.number) ?? [])

    const comparable = (value: string) =>
      value
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/[.,;:!?]+$/g, '')

    const descriptionMatches = (first: string, second: string) => {
      const a = comparable(first)
      const b = comparable(second)
      return (
        Boolean(a && b) &&
        (a === b || a.startsWith(b + ' ') || b.startsWith(a + ' '))
      )
    }

    if (invalidKeyNumbers.has(question.number)) question.invalidAnswer = true

    for (const described of question.describedAnswers) {
      const matches = question.options.some(
        (option) =>
          option.label === described.label &&
          descriptionMatches(option.content, described.content),
      )

      if (!matches) {
        question.invalidAnswer = true
        warnings.push({
          index,
          number: question.number,
          message: `Nội dung sau đáp án khác với lựa chọn ${described.label}, cần kiểm tra lại`,
        })
      }
    }

    const answers = [...new Set([...question.answers, ...keyAnswers])]
    const answer =
      answers.length === 1 && !question.invalidAnswer ? answers[0] : null

    for (const message of validateQuestion(
      question,
      answers,
      duplicatedNumber,
    )) {
      warnings.push({ index, number: question.number, message })
    }

    const matchedOptions = question.options.filter(
      (option) => option.label === answer,
    )

    const labels = question.options.map((option) => option.label)
    const hasDuplicateLabels = new Set(labels).size !== labels.length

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
    skippedLines,
    sourceRanges,
  }
}
