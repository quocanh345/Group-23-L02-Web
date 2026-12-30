import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import {
  ArrowRight,
  BookOpen,
  ChartNoAxesCombined,
  ChevronDown,
  ChevronUp,
  CircleCheck,
  ClipboardCheck,
  ListRestart,
  RotateCcw,
  Target,
  Trophy,
} from 'lucide-react'
import { attemptsApi } from '../api/attempts'
import { ApiError } from '../api/client'
import { loadSubjects } from '../api/options'
import { statsApi } from '../api/stats'
import type {
  Difficulty,
  StatsOverview,
  TopicStat,
  WrongQuestionStat,
} from '../api/types'
import BlockStatus from '../components/BlockStatus'
import { LibraryPagination } from '../components/Library'
import ScoreTrendChart from '../components/ScoreTrendChart'
import { useBlockData } from '../hooks/useBlockData'
import { pickOption, toPositiveInt, withChanges } from '../utils/searchParams'
import './StatsPage.css'

const PAGE_SIZE = 10

type WrongListSort = '-wrongCount' | '-wrongRate' | '-lastWrongAt'

const SORT_LABELS: Record<WrongListSort, string> = {
  '-wrongCount': 'Sai nhiều lần nhất',
  '-wrongRate': 'Tỉ lệ sai cao nhất',
  '-lastWrongAt': 'Sai gần đây nhất',
}

const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  easy: 'Dễ',
  medium: 'Trung bình',
  hard: 'Khó',
}

// Tỉ lệ từ API nằm trong khoảng 0–1, đã làm tròn 2 chữ số
function formatPercent(rate: number): string {
  return `${Math.round(rate * 100)}%`
}

function formatDateTime(value: string): string {
  return new Date(value).toLocaleString('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
  })
}

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) {
      return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
    }

    return error.message
  }

  return 'Đã xảy ra lỗi không xác định. Vui lòng thử lại.'
}

function reviewLink(subjectId?: number, topic?: string) {
  const query = new URLSearchParams({ mode: 'review' })
  if (subjectId) query.set('subjectId', String(subjectId))
  if (topic) query.set('topic', topic)
  return `/exams/ai?${query.toString()}`
}

function Summary({ data }: { data: StatsOverview }) {
  return (
    <div className="stats-cards">
      <div className="ui-card stats-card">
        <span className="study-icon">
          <ClipboardCheck size={23} aria-hidden="true" />
        </span>
        <div>
          <p>Lượt đã nộp</p>
          <strong>{data.attemptCount.toLocaleString('vi-VN')}</strong>
        </div>
      </div>
      <div className="ui-card stats-card">
        <span className="study-icon amber">
          <Trophy size={23} aria-hidden="true" />
        </span>
        <div>
          <p>Điểm trung bình</p>
          <strong>
            {data.averageScore === null ? (
              '—'
            ) : (
              <>
                {data.averageScore.toLocaleString('vi-VN', {
                  maximumFractionDigits: 2,
                })}
                <small>/10</small>
              </>
            )}
          </strong>
        </div>
      </div>
      <div className="ui-card stats-card stats-accuracy">
        <span className="study-icon green">
          <Target size={23} aria-hidden="true" />
        </span>
        <div>
          <p>Tỉ lệ đúng</p>
          <strong>
            {data.correctRate === null ? '—' : formatPercent(data.correctRate)}
          </strong>
        </div>
        {data.answeredCount > 0 && (
          <span>
            {data.correctCount}/{data.answeredCount} câu
          </span>
        )}
      </div>
    </div>
  )
}

const INITIAL_TOPICS = 3

