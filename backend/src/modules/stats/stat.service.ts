import { subjectService } from '../subjects/subject.service.js'
import { StatRepository } from './stat.repository.js'
import type { WrongQuestionRow } from './stat.repository.js'
import type { WrongStatQuery } from './stat.schema.js'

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
      // 0–1, 2 chữ số thập phân. Nhân 100 trước rồi mới chia để làm tròn
      // trên số nguyên. answeredCount luôn ≥ wrongCount ≥ 1 nên không chia cho 0
      wrongRate: Math.round((row.wrongCount * 100) / row.answeredCount) / 100,
      lastWrongAt: row.lastWrongAt,
    }
  }

  async findWrongQuestions(userId: number, query: WrongStatQuery) {
    // Môn không tồn tại hoặc của người khác: 404 (khác lịch sử làm bài,
    // vì docs/api.md mục 8 ghi rõ 404)
    if (query.subjectId !== undefined) {
      await subjectService.checkSubject(userId, query.subjectId)
    }

    const { rows, total } = await this.statRepository.findWrongQuestions(
      userId,
      query,
    )

    return { rows: rows.map((row) => this.toWrongQuestion(row)), total }
  }
}

export const statService = new StatService(new StatRepository())
