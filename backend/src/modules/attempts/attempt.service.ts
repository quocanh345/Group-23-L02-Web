import type {
  AnswerOption,
  Attempt,
  AttemptAnswer,
  Question,
  QuestionSet,
} from '../../generated/prisma/client.js'
import { AppError, NotFoundError } from '../../lib/errors.js'
import { questionSetService } from '../question-sets/question-set.service.js'
import {
  AttemptRepository,
  type LockedAttemptTiming,
} from './attempt.repository.js'
import type {
  CreateAttempt,
  CreateAnswer,
  ListAttemptsQuery,
} from './attempt.schema.js'

// Thời gian bù độ trễ mạng sau khi hết giờ thi thử (docs/api.md mục 7)
const TIME_GRACE_SEC = 30

// Chỉ các trường cần để hiển thị một câu và đáp án của nó
type QuestionInSet = Pick<
  Question,
  'id' | 'content' | 'topic' | 'difficulty' | 'explanation'
> & {
  position: number

  images: {
    id: number
    position: number
  }[]

  options: Pick<AnswerOption, 'id' | 'content' | 'position' | 'isCorrect'>[]
}

type SetWithQuestions = Pick<
  QuestionSet,
  'id' | 'subjectId' | 'title' | 'type'
> & {
  questions: QuestionInSet[]
}

// Câu trả lời đã lưu của một câu trong lượt làm bài
type SavedAnswer = Pick<
  AttemptAnswer,
  'questionId' | 'selectedOptionId' | 'isCorrect'
>

class AttemptService {
  constructor(private readonly attemptRepository: AttemptRepository) {}

  // Liệt kê từng trường, không dùng ...question hay ...option: câu lấy từ đề
  // có cả isCorrect, explanation, source, sourceExcerpt, chép theo là lộ đáp án
  toAttemptQuestion(
    question: QuestionInSet,
    answer: SavedAnswer | undefined,
    showAnswer: boolean,
  ) {
    const base = {
      id: question.id,
      position: question.position,
      content: question.content,
      images: question.images,
      topic: question.topic,
      difficulty: question.difficulty,
      options: question.options.map((option) => ({
        id: option.id,
        content: option.content,
        position: option.position,
      })),
      selectedOptionId: answer?.selectedOptionId ?? null,
    }

    // Chưa được xem đáp án: ba trường dưới phải không xuất hiện, không phải null
    if (!showAnswer) return base

    return {
      ...base,
      // Lấy kết quả đã lưu lúc trả lời, không tính lại theo đáp án hiện tại
      isCorrect: answer?.isCorrect ?? false,
      // Mỗi câu luôn có đúng 1 đáp án đúng (kiểm tra lúc tạo, sửa câu)
      correctOptionId:
        question.options.find((option) => option.isCorrect)?.id ?? null,
      explanation: question.explanation,
    }
  }

  // Chỉ thi thử chưa nộp mới có thời gian còn lại; không âm, không vượt giới hạn
  private getRemainingSec(attempt: Attempt): number | null {
    if (
      attempt.mode !== 'exam' ||
      attempt.timeLimitSec === null ||
      attempt.submittedAt !== null
    ) {
      return null
    }
    const elapsedSec = Math.floor(
      (Date.now() - attempt.startedAt.getTime()) / 1000,
    )
    return Math.min(
      attempt.timeLimitSec,
      Math.max(0, attempt.timeLimitSec - elapsedSec),
    )
  }

  // Khác getRemainingSec (về 0 đúng lúc hết giờ): cho thêm 30 giây bù độ trễ
  // mạng, câu chọn ở giây cuối vẫn được lưu. Ôn tập không giới hạn thời gian
  private isTimeExpired(attempt: LockedAttemptTiming): boolean {
    if (attempt.mode !== 'exam' || attempt.timeLimitSec === null) return false

    const deadline =
      attempt.startedAt.getTime() +
      (attempt.timeLimitSec + TIME_GRACE_SEC) * 1000
    return Date.now() > deadline
  }

