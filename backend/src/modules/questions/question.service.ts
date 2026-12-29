import { NotFoundError } from '../../lib/errors.js'
import { subjectService } from '../subjects/subject.service.js'
import { QuestionRepository } from './question.repository.js'
import type { QuestionWithOptions } from './question.repository.js'
import type {
  BulkCreateQuestions,
  CreateQuestion,
  ListQuestionsQuery,
  UpdateQuestion,
} from './question.schema.js'
import { normalizeQuestionImageList } from '../../lib/question-image.js'

class QuestionService {
  constructor(private readonly questionRepository: QuestionRepository) {}

  toQuestion(question: QuestionWithOptions) {
    const { answerOptions, ...rest } = question
    return { ...rest, options: answerOptions }
  }

  async findAll(userId: number, subjectId: number, query: ListQuestionsQuery) {
    await subjectService.checkSubject(userId, subjectId)
    const { rows, total } = await this.questionRepository.findManyBySubjectId(
      subjectId,
      query,
    )
    return { questions: rows.map((row) => this.toQuestion(row)), total }
  }

  async getImage(userId: number, imageId: number) {
    const image = await this.questionRepository.findImageById(userId, imageId)

    if (!image) {
      throw new NotFoundError('Không tìm thấy hình minh họa')
    }

    return image.data
  }

  async create(userId: number, subjectId: number, data: CreateQuestion) {
    await subjectService.checkSubject(userId, subjectId)
    const question = await this.questionRepository.create(subjectId, data)
    return this.toQuestion(question)
  }

  async bulkCreate(
    userId: number,
    subjectId: number,
    data: BulkCreateQuestions,
  ) {
    // Kiểm tra môn trước: sai môn thì trả 404, chưa ghi gì vào DB
    await subjectService.checkSubject(userId, subjectId)
    const questions = await this.questionRepository.bulkCreate(
      subjectId,
      data.questions,
    )
    return {
      createdCount: questions.length,
      questions: questions.map((question) => this.toQuestion(question)),
    }
  }

  async findById(userId: number, questionId: number) {
    const question = await this.questionRepository.findOneById(
      userId,
      questionId,
    )
    if (!question) throw new NotFoundError('Câu hỏi không tồn tại')
    return this.toQuestion(question)
  }

  async findByIds(userId: number, questionIds: number[]) {
    const uniqueIds = [...new Set(questionIds)]
    const questions = await this.questionRepository.findManyByIds(
      userId,
      uniqueIds,
    )

    if (questions.length !== uniqueIds.length) {
      throw new NotFoundError('Có câu hỏi không tồn tại')
    }

    const questionById = new Map(
      questions.map((question) => [question.id, this.toQuestion(question)]),
    )

    return questionIds.map((questionId) => {
      const question = questionById.get(questionId)
      if (!question) {
        throw new NotFoundError('Có câu hỏi không tồn tại')
      }
      return question
    })
  }

  async update(userId: number, questionId: number, data: UpdateQuestion) {
    await this.findById(userId, questionId)

    const { images, ...rest } = data
    const processedImages =
      images !== undefined
        ? await normalizeQuestionImageList(images)
        : undefined

    const updatedQuestion = await this.questionRepository.update(
      questionId,
      rest,
      processedImages,
    )
    return this.toQuestion(updatedQuestion)
  }

  async delete(userId: number, questionId: number) {
    await this.findById(userId, questionId)
    await this.questionRepository.delete(questionId)
  }
}

export const questionService = new QuestionService(new QuestionRepository())
