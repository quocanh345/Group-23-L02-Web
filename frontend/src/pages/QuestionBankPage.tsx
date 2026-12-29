import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router'
import { questionsApi, type QuestionSort } from '../api/questions'
import type {
  Difficulty,
  Question,
  QuestionSource,
  PaginationMeta,
} from '../api/types'
import QuestionCard from '../components/QuestionCard'
import QuestionForm from '../components/QuestionForm'
import QuestionImportForm from '../components/QuestionImportForm'
import {
  LibraryBack,
  LibrarySearch,
  LibraryEmpty,
  LibraryPagination,
  LibraryDialog,
  DeleteDialog,
} from '../components/Library'
import BlockStatus from '../components/BlockStatus'
import { FileUp, Plus, SlidersHorizontal } from 'lucide-react'
import { useToast } from '../context/toast-context'

const PAGE_SIZE = 10

export default function QuestionBankPage() {
  const { id } = useParams<{ id: string }>()
  const toast = useToast()
  const subjectId = Number(id)
  const [questions, setQuestions] = useState<Question[]>([])
  const [meta, setMeta] = useState<PaginationMeta>({
    page: 1,
    pageSize: PAGE_SIZE,
    total: 0,
  })

  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [topic, setTopic] = useState('')
  const [difficulty, setDifficulty] = useState<Difficulty | ''>('')
  const [source, setSource] = useState<QuestionSource | ''>('')
  const [sort, setSort] = useState<QuestionSort>('-createdAt')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [pendingDelete, setPendingDelete] = useState<Question | null>(null)
  const [retryKey, setRetryKey] = useState(0)
  const [showForm, setShowForm] = useState(false)
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null)
  const [showImportForm, setShowImportForm] = useState(false)
  const [filters, setFilters] = useState(false)
  const importButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!Number.isSafeInteger(subjectId) || subjectId <= 0) return

    let active = true

    const timer = setTimeout(
      () => {
        questionsApi
          .getAll(subjectId, {
            page,
            pageSize: PAGE_SIZE,
            q: search,
            topic,
            difficulty: difficulty || undefined,
            source: source || undefined,
            sort,
          })
          .then((response) => {
            if (!active) return

            // Trang đang xem không còn câu nào (vd. vừa sửa câu cuối của trang
            // cuối khiến nó không còn khớp bộ lọc): về trang cuối còn dữ liệu
            const lastPage = Math.max(
              1,
              Math.ceil(response.meta.total / PAGE_SIZE),
            )

            if (response.data.length === 0 && page > lastPage) {
              setPage(lastPage)
              return
            }

            setQuestions(response.data)
            setMeta(response.meta)
            setError('')
            setLoading(false)
          })
          .catch((err: unknown) => {
            if (!active) return

            setError(
              err instanceof Error
                ? err.message
                : 'Không thể tải danh sách câu hỏi',
            )
            setLoading(false)
          })
      },
      search || topic ? 350 : 0,
    )

    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [subjectId, page, search, topic, difficulty, source, sort, retryKey])

  function changeFilters() {
    setPage(1)
    setLoading(true)
  }

  function reset() {
    setSearch('')
    setTopic('')
    setDifficulty('')
    setSource('')
    changeFilters()
  }
  function refresh() {
    setLoading(true)
    setRetryKey((key) => key + 1)
  }
  function closeImport() {
    setShowImportForm(false)
    requestAnimationFrame(() => importButton.current?.focus())
  }
  function saved() {
    if (editingQuestion) {
      setShowForm(false)
      setEditingQuestion(null)
      toast.success('Đã cập nhật câu hỏi.')
    } else {
      reset()
      setSort('-createdAt')
    }
    refresh()
  }
  const filterCount = [topic, difficulty, source].filter(Boolean).length
  const filtered = filterCount > 0 || !!search
  if (!Number.isSafeInteger(subjectId) || subjectId <= 0)
    return <p role="alert">Mã môn học không hợp lệ.</p>
  return (
    <section className="study-page library">
      <LibraryBack to={`/subjects/${subjectId}`}>Chi tiết môn học</LibraryBack>
      <header className="study-title">
        <div>
          <h1>Ngân hàng câu hỏi</h1>
          <p>Quản lý câu hỏi, đáp án và lời giải của môn học.</p>
        </div>
        {!showImportForm && (
          <div className="library-actions">
            <button
              type="button"
              ref={importButton}
              className="ui-button ui-button-secondary"
              onClick={() => setShowImportForm(true)}
            >
              <FileUp size={18} aria-hidden="true" />
              Nhập PDF / văn bản
            </button>
            <button
              type="button"
              className="ui-button ui-button-primary"
              onClick={() => {
                setEditingQuestion(null)
                setShowForm(true)
              }}
              aria-haspopup="dialog"
            >
              <Plus size={18} aria-hidden="true" />
              Thêm câu hỏi
            </button>
          </div>
        )}
      </header>
      {showForm && (
        <LibraryDialog
          wide
          title={editingQuestion ? 'Chỉnh sửa câu hỏi' : 'Thêm câu hỏi mới'}
          onClose={() => setShowForm(false)}
        >
          <QuestionForm
            subjectId={subjectId}
            question={editingQuestion}
            onSuccess={saved}
            onCancel={() => setShowForm(false)}
          />
        </LibraryDialog>
      )}
      {showImportForm ? (
        <QuestionImportForm
          subjectId={subjectId}
          onCancel={closeImport}
          onSuccess={() => {
            closeImport()
            reset()
            setSort('-createdAt')
            refresh()
            toast.success('Đã nhập câu hỏi vào ngân hàng.')
          }}
        />
      ) : (
        <>
          <div className="library-toolbar" tabIndex={-1}>
            <LibrarySearch
              label="Tìm kiếm câu hỏi"
              value={search}
              onChange={(value) => {
                setSearch(value)
                changeFilters()
              }}
            />
            <button
              type="button"
              aria-expanded={filters}
              aria-controls="question-filters"
              className="ui-button ui-button-secondary"
              onClick={() => setFilters(!filters)}
            >
              <SlidersHorizontal size={17} aria-hidden="true" /> Bộ lọc
              {filterCount > 0 && ` (${filterCount})`}
            </button>
            <select
              className="ui-input"
              aria-label="Sắp xếp câu hỏi"
              value={sort}
              onChange={(event) => {
                setSort(event.target.value as QuestionSort)
                changeFilters()
              }}
            >
              <option value="-createdAt">Mới nhất</option>
              <option value="createdAt">Cũ nhất</option>
              <option value="-updatedAt">Mới cập nhật</option>
              <option value="updatedAt">Cập nhật cũ nhất</option>
            </select>

            <span role="status" className="library-total">
              {!loading && !error && `${meta.total} câu hỏi`}
            </span>
            <div
              className="library-filters"
              id="question-filters"
              hidden={!filters}
            >
              <label>
                Chủ đề
                <input
                  className="ui-input"
                  type="search"
                  placeholder="Lọc theo chủ đề..."
                  aria-label="Lọc theo chủ đề"
                  value={topic}
                  onChange={(event) => {
                    setTopic(event.target.value)
                    changeFilters()
                  }}
                />
              </label>

              <label>
                Độ khó
                <select
                  className="ui-input"
                  aria-label="Lọc theo độ khó"
                  value={difficulty}
                  onChange={(event) => {
                    setDifficulty(event.target.value as Difficulty | '')
                    changeFilters()
                  }}
                >
                  <option value="">Tất cả độ khó</option>
                  <option value="easy">Dễ</option>
                  <option value="medium">Trung bình</option>
                  <option value="hard">Khó</option>
                </select>
              </label>

              <label>
                Nguồn
                <select
                  className="ui-input"
                  aria-label="Lọc theo nguồn"
                  value={source}
                  onChange={(event) => {
                    setSource(event.target.value as QuestionSource | '')
                    changeFilters()
                  }}
                >
                  <option value="">Tất cả nguồn</option>
                  <option value="manual">Nhập thủ công</option>
                  <option value="ai">AI</option>
                </select>
              </label>
              <button
                type="button"
                disabled={!filtered}
                className="ui-button ui-button-ghost"
                onClick={reset}
              >
                Xóa bộ lọc
              </button>
            </div>
          </div>
          <BlockStatus loading={loading} error={error} onRetry={refresh} />
          {!loading &&
            !error &&
            (questions.length === 0 ? (
              <LibraryEmpty
                title={filtered ? 'Không tìm thấy câu hỏi' : 'Chưa có câu hỏi'}
                description={
                  filtered
                    ? 'Thử từ khóa hoặc bộ lọc khác.'
                    : 'Thêm từng câu hỏi hoặc nhập nhiều câu từ PDF và văn bản.'
                }
                onClear={filtered ? reset : undefined}
              />
            ) : (
              <>
                <div className="library-questions">
                  {questions.map((question, index) => (
                    <QuestionCard
                      key={question.id}
                      question={question}
                      number={(meta.page - 1) * meta.pageSize + index + 1}
                      onEdit={(item) => {
                        setEditingQuestion(item)
                        setShowForm(true)
                      }}
                      onDelete={setPendingDelete}
                    />
                  ))}
                </div>
                <LibraryPagination
                  meta={meta}
                  onChange={(value) => {
                    setPage(value)
                    setLoading(true)
                  }}
                />
              </>
            ))}
          <DeleteDialog
            title="Xóa câu hỏi khỏi ngân hàng?"
            description="Câu hỏi sẽ bị gỡ khỏi tất cả các đề và lịch sử liên quan. Thao tác này không thể hoàn tác."
            action="Xóa câu hỏi"
            preview={pendingDelete?.content}
            onCancel={() => setPendingDelete(null)}
            onRemove={() => questionsApi.remove(pendingDelete!.id)}
            onSuccess={() => {
              setPendingDelete(null)
              toast.info('Đã xóa câu hỏi khỏi ngân hàng.')
              refresh()
            }}
          />
        </>
      )}
    </section>
  )
}
