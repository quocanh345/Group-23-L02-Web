import type {
  AnswerOption,
  Attempt,
  Question,
  QuestionSet,
} from '../../generated/prisma/client.js'
import { AppError } from '../../lib/errors.js'
import { questionSetService } from '../question-sets/question-set.service.js'
import { AttemptRepository } from './attempt.repository.js'
import type { CreateAttempt } from './attempt.schema.js'

// Chỉ các trường cần để hiển thị một câu khi làm bài
type QuestionInSet = Pick<
  Question,
  'id' | 'content' | 'topic' | 'difficulty'
> & {
  position: number
  options: Pick<AnswerOption, 'id' | 'content' | 'position'>[]
}

type SetWithQuestions = Pick<QuestionSet, 'id' | 'title' | 'type'> & {
  questions: QuestionInSet[]
}

class AttemptService {
  constructor(private readonly attemptRepository: AttemptRepository) {}

  // Liệt kê từng trường, không dùng ...question hay ...option: câu lấy từ đề
  // có cả isCorrect, explanation, source, sourceExcerpt, chép theo là lộ đáp án
  toAttemptQuestion(
    question: QuestionInSet,
    selectedOptionId: number | null = null,
  ) {
    return {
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
      selectedOptionId,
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

  private toDetail(attempt: Attempt, set: SetWithQuestions) {
    return {
      id: attempt.id,
      set: { id: set.id, title: set.title, type: set.type },
      mode: attempt.mode,
      status: attempt.submittedAt ? 'submitted' : 'in_progress',
      timeLimitSec: attempt.timeLimitSec,
      startedAt: attempt.startedAt,
      submittedAt: attempt.submittedAt,
      score: attempt.score === null ? null : attempt.score.toNumber(),
      remainingSec: this.getRemainingSec(attempt),
      totalQuestions: set.questions.length,
      // Lượt mới tạo chưa nộp nên chưa có số câu đúng
      correctCount: null,
      questions: set.questions.map((question) =>
        this.toAttemptQuestion(question),
      ),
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
}

export const attemptService = new AttemptService(new AttemptRepository())