function TopicPanel({
  topics,
  subjectId,
  onShow,
}: {
  topics: TopicStat[]
  subjectId?: number
  onShow: (value: string) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const panel = useRef<HTMLElement>(null)
  const firstExtraTopic = useRef<HTMLLIElement>(null)
  const visible = expanded ? topics : topics.slice(0, INITIAL_TOPICS)
  const ToggleIcon = expanded ? ChevronUp : ChevronDown

  useEffect(() => {
    if (expanded) firstExtraTopic.current?.focus()
  }, [expanded])

  return (
    <section
      className="ui-card stats-topics"
      ref={panel}
      aria-labelledby="topics-heading"
    >
      <h2 id="topics-heading">Theo chủ đề</h2>
      {topics.length === 0 ? (
        <p className="stats-empty">
          Chưa có câu trả lời để thống kê theo chủ đề.
        </p>
      ) : (
        <>
          <p className="stats-hint">Tỉ lệ đúng thấp nhất xếp trước</p>
          <ol id="topic-ranking">
            {visible.map(
              ({ topic, correctRate, correctCount, answeredCount }, index) => {
                const hasErrors = correctCount < answeredCount
                return (
                  <li
                    key={topic ?? ''}
                    ref={index === INITIAL_TOPICS ? firstExtraTopic : undefined}
                    tabIndex={-1}
                  >
                    <div className="stats-topic-name">
                      <strong>{topic ?? 'Chưa gắn chủ đề'}</strong>
                      <b>{formatPercent(correctRate)}</b>
                    </div>
                    <progress value={correctRate} max={1} aria-hidden="true" />
                    <div className="stats-topic-actions">
                      <span>
                        {correctCount}/{answeredCount} câu đúng
                      </span>
                      {topic && hasErrors && (
                        <>
                          <button
                            type="button"
                            className="ui-button ui-button-ghost"
                            aria-label={`Xem câu sai của chủ đề ${topic}`}
                            onClick={() => onShow(topic)}
                          >
                            Xem câu sai
                          </button>
                          <Link
                            to={reviewLink(subjectId, topic)}
                            className="ui-button ui-button-ghost"
                            aria-label={`Ôn ngay chủ đề ${topic}`}
                          >
                            <RotateCcw size={15} aria-hidden="true" />
                            Ôn ngay
                          </Link>
                        </>
                      )}
                    </div>
                  </li>
                )
              },
            )}
          </ol>
          {topics.length > INITIAL_TOPICS && (
            <button
              className="ui-button ui-button-ghost stats-more"
              type="button"
              aria-expanded={expanded}
              aria-controls="topic-ranking"
              onClick={() => {
                if (expanded) panel.current?.scrollIntoView({ block: 'start' })
                setExpanded(!expanded)
              }}
            >
              {expanded ? 'Thu gọn' : `Xem cả ${topics.length} chủ đề`}
              <ToggleIcon size={17} aria-hidden="true" />
            </button>
          )}
        </>
      )}
    </section>
  )
}

function WrongQuestions({
  items,
  first,
}: {
  items: WrongQuestionStat[]
  first: number
}) {
  return (
    <ol className="stats-errors" start={first}>
      {items.map(
        (
          { question, wrongCount, answeredCount, wrongRate, lastWrongAt },
          i,
        ) => (
          <li key={question.id}>
            <span aria-hidden="true" className="stats-number">
              {first + i}
            </span>
            <div className="stats-question">
              <strong>{question.content}</strong>
              <p>
                <span className={`stats-difficulty ${question.difficulty}`}>
                  {DIFFICULTY_LABELS[question.difficulty]}
                </span>
                {question.topic ?? 'Chưa gắn chủ đề'}
              </p>
            </div>
            <div className="stats-frequency">
              <b>
                Sai {wrongCount}/{answeredCount} lượt
              </b>
              <span>{formatPercent(wrongRate)}</span>
            </div>
            <div className="stats-last">
              <p>Sai gần nhất</p>
              <time dateTime={lastWrongAt}>{formatDateTime(lastWrongAt)}</time>
            </div>
          </li>
        ),
      )}
    </ol>
  )
}

export default function StatsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const subjectId = toPositiveInt(searchParams.get('subjectId'))
  const subjects = useBlockData(loadSubjects)
  function changeSubject(value: string) {
    setSearchParams(
      (current) =>
        withChanges(current, {
          subjectId: value || undefined,
          topic: undefined,
          page: undefined,
        }),
      { replace: true },
    )
  }
  return (
    <section className="study-page library stats-page">
      <header className="study-title">
        <div>
          <h1>Thống kê</h1>
          <p>Kết quả các lượt ôn tập và thi thử đã nộp.</p>
        </div>
        <div className="stats-subject">
          <BookOpen size={18} aria-hidden="true" />
          <select
            aria-label="Lọc theo môn"
            name="subjectId"
            className="ui-input"
            value={subjectId ?? ''}
            disabled={!subjects.data?.length && !subjectId}
            onChange={(event) => changeSubject(event.target.value)}
          >
            <option value="">
              {subjects.loading ? 'Đang tải môn…' : 'Tất cả môn'}
            </option>
            {subjectId &&
              !subjects.data?.some((item) => item.id === subjectId) && (
                <option value={subjectId}>
                  {subjects.data ? 'Môn không khả dụng' : 'Môn đã chọn'}
                </option>
              )}
            {subjects.data?.map((subject) => (
              <option key={subject.id} value={subject.id}>
                {subject.name}
              </option>
            ))}
          </select>
        </div>
      </header>
      {subjects.error && (
        <BlockStatus
          loading={false}
          error="Không tải được bộ lọc môn học."
          onRetry={subjects.reload}
        />
      )}
      <SubjectStats
        key={subjectId ?? 'all'}
        subjectId={subjectId}
        onReset={() => changeSubject('')}
      />
    </section>
  )
}

