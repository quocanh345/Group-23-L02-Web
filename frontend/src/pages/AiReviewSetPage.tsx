import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CircleCheck,
  ListChecks,
  LoaderCircle,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react'
import { aiApi } from '../api/ai'
import { ApiError } from '../api/client'
import { loadSubjects } from '../api/options'
import { statsApi } from '../api/stats'
import type { QuestionSet, WrongQuestionStat } from '../api/types'
import { attemptsApi } from '../api/attempts'
import { useAiQuota } from '../context/ai-quota'
import { useToast } from '../context/toast-context'
import { useBlockData } from '../hooks/useBlockData'
import BlockStatus from '../components/BlockStatus'
import './AiReviewSetPage.css'

const PAGE_SIZE = 50
const MAX_WRONG = 30
const MAX_NEW = 20

type CreatedSet = Pick<QuestionSet, 'id' | 'questionCount'>

export default function AiReviewSetPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const [searchParams] = useSearchParams()
  const subjects = useBlockData(loadSubjects)
  const { quota, refresh, failed: quotaFailed } = useAiQuota()
  const [subjectId, setSubjectId] = useState(
    Number(searchParams.get('subjectId')),
  )
  const [topic, setTopic] = useState(
    (searchParams.get('topic') ?? '').trim().slice(0, 100),
  )
  const [topics, setTopics] = useState<string[]>([])
  const [title, setTitle] = useState('')
  const [questions, setQuestions] = useState<WrongQuestionStat[]>([])
  const [selectedIds, setSelectedIds] = useState<number[]>([])
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [fetching, setFetching] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  const [newCount, setNewCount] = useState(0)
  const [loading, setLoading] = useState(false)
  const [createdSet, setCreatedSet] = useState<CreatedSet | null>(null)
  const [error, setError] = useState('')
  const errorMessage = useRef<HTMLParagraphElement>(null)
  const settingsHeading = useRef<HTMLHeadingElement>(null)

  const validSubject = subjects.data?.some(
    (subject) => subject.id === subjectId,
  )
  const locked = loading || createdSet !== null
  const wrongCount = selectedIds.length
  const limit = Math.min(MAX_WRONG, questions.length)
  const validCount =
    Number.isInteger(newCount) && newCount >= 0 && newCount <= MAX_NEW
  const includesAi = validCount && newCount > 0
  const outOfQuota = quota?.remaining === 0
  const aiCount = createdSet ? createdSet.questionCount - wrongCount : newCount
  const canCreate =
    !locked &&
    validSubject &&
    wrongCount > 0 &&
    wrongCount <= limit &&
    validCount &&
    (!includesAi || !outOfQuota) &&
    title.trim().length <= 200 &&
    topic.length <= 100
  const shortcuts = [3, 5, 10, limit].filter(
    (n, index, values) => n > 0 && n <= limit && values.indexOf(n) === index,
  )
  const availableTopics = new Set(topics)
  if (topic) availableTopics.add(topic)
  for (const { question } of questions) {
    if (question.topic) availableTopics.add(question.topic)
  }

  useEffect(() => {
    if (error) errorMessage.current?.scrollIntoView({ block: 'center' })
  }, [error])

  useEffect(() => {
    if (!validSubject) return
    let active = true
    // API lọc chính xác theo tên chủ đề, kể cả với các câu ở trang sau.
    statsApi
      .getOverview({ subjectId })
      .then(({ data }) => {
        if (active)
          setTopics(
            data.byTopic.flatMap((row) => (row.topic ? [row.topic] : [])),
          )
      })
      .catch(() => {
        // Vẫn có thể lọc theo các chủ đề của danh sách đã tải.
      })
    return () => {
      active = false
    }
  }, [subjectId, validSubject])

  useEffect(() => {
    if (!validSubject) return
    let active = true
    statsApi
      .getWrongQuestions({
        subjectId,
        topic: topic || undefined,
        page,
        pageSize: PAGE_SIZE,
        sort: '-wrongCount',
      })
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
        setTotal(meta.total)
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
  }, [subjectId, validSubject, topic, page, retry])

  function resetSelection(nextTopic: string) {
    setTopic(nextTopic)
    setPage(1)
    setQuestions([])
    setSelectedIds([])
    setTotal(0)
    setFetching(true)
    setLoadFailed(false)
    setError('')
  }

  function selectFirst(value: number) {
    const count = Math.min(limit, Math.max(0, Math.trunc(value) || 0))
    setSelectedIds(questions.slice(0, count).map((row) => row.question.id))
    setError('')
  }

  function changeNewCount(value: number) {
    setNewCount(value)
    setError('')
  }

  function questionSummary() {
    if (!validCount) return 'Kiểm tra số câu'
    if (!wrongCount) return 'Chưa chọn câu'
    const label = includesAi && !createdSet ? 'Dự kiến' : 'Tổng cộng'
    return `${label} ${wrongCount + aiCount} câu`
  }

  function costSummary() {
    if (!validCount) return 'Số câu mới chưa hợp lệ'
    if (createdSet) return 'Đã lưu đề'
    if (!includesAi) return 'Không tốn lượt AI'
    return outOfQuota ? 'Đã hết lượt AI' : 'Dùng 1 lượt AI'
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canCreate) return
    setLoading(true)
    setError('')
    try {
      const { data } = await aiApi.createReviewSet({
        subjectId,
        ...(title.trim() ? { title: title.trim() } : {}),
        ...(topic ? { topic } : {}),
        wrongQuestionCount: wrongCount,
        wrongQuestionIds: selectedIds,
        newQuestionCount: newCount,
      })
      if (includesAi) void refresh()
      setCreatedSet({ id: data.id, questionCount: data.questionCount })
      try {
        const attemptResponse = await attemptsApi.start({
          setId: data.id,
          mode: 'practice',
          timeLimitSec: null,
        })
        toast.success(`Đã tạo đề ôn tập gồm ${data.questionCount} câu.`)
        navigate('/attempts/' + attemptResponse.data.id)
      } catch {
        setError(
          'Đề đã được lưu nhưng chưa mở được bài làm. Bạn có thể mở lại đề đã tạo.',
        )
      }
    } catch (err) {
      if (err instanceof ApiError) {
        switch (err.code) {
          case 'NO_WRONG_QUESTIONS':
            setError('Không còn câu sai phù hợp. Hãy đổi môn học hoặc chủ đề.')
            break
          case 'AI_QUOTA_EXCEEDED':
            void refresh()
            setError('Bạn đã hết lượt AI. Hãy chọn 0 câu mới để tiếp tục ôn.')
            break
          case 'AI_PROVIDER_ERROR':
            setError(
              'AI đang gặp lỗi. Hãy thử lại hoặc chọn 0 câu mới để ôn miễn phí.',
            )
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
    <div className="study-page review-study">
      <form className="review-builder" onSubmit={handleCreate}>
        <section
          className="ui-card review-bank"
          aria-labelledby="review-heading"
        >
          <div className="study-card-heading">
            <h2 id="review-heading">
              <ListChecks size={21} aria-hidden="true" />
              Câu hỏi cần ôn
            </h2>
            {questions.length > 0 && (
              <span className="review-picked">
                Đã chọn {wrongCount}/{total}
              </span>
            )}
          </div>
          <div className="review-filters">
            <div className="ai-generate-field">
              <label htmlFor="review-subject">
                Môn học <span aria-hidden="true">*</span>
              </label>
              <select
                id="review-subject"
                className="ui-input"
                required
                value={validSubject ? subjectId : ''}
                disabled={locked || !subjects.data?.length}
                onChange={(event) => {
                  setSubjectId(Number(event.target.value))
                  setTopics([])
                  resetSelection(subjectId ? '' : topic)
                }}
              >
                <option value="">
                  {subjects.loading ? 'Đang tải môn học…' : 'Chọn môn học'}
                </option>
                {subjects.data?.map((subject) => (
                  <option key={subject.id} value={subject.id}>
                    {subject.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="ai-generate-field">
              <label htmlFor="review-topic">Chủ đề</label>
              <select
                className="ui-input"
                id="review-topic"
                value={topic}
                disabled={locked || !validSubject || !availableTopics.size}
                onChange={(event) => resetSelection(event.target.value)}
              >
                <option value="">Tất cả chủ đề</option>
                {[...availableTopics]
                  .sort((a, b) => a.localeCompare(b, 'vi'))
                  .map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
              </select>
            </div>
          </div>
          {subjects.loading || subjects.error ? (
            <BlockStatus
              loading={subjects.loading}
              error={subjects.error && 'Không thể tải danh sách môn học.'}
              onRetry={subjects.reload}
            />
          ) : subjects.data?.length === 0 ? (
            <div className="review-empty">
              <BookOpen size={28} aria-hidden="true" />
              <h3>Bạn chưa có môn học</h3>
              <Link to="/subjects" className="ui-button ui-button-secondary">
                Thêm môn học
              </Link>
            </div>
          ) : !validSubject ? (
            <div className="review-empty">
              <span className="study-icon">
                <BookOpen size={23} aria-hidden="true" />
              </span>
              <h3>Chọn môn học để xem câu sai</h3>
              <p>Các câu bạn làm sai nhiều nhất sẽ hiện trước.</p>
            </div>
          ) : (
            <>
              {questions.length > 0 && (
                <>
                  <div className="review-shortcuts">
                    <label htmlFor="review-wrong-count">
                      Chọn câu sai nhiều nhất
                    </label>
                    <button
                      type="button"
                      className="ui-button ui-button-ghost"
                      disabled={locked || !wrongCount}
                      onClick={() => selectFirst(0)}
                    >
                      Bỏ chọn
                    </button>
                  </div>
                  <div
                    className="review-presets"
                    role="group"
                    aria-label="Chọn nhanh theo số lần sai"
                  >
                    <input
                      id="review-wrong-count"
                      type="number"
                      className="ui-input"
                      min={1}
                      max={limit}
                      step={1}
                      value={wrongCount || ''}
                      placeholder="0"
                      disabled={locked}
                      onChange={(event) =>
                        selectFirst(event.target.valueAsNumber)
                      }
                    />
                    {shortcuts.map((n) => (
                      <button
                        className="ui-button ui-button-secondary"
                        type="button"
                        key={n}
                        disabled={locked}
                        aria-pressed={
                          wrongCount === n &&
                          questions
                            .slice(0, n)
                            .every((row) =>
                              selectedIds.includes(row.question.id),
                            )
                        }
                        onClick={() => selectFirst(n)}
                      >
                        {n === total ? 'Tất cả' : n + ' câu'}
                      </button>
                    ))}
                  </div>
                  {wrongCount === MAX_WRONG && (
                    <p role="status">
                      Đã chọn tối đa 30 câu. Bỏ chọn một câu để thay bằng câu
                      khác.
                    </p>
                  )}
                  <div
                    className="review-rows"
                    key={subjectId + '/' + topic}
                    role="group"
                    aria-label="Danh sách câu sai"
                  >
                    {questions.map(({ question, wrongCount: mistakes }) => {
                      const checked = selectedIds.includes(question.id)
                      return (
                        <label key={question.id} className="review-row">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={
                              locked || (!checked && wrongCount >= MAX_WRONG)
                            }
                            onChange={() => {
                              setError('')
                              setSelectedIds(
                                checked
                                  ? selectedIds.filter(
                                      (id) => id !== question.id,
                                    )
                                  : [...selectedIds, question.id],
                              )
                            }}
                          />
                          <span>{question.content}</span>
                          <span className="review-meta">
                            {question.topic && <small>{question.topic}</small>}
                            <span
                              className={
                                mistakes >= 4
                                  ? 'review-mistakes frequent'
                                  : 'review-mistakes'
                              }
                            >
                              Sai {mistakes} lần
                            </span>
                          </span>
                        </label>
                      )
                    })}
                  </div>
                </>
              )}
              {fetching ? (
                <p role="status">Đang tải câu hỏi…</p>
              ) : loadFailed ? (
                <BlockStatus
                  loading={false}
                  error="Không thể tải câu hỏi."
                  onRetry={() => {
                    setFetching(true)
                    setLoadFailed(false)
                    setRetry((value) => value + 1)
                  }}
                />
              ) : !questions.length ? (
                <div className="review-empty">
                  <span className="study-icon green">
                    <CircleCheck size={24} aria-hidden="true" />
                  </span>
                  <h3 role="status">
                    {topic
                      ? 'Chưa có câu sai thuộc chủ đề này.'
                      : 'Bạn chưa có câu sai trong môn này.'}
                  </h3>
                  {topic ? (
                    <button
                      type="button"
                      className="ui-button ui-button-secondary"
                      onClick={() => resetSelection('')}
                    >
                      Xem tất cả chủ đề
                    </button>
                  ) : (
                    <Link
                      className="ui-button ui-button-secondary"
                      to={'/exams/start?subjectId=' + subjectId}
                    >
                      Chọn đề luyện tập
                    </Link>
                  )}
                </div>
              ) : (
                page * PAGE_SIZE < total && (
                  <button
                    type="button"
                    className="ui-button ui-button-secondary"
                    disabled={locked}
                    onClick={() => {
                      setFetching(true)
                      setPage(page + 1)
                    }}
                  >
                    Xem thêm câu hỏi ({questions.length}/{total})
                  </button>
                )
              )}
            </>
          )}
        </section>
        <div className="review-side">
          <section
            className="ui-card review-settings"
            aria-labelledby="review-settings-title"
          >
            <div className="study-card-heading">
              <h2
                id="review-settings-title"
                ref={settingsHeading}
                tabIndex={-1}
              >
                <SlidersHorizontal size={20} aria-hidden="true" />
                Thiết lập đề ôn
              </h2>
              <button
                type="button"
                className="ui-button ui-button-ghost review-back"
                onClick={() => navigate(-1)}
                disabled={loading}
              >
                <ArrowLeft size={16} aria-hidden="true" />
                Quay lại
              </button>
            </div>
            <div className="ai-generate-field">
              <label htmlFor="review-title">
                Tên đề <span>(tùy chọn)</span>
              </label>
              <input
                id="review-title"
                value={title}
                className="ui-input"
                disabled={locked}
                onChange={(event) => {
                  setTitle(event.target.value)
                  setError('')
                }}
                maxLength={200}
                placeholder="Mặc định theo ngày ôn tập"
              />
            </div>
            <div className="ai-generate-field">
              <label htmlFor="review-new-count">
                Số câu AI tạo thêm <span>(0–20)</span>
              </label>
              <div
                className="ai-count-presets"
                role="group"
                aria-label="Số câu mới"
              >
                <input
                  type="number"
                  id="review-new-count"
                  className="ui-input"
                  min={0}
                  max={MAX_NEW}
                  step={1}
                  value={Number.isNaN(newCount) ? '' : newCount}
                  required
                  disabled={locked || outOfQuota}
                  aria-invalid={!validCount}
                  aria-describedby={
                    validCount ? 'review-ai-cost' : 'review-ai-error'
                  }
                  onChange={(event) =>
                    changeNewCount(event.target.valueAsNumber)
                  }
                />
                {[0, 5, 10, 20].map((n) => (
                  <button
                    key={n}
                    className="ui-button ui-button-secondary"
                    type="button"
                    aria-pressed={n === newCount}
                    disabled={locked || (outOfQuota && n > 0)}
                    onClick={() => changeNewCount(n)}
                  >
                    {n}
                  </button>
                ))}
              </div>
              {!validCount && (
                <p id="review-ai-error" className="field-error" role="alert">
                  Nhập số nguyên từ 0 đến 20.
                </p>
              )}
            </div>
            {includesAi && !outOfQuota && !createdSet && (
              <p>
                {quota && !quotaFailed && `Còn ${quota.remaining} lượt AI. `}
                Số câu mới có thể ít hơn yêu cầu sau khi lọc câu trùng.
              </p>
            )}
            <dl className="review-breakdown">
              <div>
                <dt>Câu sai đã chọn</dt>
                <dd>{wrongCount}</dd>
              </div>
              <div>
                <dt>Câu mới từ AI</dt>
                <dd>{validCount ? aiCount : '—'}</dd>
              </div>
            </dl>
            {!createdSet && quotaFailed ? (
              <div className="review-hint">
                <p>Chưa tải được số lượt AI.</p>
                <button
                  type="button"
                  className="ui-button ui-button-secondary"
                  onClick={() => void refresh()}
                >
                  Thử lại
                </button>
              </div>
            ) : (
              !createdSet &&
              !error &&
              outOfQuota && (
                <p role="status">
                  {newCount === 0
                    ? 'Đã hết lượt AI. Bạn vẫn có thể ôn miễn phí các câu đã chọn.'
                    : 'Đã hết lượt AI. Chọn 0 câu mới để ôn miễn phí.'}
                </p>
              )
            )}
            {error && (
              <p ref={errorMessage} className="status-error" role="alert">
                {error}
              </p>
            )}
            {loading && (
              <p role="status">
                {createdSet
                  ? 'Đang mở bài làm…'
                  : includesAi
                    ? 'AI đang tạo câu hỏi tương tự…'
                    : 'Đang tạo đề ôn tập…'}
              </p>
            )}
            {createdSet && !loading && (
              <Link
                to={'/subjects/' + subjectId + '/question-sets'}
                className="ui-button ui-button-secondary"
              >
                Xem danh sách đề
              </Link>
            )}
          </section>
          <div className="review-action">
            <div id="review-ai-cost" role="status" aria-atomic="true">
              <strong>{questionSummary()}</strong>
              <span>
                {includesAi && <Sparkles size={16} aria-hidden="true" />}
                {costSummary()}
              </span>
            </div>
            {!createdSet && (
              <button
                type="button"
                className="ui-button ui-button-secondary review-jump"
                aria-label="Thiết lập đề ôn"
                disabled={loading}
                onClick={() => {
                  settingsHeading.current?.focus({ preventScroll: true })
                  settingsHeading.current?.scrollIntoView({ block: 'start' })
                }}
              >
                <SlidersHorizontal size={18} aria-hidden="true" />
                <span>Thiết lập</span>
              </button>
            )}
            {!createdSet || loading ? (
              <button
                type="submit"
                className="ui-button ui-button-primary review-start"
                disabled={!canCreate}
                aria-describedby="review-ai-cost"
              >
                {loading
                  ? createdSet
                    ? 'Đang mở bài…'
                    : 'Đang tạo đề…'
                  : 'Bắt đầu ôn tập'}
                {loading ? (
                  <LoaderCircle size={18} aria-hidden="true" />
                ) : (
                  <ArrowRight size={18} aria-hidden="true" />
                )}
              </button>
            ) : (
              <Link
                className="ui-button ui-button-primary"
                to={
                  '/exams/start?subjectId=' +
                  subjectId +
                  '&setId=' +
                  createdSet.id
                }
              >
                <RotateCcw size={18} aria-hidden="true" />
                Mở đề đã tạo
              </Link>
            )}
          </div>
        </div>
      </form>
    </div>
  )
}
