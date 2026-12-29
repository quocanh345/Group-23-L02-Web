import { useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { questionsApi } from '../api/questions'
import { questionSetsApi } from '../api/questionSets'
import type { Difficulty, Question, QuestionSet } from '../api/types'

interface QuestionSetFormProps {
  subjectId: number | null
  manual?: {
    title: string
    setTitle: (title: string) => void
    subjectField: ReactNode
  }
  question?: QuestionSet | null
  onSuccess: () => void
  onCancel: () => void
}

const PAGE_SIZE = 20

export default function QuestionSetForm({
  subjectId,
  manual,
  question,
  onSuccess,
  onCancel,
}: QuestionSetFormProps) {
  const [localTitle, setLocalTitle] = useState(question?.title ?? '')
  const { title, setTitle } = manual ?? {
    title: localTitle,
    setTitle: setLocalTitle,
  }
  const [availableQuestions, setAvailableQuestions] = useState<Question[]>([])
  const [questionCache, setQuestionCache] = useState<Map<number, Question>>(
    () => new Map((question?.questions ?? []).map((item) => [item.id, item])),
  )

  const [selectedIds, setSelectedIds] = useState<number[]>(
    question?.questions
      .slice()
      .sort((a, b) => a.position - b.position)
      .map((item) => item.id) ?? [],
  )

  const [page, setPage] = useState(1)
  const [topic, setTopic] = useState('')
  const [difficulty, setDifficulty] = useState<Difficulty | ''>('')
  const [total, setTotal] = useState(0)
  const [loadingQuestions, setLoadingQuestions] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const isEditing = Boolean(question)

  useEffect(() => {
    if (subjectId === null) return
    let active = true

    const timer = setTimeout(
      () => {
        questionsApi
          .getAll(subjectId, {
            page,
            pageSize: PAGE_SIZE,
            sort: '-createdAt',
            topic: topic || undefined,
            difficulty: difficulty || undefined,
          })
          .then((response) => {
            if (!active) return

            setAvailableQuestions(response.data)

            setQuestionCache((current) => {
              const next = new Map(current)

              response.data.forEach((item) => {
                next.set(item.id, item)
              })

              return next
            })

            setTotal(response.meta.total)
            setLoadingQuestions(false)
          })
          .catch((err: unknown) => {
            if (!active) return

            setError(
              err instanceof Error
                ? err.message
                : 'Không thể tải ngân hàng câu hỏi.',
            )
            setLoadingQuestions(false)
          })
      },
      topic ? 350 : 0,
    )

    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [subjectId, page, topic, difficulty])

  function toggleQuestion(id: number) {
    setSelectedIds((current) => {
      if (current.includes(id)) {
        return current.filter((item) => item !== id)
      }

      if (current.length >= 200) return current

      return [...current, id]
    })
  }

  function moveQuestion(index: number, direction: -1 | 1) {
    setSelectedIds((current) => {
      const nextIndex = index + direction

      if (nextIndex < 0 || nextIndex >= current.length) {
        return current
      }

      const next = [...current]
      ;[next[index], next[nextIndex]] = [next[nextIndex], next[index]]

      return next
    })
  }

  function validateForm(): boolean {
    if (!title.trim()) {
      setError('Vui lòng nhập tên đề kiểm tra.')
      return false
    }

    if (title.trim().length > 200) {
      setError('Tên đề không được vượt quá 200 ký tự.')
      return false
    }

    if (selectedIds.length < 1 || selectedIds.length > 200) {
      setError('Vui lòng chọn từ 1 đến 200 câu hỏi.')
      return false
    }

    setError('')
    return true
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (subjectId === null || loading || !validateForm()) return

    setLoading(true)

    try {
      const data = {
        title: title.trim(),
        questionIds: selectedIds,
      }

      if (question) {
        await questionSetsApi.update(question.id, data)
      } else {
        await questionSetsApi.create(subjectId, data)
      }

      onSuccess()
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Không thể lưu đề kiểm tra.',
      )
    } finally {
      setLoading(false)
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  const questionMap = questionCache

  return (
    <form
      className={
        manual && !subjectId
          ? 'question-set-form manual-compact'
          : 'question-set-form'
      }
      onSubmit={handleSubmit}
      noValidate
    >
      <h2>{isEditing ? 'Chỉnh sửa đề' : 'Tạo đề kiểm tra'}</h2>

      <div className="exam-fields">
        {manual?.subjectField}
        <div>
          <label htmlFor="question-set-title">Tên đề kiểm tra *</label>
          <input
            id="question-set-title"
            type="text"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={200}
            placeholder="Ví dụ: Đề ôn tập chương 1"
          />
        </div>
      </div>

      {subjectId === null ? (
        <div>
          <p>Chọn môn học để xem câu hỏi trong ngân hàng.</p>
        </div>
      ) : (
        <div>
          <h3>Chọn câu hỏi từ ngân hàng</h3>
          {!manual && <p>Đã chọn {selectedIds.length}/200 câu hỏi.</p>}

          <div className="question-sets-filters">
            <div className="question-sets-filter-field">
              <label htmlFor="manual-exam-topic">Chủ đề / Chương</label>

              <input
                id="manual-exam-topic"
                className="manual-exam-polished-input"
                type="search"
                value={topic}
                onChange={(event) => {
                  setTopic(event.target.value)
                  setPage(1)
                  setLoadingQuestions(true)
                }}
                placeholder="Ví dụ: Chương 1, HTML, CSS..."
              />
            </div>

            <div className="question-sets-filter-field">
              <label htmlFor="manual-exam-difficulty">Độ khó</label>

              <select
                id="manual-exam-difficulty"
                className="manual-exam-polished-select"
                value={difficulty}
                onChange={(event) => {
                  setDifficulty(event.target.value as Difficulty | '')
                  setPage(1)
                  setLoadingQuestions(true)
                }}
              >
                <option value="">Tất cả độ khó</option>
                <option value="easy">Dễ</option>
                <option value="medium">Trung bình</option>
                <option value="hard">Khó</option>
              </select>
            </div>
          </div>

          {loadingQuestions && availableQuestions.length === 0 ? (
            <p role="status">Đang tải ngân hàng câu hỏi...</p>
          ) : (
            <div className="question-set-available-list">
              {availableQuestions.length === 0 ? (
                <p>
                  {topic || difficulty
                    ? 'Không tìm thấy câu hỏi phù hợp với bộ lọc.'
                    : 'Ngân hàng chưa có câu hỏi nào. Vui lòng thêm câu hỏi trước khi tạo đề kiểm tra.'}
                </p>
              ) : (
                availableQuestions.map((item) => (
                  <label key={item.id} className="question-set-choice">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(item.id)}
                      onChange={() => toggleQuestion(item.id)}
                      disabled={
                        !selectedIds.includes(item.id) &&
                        selectedIds.length >= 200
                      }
                    />

                    <span>{item.content}</span>
                  </label>
                ))
              )}
            </div>
          )}

          {totalPages > 1 && (
            <div className="subjects-pagination">
              <button
                type="button"
                disabled={page <= 1 || loadingQuestions}
                onClick={() => {
                  setPage((value) => value - 1)
                  setLoadingQuestions(true)
                }}
              >
                Trang trước
              </button>

              <span>
                Trang {page} / {totalPages}
              </span>

              <button
                type="button"
                disabled={page >= totalPages || loadingQuestions}
                onClick={() => {
                  setPage((value) => value + 1)
                  setLoadingQuestions(true)
                }}
              >
                Trang sau
              </button>
            </div>
          )}
        </div>
      )}
      {(!manual || selectedIds.length > 0) && (
        <div>
          <h3>Thứ tự câu hỏi trong đề</h3>

          {selectedIds.length === 0 ? (
            <p>Chưa chọn câu hỏi nào.</p>
          ) : (
            <ol className="question-set-selected-list">
              {selectedIds.map((id, index) => (
                <li key={id}>
                  <span>
                    {questionMap.get(id)?.content ?? `Câu hỏi #${id}`}
                  </span>

                  <div>
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => moveQuestion(index, -1)}
                    >
                      ↑
                    </button>

                    <button
                      type="button"
                      disabled={index === selectedIds.length - 1}
                      onClick={() => moveQuestion(index, 1)}
                    >
                      ↓
                    </button>

                    <button type="button" onClick={() => toggleQuestion(id)}>
                      Bỏ chọn
                    </button>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}

      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}

      {subjectId !== null && (
        <div className="question-set-form-actions">
          <button type="button" onClick={onCancel} disabled={loading}>
            Hủy
          </button>

          <button type="submit" disabled={loading || loadingQuestions}>
            {loading ? 'Đang lưu...' : isEditing ? 'Lưu thay đổi' : 'Tạo đề'}
          </button>
        </div>
      )}
    </form>
  )
}
