import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import {
  ArrowRight,
  BookOpen,
  BookOpenCheck,
  Clock,
  Files,
  ListChecks,
  LoaderCircle,
  Shuffle,
  SlidersHorizontal,
  Timer,
} from 'lucide-react'
import { attemptsApi } from '../api/attempts'
import { ApiError } from '../api/client'
import { loadOptions, loadSubjects } from '../api/options'
import { questionSetsApi } from '../api/questionSets'
import type { AttemptMode, QuestionSetSummary } from '../api/types'
import studyOwl from '../assets/study-owl.svg'
import BlockStatus from '../components/BlockStatus'
import { useBlockData } from '../hooks/useBlockData'
import { saveAttemptPrefs } from '../utils/attemptUx'
import './StartAttemptPage.css'

const TIME_PRESETS = [15, 30, 45, 60, 90]
const MODES = [
  {
    id: 'practice',
    name: 'Ôn tập',
    icon: BookOpenCheck,
    description: 'Không giới hạn thời gian. Xem đáp án ngay sau mỗi câu.',
  },
  {
    id: 'exam',
    name: 'Thi thử',
    icon: Timer,
    description: 'Đếm ngược và tự nộp khi hết giờ. Xem điểm sau khi nộp.',
  },
] as const

export default function StartAttemptPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const subjects = useBlockData(loadSubjects)
  const [subjectId, setSubjectId] = useState(
    searchParams.get('subjectId') ?? '',
  )
  const [setId, setSetId] = useState(searchParams.get('setId') ?? '')
  const [sets, setSets] = useState<QuestionSetSummary[] | null>(null)
  const [setsFailed, setSetsFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  const [mode, setMode] = useState<AttemptMode>('practice')
  const [minutes, setMinutes] = useState('30')
  const [shuffleQuestions, setShuffleQuestions] = useState(false)
  const [shuffleOptions, setShuffleOptions] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const starting = useRef(false)

  const subject = subjects.data?.find((item) => String(item.id) === subjectId)
  const selectedSet = sets?.find((item) => String(item.id) === setId)
  const loadingSets = !!subject && !sets && !setsFailed
  const invalidSubject = !!subjects.data?.length && !!subjectId && !subject
  const setIssue =
    sets?.length && setId && !selectedSet
      ? 'Không tìm thấy đề trong môn này. Hãy chọn đề khác.'
      : selectedSet?.questionCount === 0
        ? 'Đề kiểm tra chưa có câu hỏi. Vui lòng chọn đề khác.'
        : ''
  const exam = mode === 'exam'
  const minutesNumber = Number(minutes)
  const validTime =
    !exam ||
    (Number.isInteger(minutesNumber) &&
      minutesNumber >= 1 &&
      minutesNumber <= 180)
  const duration = !exam
    ? 'Không giới hạn'
    : validTime
      ? `${minutesNumber} phút`
      : 'Chưa hợp lệ'
  const canStart =
    !!subject && !!selectedSet?.questionCount && validTime && !submitting

  useEffect(() => {
    if (!subject) return
    let active = true
    loadOptions((page) =>
      questionSetsApi.getAll(subject.id, { page, pageSize: 100 }),
    )
      .then((data) => {
        if (active) setSets(data)
      })
      .catch(() => {
        if (active) setSetsFailed(true)
      })
    return () => {
      active = false
    }
  }, [subject, retry])

  function updateMinutes(value: string) {
    setMinutes(value)
    setError('')
  }

  async function handleStart(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canStart || !sets || !selectedSet || starting.current) return

    const form = event.currentTarget
    starting.current = true
    setError('')
    setSubmitting(true)
    try {
      const response = await attemptsApi.start({
        setId: selectedSet.id,
        mode,
        timeLimitSec: exam ? minutesNumber * 60 : null,
      })
      saveAttemptPrefs(response.data.id, { shuffleQuestions, shuffleOptions })
      navigate(`/attempts/${response.data.id}`)
    } catch (err) {
      starting.current = false
      setSubmitting(false)
      const code = err instanceof ApiError ? err.code : null
      if (code === 'EMPTY_QUESTION_SET') {
        setSets(
          sets.map((item) =>
            item.id === selectedSet.id ? { ...item, questionCount: 0 } : item,
          ),
        )
      } else if (code === 'NOT_FOUND') {
        setSets(sets.filter((item) => item.id !== selectedSet.id))
      } else {
        setError(
          err instanceof Error
            ? err.message
            : 'Không thể bắt đầu làm bài. Vui lòng thử lại.',
        )
      }
      // Đợi React mở lại các điều khiển trước khi đưa focus đến nơi xử lý lỗi.
      requestAnimationFrame(() => {
        const selector =
          code === 'EMPTY_QUESTION_SET' || code === 'NOT_FOUND'
            ? '#attempt-set:enabled, .launch-empty a'
            : 'button[type="submit"]'
        const target = form.querySelector<HTMLElement>(selector)
        target?.focus()
        target?.scrollIntoView({ block: 'center' })
      })
    }
  }

  return (
    <section className="study-page launch-page">
      <header className="study-title">
        <div>
          <h1>Bắt đầu làm bài</h1>
          <p>Chọn đề và cách bạn muốn luyện tập.</p>
        </div>
      </header>

      <form
        className="launch-form"
        onSubmit={handleStart}
        aria-busy={submitting}
        noValidate
      >
        <div className="ui-card launch-settings">
          <section
            className="launch-source"
            aria-labelledby="launch-source-title"
          >
            <h2 id="launch-source-title">
              <Files size={20} aria-hidden="true" />
              Chọn đề
            </h2>
            <div className="launch-fields">
              <div className="launch-field">
                <label htmlFor="attempt-subject">
                  Môn học <span aria-hidden="true">*</span>
                </label>
                <select
                  id="attempt-subject"
                  className="ui-input"
                  required
                  value={subject ? subjectId : ''}
                  aria-invalid={invalidSubject}
                  aria-describedby={
                    invalidSubject ? 'launch-subject-error' : undefined
                  }
                  disabled={!subjects.data?.length || submitting}
                  onChange={(event) => {
                    setSubjectId(event.target.value)
                    setSetId('')
                    setSets(null)
                    setSetsFailed(false)
                    setError('')
                  }}
                >
                  <option value="">
                    {subjects.loading ? 'Đang tải môn học…' : 'Chọn môn học'}
                  </option>
                  {subjects.data?.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="launch-field">
                <label htmlFor="attempt-set">
                  Đề kiểm tra <span aria-hidden="true">*</span>
                </label>
                <select
                  id="attempt-set"
                  className="ui-input"
                  required
                  value={selectedSet ? setId : ''}
                  aria-invalid={!!setIssue}
                  aria-describedby={setIssue ? 'launch-set-error' : undefined}
                  disabled={!subject || !sets?.length || submitting}
                  onChange={(event) => {
                    setSetId(event.target.value)
                    setError('')
                  }}
                >
                  <option value="">
                    {loadingSets ? 'Đang tải đề…' : 'Chọn đề kiểm tra'}
                  </option>
                  {sets?.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.title}
                      {item.questionCount === 0 ? ' (Trống)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <BlockStatus
              loading={subjects.loading || loadingSets}
              error={
                subjects.error
                  ? 'Không thể tải danh sách môn học.'
                  : setsFailed
                    ? 'Không thể tải danh sách đề.'
                    : null
              }
              onRetry={() => {
                if (subjects.error) subjects.reload()
                else {
                  setSetsFailed(false)
                  setRetry((value) => value + 1)
                }
              }}
            />
            {subjects.data?.length === 0 ? (
              <div className="launch-empty">
                <p role="status">Bạn chưa có môn học nào.</p>
                <Link className="ui-button ui-button-secondary" to="/subjects">
                  Thêm môn học
                </Link>
              </div>
            ) : invalidSubject ? (
              <p id="launch-subject-error" role="alert" className="field-error">
                Môn học trong liên kết không còn khả dụng. Hãy chọn môn khác.
              </p>
            ) : subject && sets?.length === 0 ? (
              <div className="launch-empty">
                <p role="status">Môn học này chưa có đề kiểm tra.</p>
                <Link
                  className="ui-button ui-button-secondary"
                  to={`/exams/manual?subjectId=${subject.id}`}
                >
                  Tạo đề thủ công
                </Link>
              </div>
            ) : (
              setIssue && (
                <p id="launch-set-error" role="alert" className="field-error">
                  {setIssue}
                </p>
              )
            )}
          </section>

          <fieldset className="launch-modes" disabled={submitting}>
            <legend>
              <span>
                <SlidersHorizontal size={20} aria-hidden="true" />
                Chế độ làm bài
              </span>
            </legend>
            <div className="launch-mode-grid">
              {MODES.map(({ id, name, icon: Icon, description }) => (
                <label key={id} className={`launch-mode launch-${id}`}>
                  <span className="study-icon">
                    <Icon size={21} aria-hidden="true" />
                  </span>
                  <strong>{name}</strong>
                  <input
                    type="radio"
                    name="attempt-mode"
                    value={id}
                    checked={mode === id}
                    onChange={() => {
                      setMode(id)
                      setError('')
                    }}
                  />
                  <small>{description}</small>
                </label>
              ))}
            </div>
          </fieldset>

          {exam && (
            <div className="launch-field">
              <label htmlFor="attempt-minutes">
                Thời gian thi thử <small>(1–180 phút)</small>
              </label>
              <div
                className="launch-times"
                role="group"
                aria-label="Thời gian thi thử tính bằng phút"
              >
                <div className="launch-time-input">
                  <input
                    id="attempt-minutes"
                    className="ui-input"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={180}
                    step={1}
                    required
                    value={minutes}
                    disabled={submitting}
                    aria-invalid={!validTime}
                    aria-describedby={
                      validTime ? undefined : 'launch-time-error'
                    }
                    onChange={(event) => updateMinutes(event.target.value)}
                  />
                  <span aria-hidden="true">phút</span>
                </div>
                {TIME_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className="ui-button ui-button-secondary"
                    disabled={submitting}
                    aria-pressed={minutesNumber === preset}
                    aria-label={`${preset} phút`}
                    onClick={() => updateMinutes(String(preset))}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              {!validTime && (
                <p id="launch-time-error" className="field-error" role="alert">
                  Nhập số phút nguyên từ 1 đến 180.
                </p>
              )}
            </div>
          )}

          <fieldset className="launch-shuffle" disabled={submitting}>
            <legend>
              <span>
                <Shuffle size={19} aria-hidden="true" />
                Tùy chọn xáo trộn
              </span>
            </legend>
            <div className="launch-switches">
              <label>
                <input
                  type="checkbox"
                  role="switch"
                  checked={shuffleQuestions}
                  onChange={(event) =>
                    setShuffleQuestions(event.target.checked)
                  }
                />
                Thứ tự câu hỏi
              </label>
              <label>
                <input
                  type="checkbox"
                  role="switch"
                  checked={shuffleOptions}
                  onChange={(event) => setShuffleOptions(event.target.checked)}
                />
                Thứ tự đáp án
              </label>
            </div>
          </fieldset>
        </div>

        <div className="launch-side">
          <section className="launch-summary" aria-label="Tóm tắt bài làm">
            <div className="launch-cover">
              <div>
                <span
                  className={exam ? 'launch-badge is-exam' : 'launch-badge'}
                >
                  {exam ? (
                    <Timer size={15} aria-hidden="true" />
                  ) : (
                    <BookOpenCheck size={15} aria-hidden="true" />
                  )}
                  {exam ? 'Thi thử' : 'Ôn tập'}
                </span>
                <h2 title={selectedSet?.title}>
                  {selectedSet?.title ?? 'Chưa chọn đề'}
                </h2>
              </div>
              <img src={studyOwl} alt="" width="140" height="105" />
            </div>
            <dl className="launch-details">
              <div>
                <dt>
                  <BookOpen size={17} aria-hidden="true" />
                  Môn học
                </dt>
                <dd title={subject?.name}>{subject?.name ?? 'Chưa chọn'}</dd>
              </div>
              <div>
                <dt>
                  <ListChecks size={17} aria-hidden="true" />
                  Số câu hỏi
                </dt>
                <dd>
                  {selectedSet ? `${selectedSet.questionCount} câu` : '—'}
                </dd>
              </div>
              <div>
                <dt>
                  <Clock size={17} aria-hidden="true" />
                  Thời gian
                </dt>
                <dd>{duration}</dd>
              </div>
            </dl>
            {error && (
              <p id="launch-start-error" className="field-error" role="alert">
                {error}
              </p>
            )}
          </section>
          <div className="launch-action">
            <div
              className="launch-total"
              id="launch-total"
              role="status"
              aria-atomic="true"
            >
              <strong>
                {selectedSet
                  ? `${selectedSet.questionCount} câu hỏi`
                  : subject
                    ? 'Chọn đề'
                    : 'Chọn môn học'}
              </strong>
              <span>{duration}</span>
            </div>
            <button
              type="submit"
              className="ui-button ui-button-primary"
              disabled={!canStart}
              aria-describedby={
                error ? 'launch-total launch-start-error' : 'launch-total'
              }
            >
              {submitting
                ? 'Đang mở bài…'
                : exam
                  ? 'Bắt đầu thi thử'
                  : 'Bắt đầu ôn tập'}
              {submitting ? (
                <LoaderCircle
                  className="launch-spinner"
                  size={18}
                  aria-hidden="true"
                />
              ) : (
                <ArrowRight size={18} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </form>
    </section>
  )
}
