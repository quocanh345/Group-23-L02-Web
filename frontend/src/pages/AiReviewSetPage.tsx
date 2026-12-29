import { useAiQuota } from '../context/ai-quota'
import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { aiApi } from '../api/ai'
import { ApiError } from '../api/client'
import { subjectsApi } from '../api/subjects'
import { statsApi } from '../api/stats'
import type { Subject, WrongQuestionStat } from '../api/types'
import { attemptsApi } from '../api/attempts'

export default function AiReviewSetPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()

  const initialSubjectId = Number(searchParams.get('subjectId'))

  const [subjects, setSubjects] = useState<Subject[]>([])
  const [subjectId, setSubjectId] = useState(
    Number.isInteger(initialSubjectId) && initialSubjectId > 0
      ? initialSubjectId
      : 0,
  )

  const [title, setTitle] = useState('')
  const [questions, setQuestions] = useState<WrongQuestionStat[]>([])
  const [selectedIds, setSelectedIds] = useState<number[]>([])
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(false)
  const [fetching, setFetching] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const wrongCount = selectedIds.length
  const limit = Math.min(30, questions.length)
  const [newCount, setNewCount] = useState(0)

  const { quota, refresh } = useAiQuota()
  const [loading, setLoading] = useState(false)
  const [createdSetId, setCreatedSetId] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [loadingSubjects, setLoadingSubjects] = useState(true)

  useEffect(() => {
    let active = true

    subjectsApi
      .getAll({ page: 1, pageSize: 100, sort: 'name' })
      .then((response) => {
        if (active) setSubjects(response.data)
      })
      .catch(() => {
        if (active) setError('Không thể tải danh sách môn học.')
      })
      .finally(() => {
        if (active) setLoadingSubjects(false)
      })

    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!subjectId) return
    let active = true
    statsApi
      .getWrongQuestions({ subjectId, page, pageSize: 50, sort: '-wrongCount' })
      .then(({ data, meta }) => {
        if (!active) return
        if (page === 1) {
          setQuestions(data)
          setSelectedIds(data.slice(0, 3).map((row) => row.question.id))
        } else {
          setQuestions((previous) => {
            const existing = new Set(previous.map((row) => row.question.id))
            return previous.concat(
              data.filter((row) => !existing.has(row.question.id)),
            )
          })
        }
        setHasMore(page * 50 < meta.total)
      })
      .catch(() => {
        if (active) setLoadFailed(true)
      })
      .finally(() => {
        if (active) setFetching(false)
      })
    return () => {
      active = false
    }
  }, [subjectId, page])

  function changeSubject(id: number) {
    setSubjectId(id)
    setPage(1)
    setQuestions([])
    setSelectedIds([])
    setHasMore(false)
    setFetching(true)
    setLoadFailed(false)
    setError('')
  }

  async function handleCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (loading || createdSetId !== null) return

    if (!subjectId || !subjects.some((subject) => subject.id === subjectId)) {
      setError('Vui lòng chọn môn học hợp lệ.')
      return
    }

    if (
      !Number.isInteger(wrongCount) ||
      wrongCount < 1 ||
      wrongCount > 30 ||
      !Number.isInteger(newCount) ||
      newCount < 0 ||
      newCount > 20
    ) {
      setError('Số lượng câu hỏi không hợp lệ.')
      return
    }

    if (title.trim().length > 200) {
      setError('Tên đề không được vượt quá 200 ký tự.')
      return
    }

    if (newCount > 0 && quota?.remaining === 0) {
      setError('Bạn đã hết lượt AI. Hãy chọn 0 câu AI để ôn tập miễn phí.')
      return
    }

    setLoading(true)
    setError('')

    try {
      const response = await aiApi.createReviewSet({
        subjectId,
        ...(title.trim() ? { title: title.trim() } : {}),
        wrongQuestionCount: wrongCount,
        wrongQuestionIds: selectedIds,
        newQuestionCount: newCount,
      })

      if (newCount > 0) void refresh()
      const setId = response.data.id
      setCreatedSetId(setId)

      try {
        const attemptResponse = await attemptsApi.start({
          setId,
          mode: 'practice',
          timeLimitSec: null,
        })

        navigate(`/attempts/${attemptResponse.data.id}`)
      } catch {
        setError(
          'Đề ôn tập đã được tạo thành công nhưng không thể bắt đầu làm bài. ' +
            'Bạn có thể mở đề đã tạo trong danh sách đề của môn học.',
        )
      }
    } catch (err) {
      if (err instanceof ApiError) {
        switch (err.code) {
          case 'NO_WRONG_QUESTIONS':
            setError('Môn học này chưa có câu sai để tạo đề ôn tập.')
            break
          case 'AI_QUOTA_EXCEEDED':
            setError('Bạn đã hết lượt AI. Hãy chọn 0 câu AI và thử lại.')
            break
          case 'AI_PROVIDER_ERROR':
            setError('AI đang gặp lỗi. Hãy thử lại hoặc chọn 0 câu AI.')
            break
          default:
            setError(err.message)
        }
      } else {
        setError('Không thể tạo đề ôn tập. Vui lòng thử lại.')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="subjects-page ai-review-page">
      <div className="ai-review-card">
        <h2>Tạo đề ôn tập từ câu sai</h2>
        <p>Chọn số câu sai muốn ôn tập và tạo thêm câu hỏi liên quan.</p>

        <form onSubmit={(event) => void handleCreate(event)}>
          <div className="ai-review-grid">
            <div className="ai-review-field">
              <label htmlFor="review-subject">Môn học *</label>
              <select
                id="review-subject"
                value={subjectId || ''}
                disabled={loading || loadingSubjects}
                onChange={(event) => changeSubject(Number(event.target.value))}
                required
              >
                <option value="">Chọn môn học</option>
                {subjects.map((subject) => (
                  <option key={subject.id} value={subject.id}>
                    {subject.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="ai-review-field">
              <label htmlFor="review-title">Tên đề (không bắt buộc)</label>
              <input
                id="review-title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Ví dụ: Ôn tập Mạng máy tính"
                maxLength={200}
                disabled={loading}
              />
            </div>
          </div>
          {subjectId > 0 && (
            <section className="review-picker" aria-labelledby="review-heading">
              <h3 id="review-heading">Câu hỏi thường làm sai</h3>
              {questions.length > 0 && (
                <div className="review-list" key={subjectId}>
                  {questions.map(({ question, wrongCount: mistakes }) => {
                    const checked = selectedIds.includes(question.id)
                    return (
                      <label key={question.id}>
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={loading || (!checked && wrongCount >= 30)}
                          onChange={() => {
                            setError('')
                            setSelectedIds(
                              checked
                                ? selectedIds.filter((id) => id !== question.id)
                                : [...selectedIds, question.id],
                            )
                          }}
                        />
                        <span>{question.content}</span>
                        <small className={mistakes >= 4 ? 'frequent' : ''}>
                          Sai {mistakes} lần
                        </small>
                      </label>
                    )
                  })}
                  {hasMore && !fetching && !loadFailed && (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => {
                        setFetching(true)
                        setPage(page + 1)
                      }}
                    >
                      Xem thêm câu hỏi
                    </button>
                  )}
                </div>
              )}
              {fetching ? (
                <p role="status">Đang tải câu hỏi…</p>
              ) : loadFailed ? (
                <p role="alert">
                  Không thể tải câu hỏi. Vui lòng chọn lại môn học.
                </p>
              ) : !questions.length ? (
                <p role="status">
                  Bạn chưa có câu trả lời sai trong môn học này.
                </p>
              ) : (
                <p className="ai-review-note">
                  Nhập số lượng để chọn lại các câu sai nhiều nhất hoặc tích
                  từng câu để tự chọn.
                </p>
              )}
            </section>
          )}
          <div className="ai-review-grid">
            <div className="ai-review-field">
              <label htmlFor="review-wrong-count">
                Số câu sai cần ôn (1–30)
              </label>
              <input
                id="review-wrong-count"
                type="number"
                min={1}
                max={limit || 30}
                step={1}
                value={wrongCount || ''}
                disabled={loading || !limit}
                onChange={(event) => {
                  const count = Math.max(
                    0,
                    Math.min(limit, event.target.valueAsNumber || 0),
                  )
                  setError('')
                  setSelectedIds(
                    questions.slice(0, count).map((row) => row.question.id),
                  )
                }}
                required
              />
            </div>

            <div className="ai-review-field">
              <label htmlFor="review-new-count">
                Số câu AI tạo thêm (0–20)
              </label>
              <input
                id="review-new-count"
                aria-describedby="review-cost"
                type="number"
                min={0}
                max={20}
                step={1}
                value={newCount}
                disabled={loading}
                onChange={(event) => setNewCount(event.target.valueAsNumber)}
                required
              />
            </div>
          </div>

          <p id="review-cost" className="ai-review-note">
            Tạo thêm câu hỏi sẽ dùng 1 lượt AI.
          </p>
          {error && (
            <p className="status-error" role="alert">
              {error}
            </p>
          )}

          {createdSetId !== null && (
            <p className="ai-review-note">
              Đề đã được lưu.{' '}
              <button
                type="button"
                onClick={() => navigate(`/subjects/${subjectId}/question-sets`)}
              >
                Xem danh sách đề
              </button>
            </p>
          )}

          {loading && (
            <p role="status" className="ai-review-note">
              Đang tạo đề ôn tập, vui lòng không gửi lại yêu cầu...
            </p>
          )}

          <div className="ai-review-actions">
            <button
              type="button"
              disabled={loading}
              onClick={() => navigate(-1)}
            >
              Quay lại
            </button>

            <button
              type="submit"
              className="ai-review-submit"
              disabled={
                loading ||
                loadingSubjects ||
                !subjectId ||
                !wrongCount ||
                createdSetId !== null
              }
            >
              {loading ? 'Đang tạo đề...' : 'Tạo đề ôn tập'}
            </button>
          </div>
        </form>
      </div>
    </section>
  )
}
