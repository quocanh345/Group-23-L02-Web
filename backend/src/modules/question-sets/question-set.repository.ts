import prisma from '../../lib/prisma.js'
import type { Prisma } from '../../generated/prisma/client.js'
import type {
  CreateQuestionSet,
  UpdateQuestionSet,
  ListQuestionSetsQuery,
} from './question-set.schema.js'

import { NotFoundError } from '../../lib/errors.js'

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
        },
      },
    },
  },
} satisfies Prisma.QuestionSetInclude

export type QuestionSetSummaryRow = Prisma.QuestionSetGetPayload<{
  include: typeof summaryInclude
}>

export type QuestionSetDetailRow =
  Prisma.QuestionSetGetPayload<{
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

  async update(userId: number, id: number, data: UpdateQuestionSet) {
    return prisma.$transaction(async (tx) => {
      const where = {
        id,
        subject: { ownerId: userId },
      }

      const current = await tx.questionSet.findFirst({
        where,
        select: { id: true },
      })

      if (!current) {
        throw new NotFoundError('Đề không tồn tại')
      }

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
        where,
        data: {
          title: data.title,
        },
        include: detailInclude,
      })
    })
  }

  async delete(userId: number, id: number) {
    const result = await prisma.questionSet.deleteMany({
      where: {
        id,
        subject: { ownerId: userId },
      },
    })

    if (result.count === 0) {
      throw new NotFoundError('Đề không tồn tại')
    }
  }
}