  // hàm toSummary trả lại 8 trường đầu của toDetail
  private toSummary(
    attempt: Attempt,
    set: Omit<SetWithQuestions, 'questions' | 'createdAt'>,
  ) {
    return {
      id: attempt.id,
      set: {
        id: set.id,
        subjectId: set.subjectId,
        title: set.title,
        type: set.type,
      },
      mode: attempt.mode,
      status: attempt.submittedAt !== null ? 'submitted' : 'in_progress',
      timeLimitSec: attempt.timeLimitSec,
      startedAt: attempt.startedAt,
      submittedAt: attempt.submittedAt,
      score: attempt.score === null ? null : attempt.score.toNumber(),
    }
  }

  private toDetail(
    attempt: Attempt,
    set: SetWithQuestions,
    answers: SavedAnswer[] = [],
  ) {
    const answerByQuestion = new Map(
      answers.map((answer) => [answer.questionId, answer]),
    )
    const submitted = attempt.submittedAt !== null

    return {
      ...this.toSummary(attempt, set),
      remainingSec: this.getRemainingSec(attempt),
      totalQuestions: set.questions.length,
      // Đếm trên các câu đang hiển thị, không đếm thẳng answers: câu đã bị bỏ
      // khỏi đề vẫn còn câu trả lời trong DB
      correctCount: submitted
        ? set.questions.filter(
            (question) => answerByQuestion.get(question.id)?.isCorrect,
          ).length
        : null,
      questions: set.questions.map((question) => {
        const answer = answerByQuestion.get(question.id)
        // Được xem đáp án khi đã nộp, hoặc ôn tập và câu đã được trả lời
        const showAnswer =
          submitted || (attempt.mode === 'practice' && answer !== undefined)
        return this.toAttemptQuestion(question, answer, showAnswer)
      }),
    }
  }

  // Lượt làm bài gồm toàn bộ câu của đề, theo thứ tự trong đề
  async create(userId: number, data: CreateAttempt) {
    // Ném 404 nếu đề không tồn tại hoặc thuộc môn của người khác
    const set = await questionSetService.findById(userId, data.setId)

    if (set.questions.length === 0) {
      throw new AppError('EMPTY_QUESTION_SET', 'Đề chưa có câu hỏi nào')
    }

    const attempt = await this.attemptRepository.create(userId, data)

    return this.toDetail(attempt, set)
  }

  // Thứ tự kiểm tra theo docs/api.md: lượt (404) → đã nộp → hết giờ → câu, đáp án
  async createAnswer(userId: number, attemptId: number, data: CreateAnswer) {
    const attempt = await this.attemptRepository.findOneById(userId, attemptId)

    if (!attempt) {
      throw new NotFoundError('Lượt làm bài không tồn tại')
    }
    if (attempt.submittedAt !== null) {
      throw new AppError(
        'ATTEMPT_ALREADY_SUBMITTED',
        'Lượt làm bài đã nộp, không thể trả lời',
      )
    }
    if (this.isTimeExpired(attempt)) {
      throw new AppError(
        'TIME_EXPIRED',
        'Thời gian làm bài đã hết, không thể trả lời',
      )
    }

    // Câu lấy theo đề hiện tại, giống khi xem lượt làm bài
    const set = await questionSetService.findById(userId, attempt.setId)
    const question = set.questions.find((item) => item.id === data.questionId)

    if (!question) {
      throw new AppError('VALIDATION_ERROR', 'Dữ liệu không hợp lệ', [
        {
          field: 'questionId',
          message: 'Câu hỏi không thuộc đề của lượt làm bài',
        },
      ])
    }

    // Server tự chấm; bỏ chọn (null) tính là sai
    let isCorrect = false
    if (data.selectedOptionId !== null) {
      const option = question.options.find(
        (item) => item.id === data.selectedOptionId,
      )
      if (!option) {
        throw new AppError('VALIDATION_ERROR', 'Dữ liệu không hợp lệ', [
          {
            field: 'selectedOptionId',
            message: 'Đáp án không thuộc câu hỏi này',
          },
        ])
      }
      isCorrect = option.isCorrect
    }

    const saved = await this.attemptRepository.createAnswer(
      userId,
      attempt.id,
      question.id,
      data.selectedOptionId,
      isCorrect,
      (locked) => this.isTimeExpired(locked),
    )

    if (saved.kind === 'not_found') {
      throw new NotFoundError('Lượt làm bài không tồn tại')
    }
    if (saved.kind === 'already_submitted') {
      throw new AppError(
        'ATTEMPT_ALREADY_SUBMITTED',
        'Lượt làm bài đã nộp, không thể trả lời',
      )
    }
    if (saved.kind === 'time_expired') {
      throw new AppError(
        'TIME_EXPIRED',
        'Thời gian làm bài đã hết, không thể trả lời',
      )
    }

    const { answer } = saved

    const result = {
      questionId: answer.questionId,
      selectedOptionId: answer.selectedOptionId,
    }

    // Thi thử: chưa nộp thì không lộ đúng sai, ba trường dưới không xuất hiện
    if (attempt.mode === 'exam') return result

    return {
      ...result,
      isCorrect: answer.isCorrect,
      correctOptionId:
        question.options.find((option) => option.isCorrect)?.id ?? null,
      explanation: question.explanation,
    }
  }

