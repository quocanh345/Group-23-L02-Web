import prisma from '../../lib/prisma.js'
import type {
  AnswerOption,
  Prisma,
  Question,
} from '../../generated/prisma/client.js'
import type {
  CreateQuestion,
  ListQuestionsQuery,
  UpdateQuestion,
  BulkQuestion,
} from './question.schema.js'
import type { QuestionImageData } from '../../lib/question-image.js'

export type QuestionWithOptions = Question & {
  answerOptions: Omit<AnswerOption, 'questionId'>[]

  images: {
    id: number
    position: number
  }[]
}

const include = {
  answerOptions: {
    select: {
      id: true,
      content: true,
      isCorrect: true,
      position: true,
    },

    orderBy: {
      position: 'asc' as const,
    },
  },

  images: {
    select: {
      id: true,
      position: true,
    },

    orderBy: {
      position: 'asc' as const,
    },
  },
}

const ORDER_BY: Record<
  ListQuestionsQuery['sort'],
  Prisma.QuestionOrderByWithRelationInput
> = {
  createdAt: { createdAt: 'asc' },
  '-createdAt': { createdAt: 'desc' },
  updatedAt: { updatedAt: 'asc' },
  '-updatedAt': { updatedAt: 'desc' },
}

export class QuestionRepository {
  async findManyBySubjectId(
    subjectId: number,
    query: ListQuestionsQuery,
  ): Promise<{ rows: QuestionWithOptions[]; total: number }> {
    const { page, pageSize, q, topic, difficulty, source, sort } = query

    const where: Prisma.QuestionWhereInput = {
      subjectId,
      content: q ? { contains: q, mode: 'insensitive' } : undefined,
      topic: topic ? { contains: topic, mode: 'insensitive' } : undefined,
      difficulty,
      source,
    }

    const [rows, total] = await prisma.$transaction([
      prisma.question.findMany({
        where,
        orderBy: [ORDER_BY[sort], { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include,
      }),
      prisma.question.count({ where }),
    ])

    return { rows, total }
  }

  async findOneById(
    userId: number,
    questionId: number,
  ): Promise<QuestionWithOptions | null> {
    return await prisma.question.findFirst({
      where: { id: questionId, subject: { ownerId: userId } },
      include,
    })
  }

  async findManyByIds(
    userId: number,
    questionIds: number[],
  ): Promise<QuestionWithOptions[]> {
    return await prisma.question.findMany({
      where: {
        id: { in: questionIds },
        subject: { ownerId: userId },
      },
      include,
    })
  }

  async findImageById(userId: number, imageId: number) {
    return prisma.questionImage.findFirst({
      where: {
        id: imageId,

        question: {
          subject: {
            ownerId: userId,
          },
        },
      },

      select: {
        data: true,
      },
    })
  }

  async create(
    subjectId: number,
    data: CreateQuestion,
  ): Promise<QuestionWithOptions> {
    const { options, ...rest } = data

    return await prisma.question.create({
      data: {
        ...rest,
        subjectId,
        source: 'manual',
        answerOptions: {
          create: options.map((option, index) => ({
            ...option,
            position: index + 1,
          })),
        },
      },
      include,
    })
  }

  async bulkCreate(
    subjectId: number,
    questions: BulkQuestion[],
  ): Promise<QuestionWithOptions[]> {
    return await prisma.$transaction(async (tx) => {
      const createdQuestions: QuestionWithOptions[] = []

      for (const question of questions) {
        const { options, ...rest } = question

        const createdQuestion = await tx.question.create({
          data: {
            ...rest,
            subjectId,
            answerOptions: {
              create: options.map((option, index) => ({
                ...option,
                position: index + 1,
              })),
            },
          },
          include,
        })

        createdQuestions.push(createdQuestion)
      }

      return createdQuestions
    })
  }

  async update(
    questionId: number,
    data: Omit<UpdateQuestion, 'images'>,
    processedImages?: QuestionImageData[],
  ): Promise<QuestionWithOptions> {
    const { options, ...rest } = data
    return await prisma.$transaction(async (tx) => {
      if (options) {
        await tx.answerOption.deleteMany({ where: { questionId } })
        await tx.answerOption.createMany({
          data: options.map((option, index) => ({
            ...option,
            position: index + 1,
            questionId,
          })),
        })
      }

      if (processedImages !== undefined) {
        await tx.questionImage.deleteMany({ where: { questionId } })
        if (processedImages.length > 0) {
          await tx.questionImage.createMany({
            data: processedImages.map((image, index) => ({
              questionId,
              position: index + 1,
              data: image,
            })),
          })
        }
      }

      const question = await tx.question.update({
        where: { id: questionId },
        // Ghi updatedAt thủ công: khi chỉ sửa đáp án hoặc ảnh, bảng questions không có
        // cột nào đổi nên Prisma sẽ không tự cập nhật updatedAt
        data: { ...rest, updatedAt: new Date() },
        include,
      })
      return question
    })
  }

  async delete(questionId: number): Promise<void> {
    await prisma.question.delete({ where: { id: questionId } })
  }
}
