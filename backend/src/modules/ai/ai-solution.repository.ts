import prisma from '../../lib/prisma.js'
import type { Prisma } from '../../generated/prisma/client.js'
import type {
  AiSolutionDetailLevel,
  AiSolutionStatus,
} from '../../generated/prisma/enums.js'
import type { SavedAiSolutionRow } from './ai-solution.fingerprint.js'

export type UpsertAiSolutionData = {
  questionId: number
  detailLevel: AiSolutionDetailLevel
  status: AiSolutionStatus
  suggestedOptionId: number | null
  suggestedOptionPosition: number | null
  explanation: string
  model: string
  contentHash: string
  optionsHash: string
  imagesHash: string
}

const solutionSelect = {
  questionId: true,
  detailLevel: true,
  status: true,
  suggestedOptionId: true,
  suggestedOptionPosition: true,
  explanation: true,
  model: true,
  contentHash: true,
  optionsHash: true,
  imagesHash: true,
  updatedAt: true,
} satisfies Prisma.QuestionAiSolutionSelect

export class AiSolutionRepository {
  async findQuestionImagePayloads(questionIds: number[]) {
    if (questionIds.length === 0) {
      return []
    }

    return prisma.questionImage.findMany({
      where: {
        questionId: {
          in: questionIds,
        },
      },
      select: {
        questionId: true,
        position: true,
        data: true,
      },
      orderBy: [{ questionId: 'asc' }, { position: 'asc' }],
    })
  }

  async findByQuestions(
    questionIds: number[],
    detailLevel?: AiSolutionDetailLevel,
  ): Promise<SavedAiSolutionRow[]> {
    if (questionIds.length === 0) {
      return []
    }

    return prisma.questionAiSolution.findMany({
      where: {
        questionId: {
          in: questionIds,
        },
        detailLevel,
      },
      select: solutionSelect,
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
    })
  }

  async upsertMany(
    tx: Prisma.TransactionClient,
    items: UpsertAiSolutionData[],
  ): Promise<SavedAiSolutionRow[]> {
    const savedRows: SavedAiSolutionRow[] = []

    for (const item of items) {
      const row = await tx.questionAiSolution.upsert({
        where: {
          questionId_detailLevel: {
            questionId: item.questionId,
            detailLevel: item.detailLevel,
          },
        },
        create: item,
        update: {
          status: item.status,
          suggestedOptionId: item.suggestedOptionId,
          suggestedOptionPosition: item.suggestedOptionPosition,
          explanation: item.explanation,
          model: item.model,
          contentHash: item.contentHash,
          optionsHash: item.optionsHash,
          imagesHash: item.imagesHash,
        },
        select: solutionSelect,
      })

      savedRows.push(row)
    }

    return savedRows
  }
}

export const aiSolutionRepository = new AiSolutionRepository()
