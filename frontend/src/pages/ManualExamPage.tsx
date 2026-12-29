import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  FilePlus2,
  ListChecks,
  Search,
  SearchX,
  X,
} from 'lucide-react'
import { subjectsApi } from '../api/subjects'
import type { Difficulty, Question } from '../api/types'
import BlockStatus from '../components/BlockStatus'
import { LibraryPagination } from '../components/Library'
import { useToast } from '../context/toast-context'
import { useBlockData } from '../hooks/useBlockData'
import { useConfirmation } from '../hooks/useConfirmation'
import {
  MAX_SET_QUESTIONS,
  useQuestionSetForm,
} from '../hooks/useQuestionSetForm'
import './ManualExamPage.css'

const levels = {
  easy: { name: 'Dễ', tone: 'green' },
  medium: { name: 'Trung bình', tone: 'amber' },
  hard: { name: 'Khó', tone: 'hard' },
}

async function getSubjects() {
  const { data } = await subjectsApi.getAll({
    page: 1,
    pageSize: 100,
    sort: 'name',
  })
  return data
}

function parseSubjectId(value: string | null): number | null {
  if (!value || !/^[1-9]\d*$/.test(value)) return null

  const id = Number(value)
  return Number.isSafeInteger(id) ? id : null
}

export default function ManualExamPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const toast = useToast()
  const { ask, confirmation } = useConfirmation()
  const subjects = useBlockData(getSubjects)
  const [subject, setSubject] = useState(() =>
    parseSubjectId(searchParams.get('subjectId')),
  )
  const subjectId = subjects.data?.some((item) => item.id === subject)
    ? subject
    : null
  const listPath = subjectId
    ? `/subjects/${subjectId}/question-sets`
    : '/subjects'
  const form = useQuestionSetForm({
    subjectId,
    onSuccess() {
      toast.success('Đã tạo đề kiểm tra.')
      navigate(listPath)
    },
  })
  const { selected, selectedIds, availableQuestions, loading, error, title } =
    form
  const {
    topic,
    difficulty,
    total,
    page,
    pageSize,
    loadingQuestions,
    loadError,
  } = form
  const bank = useRef<HTMLElement>(null)
  const preview = useRef<HTMLElement>(null)
  const saveError = useRef<HTMLParagraphElement>(null)
  const order = useRef<HTMLOListElement>(null)
  const [announcement, setAnnouncement] = useState('')
  const [inPreview, setInPreview] = useState(false)
  const hasFilters = Boolean(topic || difficulty)
  const hasResults =
    !loadingQuestions && !loadError && availableQuestions.length > 0
  const { remaining } = form
  const hasTitleError = !!error && !title.trim()
  const count = selected.length

  useEffect(() => {
    if (!preview.current) return
    // Đổi hướng nút tắt khi phần xem đề đã hiện phía trên thanh thao tác.
    const observer = new IntersectionObserver(
      ([entry]) => setInPreview(entry.isIntersecting),
      { rootMargin: '0px 0px -155px' },
    )
    observer.observe(preview.current)
    return () => observer.disconnect()
  }, [subjects.data])

  useEffect(() => {
    if (error) saveError.current?.scrollIntoView({ block: 'center' })
  }, [error])

  async function changeSubject(next: number | null) {
    if (next === subjectId) return
    if (
      count &&
      !(await ask({
        title: 'Đổi môn học?',
        description: `Bạn sẽ bỏ chọn ${count} câu của môn hiện tại. Tên đề vẫn được giữ lại.`,
        confirmLabel: 'Đổi môn',
        tone: 'danger',
      }))
    )
      return

    form.resetSelection()
    setAnnouncement('')
    setSubject(next)
  }

  async function leave(path: string) {
    if (
      (count || title.trim()) &&
      !(await ask({
        title: 'Dừng tạo đề?',
        description: 'Tên đề và các câu đã chọn sẽ không được lưu.',
        confirmLabel: 'Rời trang',
        tone: 'danger',
      }))
    )
      return
    navigate(path)
  }

  function jumpTo(section: HTMLElement | null) {
    section?.focus({ preventScroll: true })
    section?.scrollIntoView({ block: 'start' })
  }

  function move(index: number, direction: -1 | 1) {
    const next = index + direction
    form.moveQuestion(index, direction)
    setAnnouncement(`Đã chuyển câu ${index + 1} đến vị trí ${next + 1}.`)
    requestAnimationFrame(() => {
      const row = order.current?.children[next]
      if (!row) return
      const action =
        row.querySelector<HTMLButtonElement>(
          direction === 1 ? '.move-down:enabled' : '.move-up:enabled',
        ) ?? row.querySelector<HTMLButtonElement>('button:enabled')
      action?.focus()
      row.scrollIntoView({ block: 'nearest' })
    })
  }

  function remove(item: Question, index: number) {
    form.toggleQuestion(item)
    setAnnouncement(`Đã bỏ câu ${index + 1} khỏi đề.`)
    requestAnimationFrame(() => {
      const row = order.current?.children[Math.min(index, count - 2)]
      if (row) row.querySelector<HTMLButtonElement>('.manual-remove')?.focus()
      else preview.current?.focus()
    })
  }

  return (
    <section className="study-page library manual-page">
      <header className="study-title">
        <div>
          <h1>Tạo đề thủ công</h1>
          <p>Chọn câu hỏi và sắp xếp thứ tự trong đề.</p>
        </div>
        <button
          type="button"
          className="ui-button ui-button-ghost manual-back"
          aria-label="Danh sách môn"
          disabled={loading}
          onClick={() => void leave('/subjects')}
        >
          <ArrowLeft size={17} aria-hidden="true" />
          <span>Danh sách môn</span>
        </button>
        <button
          type="button"
          className="ui-button ui-button-ghost manual-close"
          disabled={loading}
          onClick={() => void leave(listPath)}
        >
          Hủy
        </button>
      </header>

      {subjects.loading || subjects.error ? (
        <BlockStatus
          loading={subjects.loading}
          error={subjects.error && 'Không thể tải danh sách môn học.'}
          onRetry={subjects.reload}
        />
      ) : !subjects.data?.length ? (
        <div className="ui-card manual-empty">
          <span className="study-icon">
            <BookOpen aria-hidden="true" />
          </span>
          <h2>Bạn chưa có môn học</h2>
          <p>Thêm môn học và câu hỏi đầu tiên để tạo đề.</p>
          <Link className="ui-button ui-button-primary" to="/subjects">
            Thêm môn học
          </Link>
        </div>
      ) : (
        <form
          className="manual-builder"
          aria-busy={loading}
          onSubmit={form.handleSubmit}
          noValidate
        >
          <div className="ui-card manual-fields">
            <div className="manual-field">
              <label htmlFor="manual-exam-subject">
                Môn học <span aria-hidden="true">*</span>
              </label>
              <select
                className="ui-input"
                id="manual-exam-subject"
                value={subjectId ?? ''}
                required
                disabled={loading}
                onChange={(event) =>
                  void changeSubject(parseSubjectId(event.target.value))
                }
              >
                <option value="">Chọn môn học</option>
                {subjects.data.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="manual-field">
              <label htmlFor="question-set-title">
                Tên đề kiểm tra <span aria-hidden="true">*</span>
              </label>
              <input
                id="question-set-title"
                className="ui-input"
                required
                maxLength={200}
                value={title}
                placeholder="Đề ôn tập giữa kỳ"
                disabled={loading}
                aria-invalid={hasTitleError}
                aria-describedby={
                  hasTitleError ? 'manual-title-error' : undefined
                }
                onChange={(e) => form.changeTitle(e.target.value)}
              />
              {hasTitleError && (
                <p className="field-error" id="manual-title-error" role="alert">
                  {error}
                </p>
              )}
            </div>
          </div>

          <section
            className="ui-card manual-bank"
            ref={bank}
            inert={loading}
            tabIndex={-1}
            aria-labelledby="manual-bank-title"
          >
            <div className="study-card-heading">
              <h2 id="manual-bank-title">
                <ListChecks size={21} aria-hidden="true" />
                Ngân hàng câu hỏi
              </h2>
              {subjectId && !loadingQuestions && !loadError && (
                <span className="library-tag muted" role="status">
                  {total} câu
                </span>
              )}
            </div>
            {!subjectId ? (
              <div className="manual-empty">
                <span className="study-icon">
                  <BookOpen size={22} aria-hidden="true" />
                </span>
                <h3>Chọn môn học để xem câu hỏi</h3>
                <p>Bạn có thể lọc theo chủ đề và độ khó.</p>
              </div>
            ) : (
              <>
                <div className="manual-filters">
                  <div className="manual-field">
                    <label htmlFor="manual-exam-topic">Chủ đề / Chương</label>
                    <div className="library-search">
                      <Search size={18} aria-hidden="true" />
                      <input
                        id="manual-exam-topic"
                        className="ui-input"
                        type="search"
                        disabled={loading}
                        value={topic}
                        placeholder="Tìm chủ đề"
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') e.preventDefault()
                        }}
                        onChange={(e) =>
                          form.filter(e.target.value, difficulty)
                        }
                      />
                    </div>
                  </div>
                  <div className="manual-field">
                    <label htmlFor="manual-exam-difficulty">Độ khó</label>
                    <select
                      className="ui-input"
                      id="manual-exam-difficulty"
                      value={difficulty}
                      disabled={loading}
                      onChange={(e) =>
                        form.filter(topic, e.target.value as Difficulty | '')
                      }
                    >
                      <option value="">Tất cả</option>
                      {Object.entries(levels).map(([value, level]) => (
                        <option key={value} value={value}>
                          {level.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <BlockStatus
                  loading={loadingQuestions}
                  error={loadError}
                  onRetry={form.reload}
                />
                {!loadingQuestions &&
                  !loadError &&
                  !availableQuestions.length && (
                    <div className="manual-empty">
                      {hasFilters ? (
                        <>
                          <SearchX size={26} aria-hidden="true" />
                          <h3 role="status">Không tìm thấy câu hỏi phù hợp</h3>
                          <button
                            type="button"
                            className="ui-button ui-button-secondary"
                            disabled={loading}
                            onClick={() => form.filter('', '')}
                          >
                            Xóa bộ lọc
                          </button>
                        </>
                      ) : (
                        <>
                          <BookOpen size={26} aria-hidden="true" />
                          <h3 role="status">Môn này chưa có câu hỏi</h3>
                          <Link
                            className="ui-button ui-button-secondary"
                            to={`/subjects/${subjectId}/questions`}
                          >
                            Thêm câu hỏi
                          </Link>
                        </>
                      )}
                    </div>
                  )}
                {hasResults && (
                  <>
                    <div className="manual-tools">
                      <button
                        type="button"
                        className="ui-button ui-button-ghost"
                        onClick={form.togglePage}
                        disabled={
                          loading || count + remaining > MAX_SET_QUESTIONS
                        }
                      >
                        {remaining
                          ? total > pageSize
                            ? 'Chọn cả trang'
                            : 'Chọn tất cả'
                          : total > pageSize || hasFilters
                            ? 'Bỏ chọn trang này'
                            : 'Bỏ chọn tất cả'}
                      </button>
                      {hasFilters && (
                        <button
                          type="button"
                          className="ui-button ui-button-ghost"
                          disabled={loading}
                          onClick={() => form.filter('', '')}
                        >
                          Xóa bộ lọc
                        </button>
                      )}
                    </div>
                    {count + remaining > MAX_SET_QUESTIONS && (
                      <p role="status">
                        {count === MAX_SET_QUESTIONS
                          ? 'Đã đủ 200 câu. Bỏ chọn một câu để thêm câu khác.'
                          : `Bạn có thể chọn thêm ${MAX_SET_QUESTIONS - count} câu.`}
                      </p>
                    )}
                    <div
                      className="manual-choices"
                      role="group"
                      aria-label="Danh sách câu hỏi"
                    >
                      {availableQuestions.map((item) => {
                        const checked = selectedIds.includes(item.id)
                        const level = levels[item.difficulty]
                        return (
                          <label key={item.id} className="manual-choice">
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={
                                loading ||
                                (!checked && count >= MAX_SET_QUESTIONS)
                              }
                              onChange={() => form.toggleQuestion(item)}
                            />
                            <span>{item.content}</span>
                            <span className="manual-meta">
                              {item.topic && <small>{item.topic}</small>}
                              <span className={`library-tag ${level.tone}`}>
                                {level.name}
                              </span>
                            </span>
                          </label>
                        )
                      })}
                    </div>
                    <LibraryPagination
                      meta={{ page, pageSize, total }}
                      onChange={(next) => {
                        if (loading) return
                        form.changePage(next)
                        jumpTo(bank.current)
                      }}
                    />
                  </>
                )}
              </>
            )}
          </section>

          <div className="manual-side">
            <section
              className="manual-preview"
              ref={preview}
              tabIndex={-1}
              aria-labelledby="manual-preview-title"
            >
              <div className="study-card-heading">
                <h2 id="manual-preview-title">
                  <ClipboardList size={20} aria-hidden="true" />
                  Đề của bạn
                </h2>
                <span className="library-tag" role="status" aria-atomic="true">
                  Đã chọn {count}/{MAX_SET_QUESTIONS}
                </span>
              </div>
              {count === 0 ? (
                <div className="manual-empty">
                  <span className="study-icon">
                    <FilePlus2 size={22} aria-hidden="true" />
                  </span>
                  <h3>Chưa chọn câu hỏi</h3>
                  <p>Chọn câu trong ngân hàng để thêm vào đề.</p>
                </div>
              ) : (
                <>
                  <div
                    className="library-meta"
                    role="group"
                    aria-label="Số câu theo độ khó"
                  >
                    {Object.entries(levels).map(([value, level]) => (
                      <span key={value} className={`library-tag ${level.tone}`}>
                        {level.name}{' '}
                        {
                          selected.filter((item) => item.difficulty === value)
                            .length
                        }
                      </span>
                    ))}
                  </div>
                  <ol
                    className="manual-order"
                    ref={order}
                    aria-label="Thứ tự câu hỏi trong đề"
                  >
                    {selected.map((item, index) => (
                      <li key={item.id}>
                        <span className="manual-number" aria-hidden="true">
                          {index + 1}
                        </span>
                        <span>{item.content}</span>
                        <div>
                          <button
                            type="button"
                            className="ui-button ui-button-ghost move-up"
                            aria-label={`Chuyển câu ${index + 1} lên`}
                            title="Chuyển lên"
                            disabled={loading || index === 0}
                            onClick={() => move(index, -1)}
                          >
                            <ArrowUp size={17} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="ui-button ui-button-ghost move-down"
                            aria-label={`Chuyển câu ${index + 1} xuống`}
                            title="Chuyển xuống"
                            disabled={loading || index === count - 1}
                            onClick={() => move(index, 1)}
                          >
                            <ArrowDown size={17} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="ui-button ui-button-ghost manual-remove"
                            aria-label={`Bỏ chọn câu ${index + 1}`}
                            title="Bỏ chọn"
                            disabled={loading}
                            onClick={() => remove(item, index)}
                          >
                            <X size={17} aria-hidden="true" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ol>
                </>
              )}
              <span className="manual-announce" role="status">
                {announcement}
              </span>
              {error && !hasTitleError && (
                <p className="field-error" role="alert" ref={saveError}>
                  {error}
                </p>
              )}
            </section>
            <div className="manual-actions">
              <button
                type="button"
                className="ui-button ui-button-ghost manual-cancel"
                disabled={loading}
                onClick={() => void leave(listPath)}
              >
                Hủy
              </button>
              <button
                type="button"
                className="ui-button ui-button-secondary manual-jump"
                onClick={() =>
                  jumpTo(inPreview ? bank.current : preview.current)
                }
                disabled={loading}
              >
                {inPreview ? 'Chọn câu' : 'Xem đề'} ({count})
                {inPreview ? (
                  <ChevronUp size={16} aria-hidden="true" />
                ) : (
                  <ChevronDown size={16} aria-hidden="true" />
                )}
              </button>
              <button
                type="submit"
                className="ui-button ui-button-primary"
                disabled={loading || !count || !subjectId}
              >
                <Check size={19} aria-hidden="true" />
                {loading ? 'Đang tạo…' : 'Tạo đề'}
              </button>
            </div>
          </div>
        </form>
      )}
      {confirmation}
    </section>
  )
}
