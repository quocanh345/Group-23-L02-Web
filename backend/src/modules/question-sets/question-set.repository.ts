import prisma from '../../lib/prisma.js'
import type { Prisma } from '../../generated/prisma/client.js'
import type { CreateQuestion } from '../questions/question.schema.js'
import type { QuestionImageData } from '../../lib/question-image.js'
import type {
  CreateQuestionSet,
  UpdateQuestionSet,
  ListQuestionSetsQuery,
  ImportQuestionSet,
} from './question-set.schema.js'

const summaryInclude = {
  _count: {
    select: { setQuestions: true },
  },
} satisfies Prisma.QuestionSetInclude

const detailInclude = {
  ...summaryInclude,

  setQuestions: {
    orderBy: { position: 'asc' },

    include: {
      question: {
        include: {
          answerOptions: {
            select: {
              id: true,
              content: true,
              isCorrect: true,
              position: true,
            },

            orderBy: { position: 'asc' },
          },

          images: {
            select: {
              id: true,
              position: true,
            },

            orderBy: {
              position: 'asc',
            },
          },
        },
      },
    },
  },
} satisfies Prisma.QuestionSetInclude

export type QuestionSetSummaryRow = Prisma.QuestionSetGetPayload<{
  include: typeof summaryInclude
}>

export type QuestionSetDetailRow = Prisma.QuestionSetGetPayload<{
  include: typeof detailInclude
}>

const ORDER_BY: Record<
  ListQuestionSetsQuery['sort'],
  Prisma.QuestionSetOrderByWithRelationInput
> = {
  title: { title: 'asc' },
  '-title': { title: 'desc' },
  createdAt: { createdAt: 'asc' },
  '-createdAt': { createdAt: 'desc' },
}

export class QuestionSetRepository {
  async findManyBySubjectId(subjectId: number, query: ListQuestionSetsQuery) {
    const { page, pageSize, type, sort } = query

    const where: Prisma.QuestionSetWhereInput = {
      subjectId,
      type,
    }

    const [rows, total] = await prisma.$transaction([
      prisma.questionSet.findMany({
        where,
        orderBy: [ORDER_BY[sort], { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: summaryInclude,
      }),
      prisma.questionSet.count({ where }),
    ])

    return { rows, total }
  }

  async findOneById(userId: number, id: number) {
    return prisma.questionSet.findFirst({
      where: {
        id,
        subject: { ownerId: userId },
      },
      include: detailInclude,
    })
  }

  async countQuestions(subjectId: number, questionIds: number[]) {
    return prisma.question.count({
      where: {
        subjectId,
        id: { in: questionIds },
      },
    })
  }

  async create(subjectId: number, data: CreateQuestionSet) {
    return prisma.questionSet.create({
      data: {
        subjectId,
        title: data.title,
        type: 'manual',
        setQuestions: {
          create: data.questionIds.map((questionId, index) => ({
            questionId,
            position: index + 1,
          })),
        },
      },
      include: detailInclude,
    })
  }

  async importQuestions(
    subjectId: number,
    data: ImportQuestionSet,
    processedImages: QuestionImageData[][],
  ) {
    return prisma.questionSet.create({
      data: {
        subjectId,
        title: data.title,
        type: 'manual',

        setQuestions: {
          create: data.questions.map((question, index) => ({
            position: index + 1,

            question: {
              create: {
                subjectId,
                content: question.content,
                explanation: question.explanation ?? null,
                topic: question.topic ?? null,
                difficulty: question.difficulty ?? 'medium',
                source: 'manual',

                answerOptions: {
                  create: question.options.map((option, optionIndex) => ({
                    content: option.content,
                    isCorrect: option.isCorrect,
                    position: optionIndex + 1,
                  })),
                },

                images: {
                  create: processedImages[index].map((image, imageIndex) => ({
                    data: image,
                    position: imageIndex + 1,
                  })),
                },
              },
            },
          })),
        },
      },

      include: detailInclude,
    })
  }

  async createReviewSet(
    tx: Prisma.TransactionClient,
    subjectId: number,
    title: string,
    wrongQuestionIds: number[],
    newQuestions: CreateQuestion[],
  ) {
    const newQuestionIds: number[] = []

    for (const question of newQuestions) {
      const created = await tx.question.create({
        data: {
          subjectId,
          content: question.content,
          explanation: question.explanation ?? null,
          topic: question.topic ?? null,
          difficulty: question.difficulty ?? 'medium',
          source: 'ai',

          answerOptions: {
            create: question.options.map((option, index) => ({
              content: option.content,
              isCorrect: option.isCorrect,
              position: index + 1,
            })),
          },
        },

        select: {
          id: true,
        },
      })

      newQuestionIds.push(created.id)
    }

    const questionIds = [...wrongQuestionIds, ...newQuestionIds]

    return tx.questionSet.create({
      data: {
        subjectId,
        title,
        type: 'review',

        setQuestions: {
          create: questionIds.map((questionId, index) => ({
            questionId,
            position: index + 1,
          })),
        },
      },

      include: detailInclude,
    })
  }

  async update(id: number, data: UpdateQuestionSet) {
    return prisma.$transaction(async (tx) => {
      if (data.questionIds !== undefined) {
        await tx.setQuestion.deleteMany({
          where: { setId: id },
        })

        await tx.setQuestion.createMany({
          data: data.questionIds.map((questionId, index) => ({
            setId: id,
            questionId,
            position: index + 1,
          })),
        })
      }

      return tx.questionSet.update({
        where: { id },
        data: { title: data.title },
        include: detailInclude,
      })
    })
  }

  async delete(id: number) {
    await prisma.questionSet.delete({ where: { id } })
  }
}
