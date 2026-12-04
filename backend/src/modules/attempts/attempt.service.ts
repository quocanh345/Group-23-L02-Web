import type {
  AnswerOption,
  Attempt,
  AttemptAnswer,
  Question,
  QuestionSet,
} from '../../generated/prisma/client.js'
import { AppError, NotFoundError } from '../../lib/errors.js'
import { questionSetService } from '../question-sets/question-set.service.js'
import { AttemptRepository } from './attempt.repository.js'
import type { CreateAttempt } from './attempt.schema.js'

// Chỉ các trường cần để hiển thị một câu và đáp án của nó
type QuestionInSet = Pick<
  Question,
  'id' | 'content' | 'topic' | 'difficulty' | 'explanation'
> & {
  position: number
  options: Pick<AnswerOption, 'id' | 'content' | 'position' | 'isCorrect'>[]
}

type SetWithQuestions = Pick<QuestionSet, 'id' | 'title' | 'type'> & {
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
      id: attempt.id,
      set: { id: set.id, title: set.title, type: set.type },
      mode: attempt.mode,
      status: submitted ? 'submitted' : 'in_progress',
      timeLimitSec: attempt.timeLimitSec,
      startedAt: attempt.startedAt,
      submittedAt: attempt.submittedAt,
      score: attempt.score === null ? null : attempt.score.toNumber(),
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

  async findById(userId: number, id: number) {
    const attempt = await this.attemptRepository.findOneById(userId, id)

    if (!attempt) {
      throw new NotFoundError('Lượt làm bài không tồn tại')
    }

    // Câu hỏi lấy theo đề hiện tại, theo thứ tự trong đề
    const set = await questionSetService.findById(userId, attempt.setId)

    return this.toDetail(attempt, set, attempt.answers)
  }
}

export const attemptService = new AttemptService(new AttemptRepository())
