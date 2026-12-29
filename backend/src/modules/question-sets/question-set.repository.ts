import prisma from '../../lib/prisma.js'
import { Prisma } from '../../generated/prisma/client.js'
import type { CreateQuestion } from '../questions/question.schema.js'
import type { QuestionImageData } from '../../lib/question-image.js'
import type {
  CreateQuestionSet,
  UpdateQuestionSet,
  ListQuestionSetsQuery,
  ImportQuestionSet,
  CloneSharedSet,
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

const sharedPreviewInclude = {
  subject: {
    select: {
      ownerId: true,
      name: true,
      owner: {
        select: {
          fullName: true,
        },
      },
    },
  },
  setQuestions: {
    orderBy: { position: 'asc' },
    include: {
      question: {
        select: {
          id: true,
          content: true,
          topic: true,
          difficulty: true,
          _count: {
            select: { images: true },
          },
          answerOptions: {
            select: {
              content: true,
              position: true,
            },
            orderBy: { position: 'asc' },
          },
        },
      },
    },
  },
} satisfies Prisma.QuestionSetInclude

const sharedCloneInclude = {
  setQuestions: {
    orderBy: { position: 'asc' },
    include: {
      question: {
        select: {
          content: true,
          explanation: true,
          topic: true,
          difficulty: true,
          source: true,
          sourceExcerpt: true,
          answerOptions: {
            select: {
              content: true,
              isCorrect: true,
              position: true,
            },
            orderBy: { position: 'asc' },
          },
          images: {
            select: {
              position: true,
              data: true,
            },
            orderBy: { position: 'asc' },
          },
        },
      },
    },
  },
} satisfies Prisma.QuestionSetInclude

export type SharedQuestionSetPreviewRow = Prisma.QuestionSetGetPayload<{
  include: typeof sharedPreviewInclude
}>

export type SharedQuestionSetCloneRow = Prisma.QuestionSetGetPayload<{
  include: typeof sharedCloneInclude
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

  async updateShare(
    id: number,
    shareCode: string | null,
    sharedAt: Date | null,
  ) {
    try {
      return await prisma.questionSet.update({
        where: { id },
        data: { shareCode, sharedAt },
        select: {
          id: true,
          shareCode: true,
          sharedAt: true,
        },
      })
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        return null
      }
      throw error
    }
  }

  async findByShareCodeForPreview(shareCode: string) {
    return prisma.questionSet.findUnique({
      where: { shareCode },
      include: sharedPreviewInclude,
    })
  }

  async findByShareCodeForClone(shareCode: string) {
    return prisma.questionSet.findUnique({
      where: { shareCode },
      include: sharedCloneInclude,
    })
  }

  async cloneFromSharedSet(
    userId: number,
    source: SharedQuestionSetCloneRow,
    data: CloneSharedSet,
  ) {
    return prisma.$transaction(
      async (tx) => {
        const targetSubjectId =
          data.subjectId ??
          (
            await tx.subject.create({
              data: {
                ownerId: userId,
                name: data.newSubjectName ?? 'Đề được chia sẻ',
                description: null,
              },
              select: { id: true },
            })
          ).id

        return tx.questionSet.create({
          data: {
            subjectId: targetSubjectId,
            title: data.title ?? source.title,
            type: source.type,
            setQuestions: {
              create: source.setQuestions.map(({ question, position }) => ({
                position,
                question: {
                  create: {
                    subjectId: targetSubjectId,
                    content: question.content,
                    explanation: question.explanation,
                    topic: question.topic,
                    difficulty: question.difficulty,
                    source: question.source,
                    sourceExcerpt: question.sourceExcerpt,
                    answerOptions: {
                      create: question.answerOptions.map((option) => ({
                        content: option.content,
                        isCorrect: option.isCorrect,
                        position: option.position,
                      })),
                    },
                    images: {
                      create: question.images.map((image) => ({
                        data: Uint8Array.from(image.data),
                        position: image.position,
                      })),
                    },
                  },
                },
              })),
            },
          },
          include: detailInclude,
        })
      },
      { timeout: 15000 },
    )
  }
}
