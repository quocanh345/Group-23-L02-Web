import prisma from '../../lib/prisma.js'
import { AppError } from '../../lib/errors.js'
import type { Prisma } from '../../generated/prisma/client.js'

import { statService } from '../stats/stat.service.js'
import { QuestionSetRepository } from '../question-sets/question-set.repository.js'
import { questionSetService } from '../question-sets/question-set.service.js'
import type { CreateQuestion } from '../questions/question.schema.js'

import { isMostlyVietnamese } from './ai-language.js'
import { aiQuotaService } from './ai-quota.service.js'
import { callAiJson } from './ai.service.js'
import { REVIEW_QUESTIONS_PROMPT } from './ai.prompt.js'
import {
  createReviewQuestionsResponseSchema,
  type CreateReviewSetInput,
} from './ai.schema.js'

const questionSetRepository = new QuestionSetRepository()

function createDefaultTitle(topic?: string): string {
  const date = new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date())

  return topic
    ? `Ôn tập ${topic} - ${date}`.slice(0, 200)
    : `Ôn tập câu sai - ${date}`
}

async function createReviewSet(userId: number, input: CreateReviewSetInput) {
  const { subjectId, topic, wrongQuestionCount, newQuestionCount } = input

  const { rows } = await statService.findWrongQuestions(userId, {
    subjectId,
    topic,
    minWrong: 1,
    sort: '-wrongCount',
    page: 1,
    pageSize: wrongQuestionCount,
    questionIds: input.wrongQuestionIds,
  })

  if (
    input.wrongQuestionIds &&
    (input.wrongQuestionIds.length !== wrongQuestionCount ||
      rows.length !== wrongQuestionCount)
  ) {
    throw new AppError(
      'VALIDATION_ERROR',
      'Danh sách câu sai không hợp lệ hoặc đã thay đổi. Vui lòng chọn lại môn học.',
    )
  }

  if (rows.length === 0) {
    throw new AppError(
      'NO_WRONG_QUESTIONS',
      topic
        ? `Bạn chưa có câu trả lời sai thuộc chủ đề "${topic}" trong môn học này`
        : 'Bạn chưa có câu trả lời sai trong môn học này',
    )
  }

  const wrongQuestions = rows.map((row) => row.question)

  const wrongQuestionIds = wrongQuestions.map((question) => question.id)

  const title = input.title ?? createDefaultTitle(topic)

  async function saveReviewSet(
    tx: Prisma.TransactionClient,
    newQuestions: CreateQuestion[],
  ) {
    const questionSet = await questionSetRepository.createReviewSet(
      tx,
      subjectId,
      title,
      wrongQuestionIds,
      newQuestions,
    )

    return questionSetService.toDetail(questionSet)
  }

  if (newQuestionCount === 0) {
    return prisma.$transaction((tx) => saveReviewSet(tx, []))
  }

  // Câu sai chủ yếu là tiếng Việt thì câu mới cũng phải là tiếng Việt.
  // Không ghi rõ thì AI hay viết tiếng Anh với câu có code.
  const vietnamese = isMostlyVietnamese(
    wrongQuestions.map((question) => question.content),
  )

  const responseSchema = createReviewQuestionsResponseSchema(
    newQuestionCount,
    wrongQuestions.map((question) => question.content),
    { requireVietnamese: vietnamese },
  )

  const aiInput = {
    count: newQuestionCount,
    ...(vietnamese ? { language: 'Tiếng Việt' } : {}),

    wrongQuestions: wrongQuestions.map((question) => ({
      content: question.content,
      topic: question.topic,
      difficulty: question.difficulty,
    })),
  }

  const { result, quota } = await aiQuotaService.runWithQuotaAndSave(
    userId,
    'review',

    () =>
      callAiJson(
        REVIEW_QUESTIONS_PROMPT,
        JSON.stringify(aiInput),
        responseSchema,
      ),

    (tx, data) => saveReviewSet(tx, data.questions),
  )

  return {
    ...result,
    quota,
  }
}

export const aiReviewService = {
  createReviewSet,
}
