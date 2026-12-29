import { randomBytes } from 'node:crypto'
import { AppError, NotFoundError } from '../../lib/errors.js'
import { subjectService } from '../subjects/subject.service.js'
import { questionService } from '../questions/question.service.js'
import { prepareQuestionImages } from '../../lib/question-image.js'
import {
  QuestionSetRepository,
  type QuestionSetSummaryRow,
  type QuestionSetDetailRow,
} from './question-set.repository.js'
import type {
  CreateQuestionSet,
  UpdateQuestionSet,
  ListQuestionSetsQuery,
  ImportQuestionSet,
  ShareQuestionSet,
  CloneSharedSet,
} from './question-set.schema.js'

const MAX_SHARE_CODE_ATTEMPTS = 5
const PREVIEW_QUESTION_LIMIT = 5

class QuestionSetService {
  constructor(private readonly questionSetRepository: QuestionSetRepository) {}

  //Chuyển dữ liệu Prisma thành QuestionSetSummary
  toSummary(questionSet: QuestionSetSummaryRow) {
    const { _count, ...rest } = questionSet

    return {
      ...rest,
      questionCount: _count.setQuestions,
    }
  }

  //Chuyển dữ liệu Prisma thành QuestionSet
  toDetail(questionSet: QuestionSetDetailRow) {
    const { setQuestions, ...summary } = questionSet

    return {
      ...this.toSummary(summary),
      questions: setQuestions.map(({ question, position }) => ({
        ...questionService.toQuestion(question),
        position,
      })),
    }
  }

  //Kiểm tra câu hỏi tồn tại và thuộc đúng môn
  private async checkQuestions(subjectId: number, questionIds: number[]) {
    const count = await this.questionSetRepository.countQuestions(
      subjectId,
      questionIds,
    )

    if (count !== questionIds.length) {
      throw new AppError('VALIDATION_ERROR', 'Danh sách câu hỏi không hợp lệ', [
        {
          field: 'questionIds',
          message: 'Có câu hỏi không tồn tại hoặc không thuộc môn học này',
        },
      ])
    }
  }

  async findAll(
    userId: number,
    subjectId: number,
    query: ListQuestionSetsQuery,
  ) {
    await subjectService.checkSubject(userId, subjectId)

    const { rows, total } =
      await this.questionSetRepository.findManyBySubjectId(subjectId, query)

    return {
      questionSets: rows.map((row) => this.toSummary(row)),
      total,
    }
  }

  async create(userId: number, subjectId: number, data: CreateQuestionSet) {
    await subjectService.checkSubject(userId, subjectId)

    await this.checkQuestions(subjectId, data.questionIds)

    const questionSet = await this.questionSetRepository.create(subjectId, data)

    return this.toDetail(questionSet)
  }

  async importQuestions(
    userId: number,
    subjectId: number,
    data: ImportQuestionSet,
  ) {
    await subjectService.checkSubject(userId, subjectId)

    const processedImages = await prepareQuestionImages(data.questions)

    const questionSet = await this.questionSetRepository.importQuestions(
      subjectId,
      data,
      processedImages,
    )

    return this.toDetail(questionSet)
  }

  async findById(userId: number, id: number) {
    const questionSet = await this.questionSetRepository.findOneById(userId, id)

    if (!questionSet) {
      throw new NotFoundError('Đề không tồn tại')
    }
    return this.toDetail(questionSet)
  }

  async update(userId: number, id: number, data: UpdateQuestionSet) {
    const current = await this.findById(userId, id)

    if (data.questionIds !== undefined) {
      await this.checkQuestions(current.subjectId, data.questionIds)
    }

    const questionSet = await this.questionSetRepository.update(id, data)
    return this.toDetail(questionSet)
  }

  async delete(userId: number, id: number) {
    await this.findById(userId, id)
    await this.questionSetRepository.delete(id)
  }

  async enableShare(userId: number, id: number, data: ShareQuestionSet) {
    const current = await this.findById(userId, id)

    if (current.questionCount === 0) {
      throw new AppError(
        'EMPTY_QUESTION_SET',
        'Đề chưa có câu hỏi nào nên chưa thể chia sẻ',
      )
    }

    if (current.shareCode && !data.regenerate) {
      return {
        id: current.id,
        shareCode: current.shareCode,
        sharedAt: current.sharedAt,
      }
    }

    for (let attempt = 0; attempt < MAX_SHARE_CODE_ATTEMPTS; attempt++) {
      // 9 byte = 12 ký tự base64url (~72 bit ngẫu nhiên), ngắn gọn và không đoán được
      const shareCode = randomBytes(9).toString('base64url')
      const sharedAt = new Date()

      const updated = await this.questionSetRepository.updateShare(
        id,
        shareCode,
        sharedAt,
      )

      if (updated) {
        return updated
      }
    }

    throw new AppError(
      'INTERNAL_ERROR',
      'Không thể tạo mã chia sẻ, vui lòng thử lại',
    )
  }

  async disableShare(userId: number, id: number) {
    await this.findById(userId, id)
    await this.questionSetRepository.updateShare(id, null, null)
  }

  async getSharedPreview(userId: number, shareCode: string) {
    const sharedSet =
      await this.questionSetRepository.findByShareCodeForPreview(shareCode)

    if (!sharedSet || !sharedSet.shareCode) {
      throw new NotFoundError('Đề chia sẻ không tồn tại hoặc đã ngừng chia sẻ')
    }

    const imageCount = sharedSet.setQuestions.reduce(
      (sum, item) => sum + item.question._count.images,
      0,
    )

    const isOwner = sharedSet.subject.ownerId === userId

    return {
      shareCode: sharedSet.shareCode,
      title: sharedSet.title,
      type: sharedSet.type,
      subjectName: sharedSet.subject.name,
      authorName: sharedSet.subject.owner.fullName,
      isOwner,
      ownerSetId: isOwner ? sharedSet.id : null,
      questionCount: sharedSet.setQuestions.length,
      imageCount,
      sharedAt: sharedSet.sharedAt,
      // Chỉ trả tối đa vài câu xem trước và bỏ đáp án đúng / giải thích
      previewQuestions: sharedSet.setQuestions
        .slice(0, PREVIEW_QUESTION_LIMIT)
        .map(({ position, question }) => ({
          position,
          content: question.content,
          topic: question.topic,
          difficulty: question.difficulty,
          imageCount: question._count.images,
          options: question.answerOptions.map((option) => ({
            position: option.position,
            content: option.content,
          })),
        })),
    }
  }

  async cloneSharedSet(
    userId: number,
    shareCode: string,
    data: CloneSharedSet,
  ) {
    const source =
      await this.questionSetRepository.findByShareCodeForClone(shareCode)

    if (!source) {
      throw new NotFoundError('Đề chia sẻ không tồn tại hoặc đã ngừng chia sẻ')
    }

    if (source.setQuestions.length === 0) {
      throw new AppError('EMPTY_QUESTION_SET', 'Đề chia sẻ chưa có câu hỏi nào')
    }

    if (data.subjectId !== undefined) {
      await subjectService.checkSubject(userId, data.subjectId)
    }

    const cloned = await this.questionSetRepository.cloneFromSharedSet(
      userId,
      source,
      data,
    )

    return this.toDetail(cloned)
  }
}

export const questionSetService = new QuestionSetService(
  new QuestionSetRepository(),
)