  // Thi thử quá giờ vẫn nộp được: câu gửi trễ đã bị createAnswer từ chối
  async submit(userId: number, id: number) {
    const attempt = await this.attemptRepository.findOneById(userId, id)

    if (!attempt) {
      throw new NotFoundError('Lượt làm bài không tồn tại')
    }
    if (attempt.submittedAt !== null) {
      throw new AppError(
        'ATTEMPT_ALREADY_SUBMITTED',
        'Lượt làm bài đã nộp, không thể nộp lại',
      )
    }

    // Số câu đúng và tổng số câu đếm trên cùng danh sách câu đang có trong đề,
    // giống correctCount của toDetail: câu đã bị bỏ khỏi đề không tính
    const set = await questionSetService.findById(userId, attempt.setId)

    const result = await this.attemptRepository.submit(
      userId,
      attempt.id,
      (currentAnswers) => {
        const answeredIds = new Set(currentAnswers.map((a) => a.questionId))
        const correctIds = new Set(
          currentAnswers.filter((a) => a.isCorrect).map((a) => a.questionId),
        )

        const totalQuestions = set.questions.length
        const correctCount = set.questions.filter((q) =>
          correctIds.has(q.id),
        ).length
        // Thang 10, 2 chữ số thập phân. Nhân 1000 trước rồi mới chia để làm tròn
        // trên số nguyên. Đề không còn câu nào (câu bị xóa khỏi ngân hàng) thì 0
        const score =
          totalQuestions === 0
            ? 0
            : Math.round((correctCount * 1000) / totalQuestions) / 100

        const blankQuestionIds = set.questions
          .filter((q) => !answeredIds.has(q.id))
          .map((q) => q.id)

        return { score, blankQuestionIds }
      },
    )

    if (result.kind === 'not_found') {
      throw new NotFoundError('Lượt làm bài không tồn tại')
    }

    // Có yêu cầu nộp khác đến cùng lúc và đã nộp trước
    if (result.kind === 'already_submitted') {
      throw new AppError(
        'ATTEMPT_ALREADY_SUBMITTED',
        'Lượt làm bài đã nộp, không thể nộp lại',
      )
    }

    return this.toDetail(result.attempt, set, result.answers)
  }

  async findById(userId: number, id: number) {
    const attempt = await this.attemptRepository.findOneById(userId, id)

    if (!attempt) {
      throw new NotFoundError('Lượt làm bài không tồn tại')
    }

    // Câu hỏi lấy theo đề hiện tại, theo thứ tự trong đề
    const set = await questionSetService.findById(userId, attempt.setId)

    return this.toDetail(attempt, set, attempt.answers)
  }

  async findAll(userId: number, query: ListAttemptsQuery) {
    const { rows, total } = await this.attemptRepository.findMany(userId, query)
    const returnRows = rows.map((row) => {
      const { set, ...attempt } = row
      return this.toSummary(attempt, set)
    })
    return { rows: returnRows, total }
  }
}

export const attemptService = new AttemptService(new AttemptRepository())