function SubjectStats({
  subjectId,
  onReset,
}: {
  subjectId?: number
  onReset: () => void
}) {
  const [searchParams, setSearchParams] = useSearchParams()
  const topicParam = searchParams.get('topic')
  const topic = topicParam && topicParam.length <= 100 ? topicParam : undefined
  const sort =
    pickOption(searchParams.get('sort'), SORT_LABELS) ?? '-wrongCount'
  const page = toPositiveInt(searchParams.get('page')) ?? 1
  const wrongSection = useRef<HTMLElement>(null)

  const overview = useBlockData(
    useCallback(async () => {
      try {
        return (await statsApi.getOverview({ subjectId })).data
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) return null
        throw err
      }
    }, [subjectId]),
  )
  const recent = useBlockData(
    useCallback(async () => {
      const response = await attemptsApi.list({
        status: 'submitted',
        subjectId,
        page: 1,
        pageSize: 10,
        sort: '-startedAt',
      })
      return response.data
    }, [subjectId]),
  )

  const [questions, setQuestions] = useState<WrongQuestionStat[]>([])
  const [total, setTotal] = useState(0)
  const [listLoading, setListLoading] = useState(true)
  const [listError, setListError] = useState('')

  const [reloadKey, setReloadKey] = useState(0)

  // Danh sách câu hay sai
  useEffect(() => {
    let active = true

    async function loadWrongQuestions() {
      setListLoading(true)
      setListError('')

      try {
        const response = await statsApi.getWrongQuestions({
          page,
          pageSize: PAGE_SIZE,
          subjectId,
          topic,
          sort,
        })

        if (!active) return

        const lastPage = Math.max(1, Math.ceil(response.meta.total / PAGE_SIZE))

        if (page > lastPage) {
          setSearchParams(
            (current) =>
              withChanges(current, {
                page: lastPage > 1 ? String(lastPage) : undefined,
              }),
            { replace: true },
          )
          return
        }

        setQuestions(response.data)
        setTotal(response.meta.total)
        setListLoading(false)
      } catch (err) {
        if (!active) return

        setQuestions([])
        setTotal(0)
        setListError(getErrorMessage(err))
        setListLoading(false)
      }
    }

    void loadWrongQuestions()

    return () => {
      active = false
    }
  }, [subjectId, topic, sort, page, reloadKey, setSearchParams])

  function updateParams(changes: Record<string, string | undefined>) {
    setSearchParams((current) => withChanges(current, changes), {
      replace: true,
    })
  }

  function changeTopic(value: string) {
    updateParams({ topic: value || undefined, page: undefined })
  }

  function changeSort(value: string) {
    updateParams({ sort: value, page: undefined })
  }

  function goToPage(nextPage: number) {
    updateParams({ page: nextPage > 1 ? String(nextPage) : undefined })
  }

  function showTopic(value: string) {
    changeTopic(value)
    wrongSection.current?.focus({ preventScroll: true })
    wrongSection.current?.scrollIntoView({ block: 'start' })
  }

  const data = overview.data
  const topicOptions = (data?.byTopic ?? [])
    .flatMap((item) => (item.topic ? [item.topic] : []))
    .sort((a, b) => a.localeCompare(b, 'vi'))
  if (topic && !topicOptions.includes(topic)) topicOptions.unshift(topic)

  if (overview.loading || overview.error)
    return (
      <div className="ui-card">
        <BlockStatus
          loading={overview.loading}
          error={overview.error && 'Không tải được thống kê.'}
          onRetry={overview.reload}
        />
      </div>
    )
  if (!data)
    return (
      <div className="ui-card library-empty" role="status">
        <h2>Không tìm thấy môn này</h2>
        <p>Môn học đã bị xóa hoặc bạn không có quyền xem.</p>
        <button
          type="button"
          className="ui-button ui-button-secondary"
          onClick={onReset}
        >
          Xem tất cả môn
        </button>
      </div>
    )
  if (!data.attemptCount)
    return (
      <div className="ui-card library-empty" role="status">
        <span className="study-icon">
          <ChartNoAxesCombined aria-hidden="true" />
        </span>
        <h2>
          {subjectId ? 'Môn này chưa có bài đã nộp' : 'Bạn chưa nộp bài nào'}
        </h2>
        <p>
          Hãy hoàn thành một lượt ôn tập hoặc thi thử để xem kết quả tại đây.
        </p>
        <Link
          className="ui-button ui-button-primary"
          to={
            subjectId ? `/exams/start?subjectId=${subjectId}` : '/exams/start'
          }
        >
          Bắt đầu làm bài <ArrowRight size={17} aria-hidden="true" />
        </Link>
      </div>
    )

  return (
    <>
      <Summary data={data} />
      <div className="stats-insights">
        <section className="ui-card stats-trend" aria-label="Xu hướng điểm">
          {recent.data ? (
            <ScoreTrendChart attempts={recent.data} />
          ) : (
            <>
              <h2>Xu hướng điểm</h2>
              <BlockStatus
                loading={recent.loading}
                error={recent.error && 'Không tải được điểm gần đây.'}
                onRetry={recent.reload}
              />
            </>
          )}
        </section>
        <TopicPanel
          topics={data.byTopic}
          subjectId={subjectId}
          onShow={showTopic}
        />
      </div>
      <section
        className="ui-card stats-wrong"
        id="wrong-questions"
        ref={wrongSection}
        tabIndex={-1}
        aria-labelledby="wrong-heading"
        aria-busy={listLoading}
      >
        <div className="study-card-heading">
          <h2 id="wrong-heading">
            <ListRestart size={21} aria-hidden="true" />
            Câu hay sai
            {!listLoading && !listError && (
              <span className="stats-count" role="status">
                {total} câu
              </span>
            )}
          </h2>
          {(listLoading || total > 0) && (
            <Link
              to={reviewLink(subjectId, topic)}
              className="ui-button ui-button-primary stats-review-button"
            >
              <RotateCcw size={17} aria-hidden="true" />
              {topic ? 'Ôn chủ đề này' : 'Ôn tập câu sai'}
            </Link>
          )}
        </div>
        <div
          className="library-toolbar stats-filters"
          tabIndex={-1}
          role="group"
          aria-label="Lọc và sắp xếp câu hay sai"
        >
          <select
            name="topic"
            aria-label="Lọc câu hay sai theo chủ đề"
            className="ui-input"
            value={topic ?? ''}
            onChange={(event) => changeTopic(event.target.value)}
          >
            <option value="">Tất cả chủ đề</option>
            {topicOptions.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
          <select
            name="sort"
            aria-label="Sắp xếp câu hay sai"
            className="ui-input"
            value={sort}
            onChange={(event) => changeSort(event.target.value)}
          >
            {Object.entries(SORT_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <p>Câu bỏ trống cũng tính là sai.</p>
        </div>
        <BlockStatus
          loading={listLoading}
          error={listError || null}
          onRetry={() => setReloadKey((current) => current + 1)}
        />
        {!listLoading &&
          !listError &&
          (questions.length === 0 ? (
            <div className="stats-empty" role="status">
              <CircleCheck size={24} aria-hidden="true" />
              <p>
                {topic
                  ? 'Không có câu sai nào thuộc chủ đề này.'
                  : 'Bạn chưa làm sai câu nào.'}
              </p>
              {topic && (
                <button
                  className="ui-button ui-button-secondary"
                  type="button"
                  onClick={() => changeTopic('')}
                >
                  Xem tất cả chủ đề
                </button>
              )}
            </div>
          ) : (
            <>
              <WrongQuestions
                items={questions}
                first={(page - 1) * PAGE_SIZE + 1}
              />
              <LibraryPagination
                meta={{ page, pageSize: PAGE_SIZE, total }}
                onChange={goToPage}
              />
            </>
          ))}
      </section>
    </>
  )
}
