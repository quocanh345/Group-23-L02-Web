import { subjectService } from '../subjects/subject.service.js'
import { StatRepository } from './stat.repository.js'
import { getVietnamDayRange } from '../ai/ai-quota.utils.js'
import type { TopicStatRow, WrongQuestionRow } from './stat.repository.js'
import type { OverviewStatQuery, WrongStatQuery } from './stat.schema.js'

// Tỉ lệ 0–1, 2 chữ số thập phân. Nhân 100 trước rồi mới chia để làm tròn trên
// số nguyên. Nơi gọi phải bảo đảm total > 0
const toRate = (part: number, total: number) =>
  Math.round((part * 100) / total) / 100

class StatService {
  constructor(private readonly statRepository: StatRepository) {}

  private toWrongQuestion(row: WrongQuestionRow) {
    return {
      // Chỉ 4 trường: không có đáp án, giải thích, nguồn
      question: {
        id: row.id,
        content: row.content,
        topic: row.topic,
        difficulty: row.difficulty,
      },
      answeredCount: row.answeredCount,
      wrongCount: row.wrongCount,
      // answeredCount luôn ≥ wrongCount ≥ 1 nên không chia cho 0
      wrongRate: toRate(row.wrongCount, row.answeredCount),
      lastWrongAt: row.lastWrongAt,
    }
  }

  // Mỗi nhóm chủ đề có ít nhất 1 câu trả lời nên không chia cho 0
  private toTopicStat(row: TopicStatRow) {
    return {
      topic: row.topic,
      answeredCount: row.answeredCount,
      correctCount: row.correctCount,
      correctRate: toRate(row.correctCount, row.answeredCount),
    }
  }

  // Môn không tồn tại hoặc của người khác: 404 (docs/api.md mục 8)
  private async checkSubject(userId: number, subjectId: number | undefined) {
    if (subjectId !== undefined) {
      await subjectService.checkSubject(userId, subjectId)
    }
  }

  async findWrongQuestions(
    userId: number,
    query: WrongStatQuery & { questionIds?: number[] },
  ) {
    await this.checkSubject(userId, query.subjectId)

    const { rows, total } = await this.statRepository.findWrongQuestions(
      userId,
      query,
    )

    return { rows: rows.map((row) => this.toWrongQuestion(row)), total }
  }

  async getToday(userId: number) {
    const { startOfDay, endOfDay } = getVietnamDayRange()

    return this.statRepository.getToday(userId, startOfDay, endOfDay)
  }

  async getOverview(userId: number, query: OverviewStatQuery) {
    await this.checkSubject(userId, query.subjectId)

    const { attemptCount, averageScore, byTopic } =
      await this.statRepository.getOverview(userId, query)

    // Tổng của cả người dùng = cộng các chủ đề, vì mỗi câu trả lời thuộc đúng
    // một nhóm chủ đề (kể cả nhóm chưa gắn chủ đề)
    const answeredCount = byTopic.reduce(
      (sum, row) => sum + row.answeredCount,
      0,
    )
    const correctCount = byTopic.reduce((sum, row) => sum + row.correctCount, 0)

    return {
      attemptCount,
      // null khi chưa nộp lượt nào
      averageScore,
      answeredCount,
      correctCount,
      // null khi chưa có câu trả lời nào (chưa nộp lượt nào, hoặc chỉ nộp đề rỗng)
      correctRate:
        answeredCount === 0 ? null : toRate(correctCount, answeredCount),
      byTopic: byTopic.map((row) => this.toTopicStat(row)),
    }
  }
}

export const statService = new StatService(new StatRepository())
