import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { Sparkles } from 'lucide-react'
import { aiApi } from '../api/ai'
import { ApiError } from '../api/client'
import { subjectsApi } from '../api/subjects'
import type { AiQuota, Subject } from '../api/types'
import { attemptsApi } from '../api/attempts'
import { useToast } from '../context/toast-context'

export default function AiReviewSetPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const [searchParams] = useSearchParams()

  const initialSubjectId = Number(searchParams.get('subjectId'))
  const initialTopic = searchParams.get('topic') ?? ''

  const [subjects, setSubjects] = useState<Subject[]>([])
  const [subjectId, setSubjectId] = useState(
    Number.isInteger(initialSubjectId) && initialSubjectId > 0
      ? initialSubjectId
      : 0,
  )

  const [title, setTitle] = useState('')
  const [topic, setTopic] = useState(initialTopic.slice(0, 100))
  const [wrongCount, setWrongCount] = useState(5)
  const [newCount, setNewCount] = useState(0)

  const [quota, setQuota] = useState<AiQuota | null>(null)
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

    aiApi
      .getQuota()
      .then((response) => {
        if (active) setQuota(response.data)
      })
      .catch(() => {
        // Không chặn chế độ ôn tập không sử dụng AI.
      })

    return () => {
      active = false
    }
  }, [])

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

    if (topic.trim().length > 100) {
      setError('Chủ đề không được vượt quá 100 ký tự.')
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
        ...(topic.trim() ? { topic: topic.trim() } : {}),
        wrongQuestionCount: wrongCount,
        newQuestionCount: newCount,
      })

      const setId = response.data.id
      setCreatedSetId(setId)
      toast.success('Đã tạo đề ôn tập thành công! Đang mở bài làm...')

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
            setError(
              topic.trim()
                ? `Môn học này chưa có câu sai thuộc chủ đề "${topic.trim()}".`
                : 'Môn học này chưa có câu sai để tạo đề ôn tập.',
            )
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

  const quotaPercent =
    quota && quota.limit > 0
      ? Math.round((quota.remaining / quota.limit) * 100)
      : 0

  return (
    <section className="subjects-page ai-review-page">
      <header className="subjects-heading">
        <div>
          <h1>Tạo đề tự động</h1>
          <p>Ôn tập tập trung từ những câu hỏi bạn thường làm sai.</p>
        </div>
      </header>

      <div className="ai-review-card">
        <h2>Tạo đề ôn tập từ câu sai</h2>
        <p>Chọn số câu sai muốn ôn tập và tạo thêm câu hỏi tương tự bằng AI.</p>

        {quota && (
          <div className="ux-quota-bar-box" aria-label="Hạn mức AI hôm nay">
            <div className="ux-quota-bar-head">
              <span>
                <Sparkles size={14} aria-hidden="true" /> Hạn mức AI hôm nay
              </span>
              <strong>
                Còn {quota.remaining}/{quota.limit} lượt
              </strong>
            </div>
            <div className="ux-quota-track">
              <div
                className="ux-quota-fill"
                style={{ width: `${quotaPercent}%` }}
              />
            </div>
          </div>
        )}

        <form onSubmit={(event) => void handleCreate(event)}>
          <div className="ai-review-field">
            <label htmlFor="review-subject">Môn học *</label>
            <select
              id="review-subject"
              value={subjectId || ''}
              disabled={loading || loadingSubjects}
              onChange={(event) => setSubjectId(Number(event.target.value))}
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

          <div className="ai-review-grid">
            <div className="ai-review-field">
              <label htmlFor="review-topic">
                Chủ đề tập trung (không bắt buộc)
              </label>
              <input
                id="review-topic"
                value={topic}
                onChange={(event) => setTopic(event.target.value)}
                placeholder="Để trống để ôn toàn môn"
                maxLength={100}
                disabled={loading}
              />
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

          <div className="ai-review-grid">
            <div className="ai-review-field">
              <label htmlFor="review-wrong-count">
                Số câu sai cần ôn (1–30)
              </label>
              <input
                id="review-wrong-count"
                type="number"
                min={1}
                max={30}
                step={1}
                value={wrongCount}
                disabled={loading}
                onChange={(event) => setWrongCount(event.target.valueAsNumber)}
                required
              />
            </div>

            <div className="ai-review-field">
              <label htmlFor="review-new-count">
                Số câu AI tạo thêm (0–20, tốn 1 lượt AI nếu &gt; 0)
              </label>
              <input
                id="review-new-count"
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
            <p role="status" className="ai-generate-loading">
              Đang tổng hợp câu sai
              {newCount > 0 ? ' và sinh thêm câu hỏi AI' : ''}, vui lòng chờ
              trong giây lát...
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
                createdSetId !== null
              }
            >
              {loading ? 'Đang tạo đề...' : 'Tạo đề & Bắt đầu ôn'}
            </button>
          </div>
        </form>
      </div>
    </section>
  )
}
