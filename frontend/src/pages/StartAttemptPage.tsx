import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { BookOpenCheck, Clock, Shuffle } from 'lucide-react'
import { attemptsApi } from '../api/attempts'
import { questionSetsApi } from '../api/questionSets'
import { subjectsApi } from '../api/subjects'
import type { AttemptMode, QuestionSetSummary, Subject } from '../api/types'
import { ApiError } from '../api/client'
import { saveAttemptPrefs } from '../utils/attemptUx'

const TIME_PRESETS = [15, 30, 45, 60, 90]

export default function StartAttemptPage() {
  const navigate = useNavigate()

  const [searchParams] = useSearchParams()

  const initialSubjectId = searchParams.get('subjectId') ?? ''

  const initialSetId = searchParams.get('setId') ?? ''

  const [subjects, setSubjects] = useState<Subject[]>([])
  const [subjectId, setSubjectId] = useState(initialSubjectId)
  const [sets, setSets] = useState<QuestionSetSummary[]>([])
  const [setId, setSetId] = useState(initialSetId)

  const [mode, setMode] = useState<AttemptMode>('practice')
  const [minutes, setMinutes] = useState('30')
  const [shuffleQuestions, setShuffleQuestions] = useState(false)
  const [shuffleOptions, setShuffleOptions] = useState(false)

  const [loadingSubjects, setLoadingSubjects] = useState(true)
  const [loadingSets, setLoadingSets] = useState(Boolean(initialSubjectId))
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const minutesNumber = Number(minutes)

  useEffect(() => {
    let active = true

    subjectsApi
      .getAll({ page: 1, pageSize: 100 })
      .then((response) => {
        if (!active) return
        setSubjects(response.data)
        setLoadingSubjects(false)
      })
      .catch((err: unknown) => {
        if (!active) return
        setError(
          err instanceof Error ? err.message : 'Không thể tải danh sách môn.',
        )
        setLoadingSubjects(false)
      })

    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!subjectId) return

    let active = true

    questionSetsApi
      .getAll(Number(subjectId), { page: 1, pageSize: 100 })
      .then((response) => {
        if (!active) return
        setSets(response.data)
        setLoadingSets(false)
      })
      .catch((err: unknown) => {
        if (!active) return
        setError(
          err instanceof Error
            ? err.message
            : 'Không thể tải danh sách đề kiểm tra.',
        )
        setLoadingSets(false)
      })

    return () => {
      active = false
    }
  }, [subjectId])

  const selectedSet = sets.find((set) => set.id === Number(setId))

  async function handleStart(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (submitting) return

    if (!selectedSet) {
      setError('Vui lòng chọn đề kiểm tra.')
      return
    }

    if (selectedSet.questionCount === 0) {
      setError('Đề kiểm tra chưa có câu hỏi. Vui lòng chọn đề khác.')
      return
    }

    if (
      mode === 'exam' &&
      (minutes.trim() === '' ||
        !Number.isInteger(minutesNumber) ||
        minutesNumber < 1 ||
        minutesNumber > 180)
    ) {
      setError('Thời gian thi thử phải từ 1 đến 180 phút.')
      return
    }

    setError('')
    setSubmitting(true)

    try {
      const response = await attemptsApi.start({
        setId: selectedSet.id,
        mode,
        timeLimitSec: mode === 'exam' ? minutesNumber * 60 : null,
      })

      saveAttemptPrefs(response.data.id, {
        shuffleQuestions,
        shuffleOptions,
      })

      navigate(`/attempts/${response.data.id}`)
    } catch (err) {
      if (err instanceof ApiError && err.code === 'EMPTY_QUESTION_SET') {
        setError('Đề kiểm tra chưa có câu hỏi. Vui lòng chọn đề khác.')
      } else {
        setError(
          err instanceof Error
            ? err.message
            : 'Không thể bắt đầu làm bài. Vui lòng thử lại.',
        )
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="subjects-page start-attempt-page">
      <header>
        <h1>Bắt đầu làm bài</h1>
        <p>Chọn đề kiểm tra, chế độ và tùy chỉnh phiên làm bài phù hợp.</p>
      </header>

      <form className="start-attempt-form" onSubmit={handleStart} noValidate>
        <div>
          <label htmlFor="attempt-subject">Môn học *</label>
          <select
            id="attempt-subject"
            value={subjectId}
            disabled={loadingSubjects || submitting}
            onChange={(event) => {
              setSubjectId(event.target.value)
              setSetId('')
              setSets([])
              setError('')
              setLoadingSets(Boolean(event.target.value))
            }}
          >
            <option value="">-- Chọn môn học --</option>
            {subjects.map((subject) => (
              <option key={subject.id} value={subject.id}>
                {subject.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="attempt-set">Đề kiểm tra *</label>
          <select
            id="attempt-set"
            value={setId}
            disabled={!subjectId || loadingSets || submitting}
            onChange={(event) => {
              setSetId(event.target.value)
              setError('')
            }}
          >
            <option value="">-- Chọn đề kiểm tra --</option>
            {sets.map((set) => (
              <option key={set.id} value={set.id}>
                {set.title} ({set.questionCount} câu)
              </option>
            ))}
          </select>
        </div>

        {loadingSets && <p role="status">Đang tải danh sách đề...</p>}

        {subjectId && !loadingSets && sets.length === 0 && !error && (
          <p role="status">
            Môn học này chưa có đề kiểm tra. Vui lòng tạo đề trước khi bắt đầu
            làm bài.
          </p>
        )}

        {selectedSet?.questionCount === 0 && (
          <p className="field-error" role="alert">
            Đề này chưa có câu hỏi và không thể bắt đầu làm bài.
          </p>
        )}

        <fieldset className="ux-mode-fieldset">
          <legend>Chế độ làm bài *</legend>

          <div className="ux-mode-card-grid">
            <label
              className={
                mode === 'practice' ? 'ux-mode-card selected' : 'ux-mode-card'
              }
            >
              <input
                type="radio"
                name="attempt-mode"
                checked={mode === 'practice'}
                onChange={() => setMode('practice')}
                disabled={submitting}
              />
              <span className="ux-mode-card-head">
                <BookOpenCheck size={18} aria-hidden="true" />
                <strong>Ôn tập</strong>
              </span>
              <small>
                Không giới hạn thời gian. Xem đáp án đúng và giải thích ngay sau
                mỗi câu.
              </small>
            </label>

            <label
              className={
                mode === 'exam' ? 'ux-mode-card selected' : 'ux-mode-card'
              }
            >
              <input
                type="radio"
                name="attempt-mode"
                checked={mode === 'exam'}
                onChange={() => setMode('exam')}
                disabled={submitting}
              />
              <span className="ux-mode-card-head">
                <Clock size={18} aria-hidden="true" />
                <strong>Thi thử</strong>
              </span>
              <small>
                Có đồng hồ đếm ngược, tự động nộp khi hết giờ và chấm điểm sau
                khi hoàn tất.
              </small>
            </label>
          </div>
        </fieldset>

        {mode === 'exam' && (
          <div className="ux-time-picker">
            <label htmlFor="attempt-minutes">
              Thời gian thi thử (1–180 phút)
            </label>

            <div
              className="ux-time-presets"
              role="group"
              aria-label="Chọn nhanh thời gian"
            >
              {TIME_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  disabled={submitting}
                  className={
                    minutesNumber === preset
                      ? 'ux-preset-chip active'
                      : 'ux-preset-chip'
                  }
                  onClick={() => {
                    setMinutes(String(preset))
                    setError('')
                  }}
                >
                  {preset} phút
                </button>
              ))}
            </div>

            <input
              id="attempt-minutes"
              type="number"
              min={1}
              max={180}
              step={1}
              value={minutes}
              disabled={submitting}
              onChange={(event) => setMinutes(event.target.value)}
            />
          </div>
        )}

        <div className="ux-shuffle-options">
          <span className="ux-shuffle-heading">
            <Shuffle size={15} aria-hidden="true" />
            <strong>Tùy chọn hiển thị</strong>
          </span>

          <label className="ux-check-row">
            <input
              type="checkbox"
              checked={shuffleQuestions}
              disabled={submitting}
              onChange={(event) => setShuffleQuestions(event.target.checked)}
            />
            <span>Xáo trộn thứ tự câu hỏi trong lượt này</span>
          </label>

          <label className="ux-check-row">
            <input
              type="checkbox"
              checked={shuffleOptions}
              disabled={submitting}
              onChange={(event) => setShuffleOptions(event.target.checked)}
            />
            <span>Xáo trộn thứ tự đáp án A / B / C / D</span>
          </label>
        </div>

        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={
            submitting ||
            loadingSets ||
            loadingSubjects ||
            !selectedSet ||
            selectedSet.questionCount === 0
          }
        >
          {submitting
            ? 'Đang bắt đầu...'
            : mode === 'exam'
              ? `Bắt đầu thi thử (${Number.isInteger(minutesNumber) && minutesNumber > 0 ? `${minutesNumber} phút` : '...'})`
              : 'Bắt đầu ôn tập ngay'}
        </button>
      </form>
    </section>
  )
}
