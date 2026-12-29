import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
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
import ConfirmDialog from '../components/ConfirmDialog'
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
  const [deleteError, setDeleteError] = useState('')
  const [deletingId, setDeletingId] = useState<number | null>(null)
  const [pendingDelete, setPendingDelete] = useState<Question | null>(null)
  const [retryKey, setRetryKey] = useState(0)
  const [showForm, setShowForm] = useState(false)
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null)
  const [showImportForm, setShowImportForm] = useState(false)
  const formRef = useRef<HTMLDivElement>(null)
  const [editFormVersion, setEditFormVersion] = useState(0)

  // Form nằm ở đầu trang: mở form (hoặc đổi câu đang sửa) thì cuộn tới form
  useEffect(() => {
    if (showForm || showImportForm) {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [showForm, showImportForm, editingQuestion])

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

  function handleEdit(question: Question) {
    setShowImportForm(false)
    setEditingQuestion(question)
    setEditFormVersion((value) => value + 1)
    setShowForm(true)
  }

  function handleCreate() {
    setShowImportForm(false)
    setEditingQuestion(null)
    setShowForm(true)
  }

  function handleImport() {
    setShowForm(false)
    setEditingQuestion(null)
    setShowImportForm(true)
  }

  function handleCancelImport() {
    setShowImportForm(false)
  }

  function handleCancelForm() {
    setShowForm(false)
    setEditingQuestion(null)
  }

  function handleFormSuccess() {
    // Sửa thì đóng form và giữ nguyên bộ lọc/trang đang xem; tạo mới thì reset để thấy câu vừa tạo
    if (editingQuestion) {
      setShowForm(false)
      setEditingQuestion(null)
      toast.success('Đã cập nhật câu hỏi thành công.')
    } else {
      setPage(1)
      setSearch('')
      setTopic('')
      setDifficulty('')
      setSource('')
      setSort('-createdAt')
      toast.success('Đã thêm câu hỏi mới vào ngân hàng.')
    }

    setLoading(true)
    setRetryKey((value) => value + 1)
  }

  function handleDelete(question: Question) {
    setPendingDelete(question)
  }

  async function confirmDeleteQuestion() {
    if (!pendingDelete) return
    const target = pendingDelete

    setDeletingId(target.id)
    setDeleteError('')

    try {
      await questionsApi.remove(target.id)
      setPendingDelete(null)
      toast.info('Đã xóa câu hỏi khỏi ngân hàng.')

      setPage(1)
      setLoading(true)
      setRetryKey((value) => value + 1)
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Không thể xóa câu hỏi'
      setDeleteError(message)
      toast.error(message)
    } finally {
      setDeletingId(null)
    }
  }

  const totalPages = Math.max(1, Math.ceil(meta.total / PAGE_SIZE))

  if (!Number.isSafeInteger(subjectId) || subjectId <= 0) {
    return <p role="alert">Mã môn học không hợp lệ.</p>
  }

  return (
    <section className="subjects-page question-bank-page">
      <Link to={`/subjects/${subjectId}`}>← Quay lại chi tiết môn học</Link>

      <header className="question-bank-heading">
        <div>
          <h1>Ngân hàng câu hỏi</h1>
          <p>Quản lý câu hỏi của môn học.</p>
        </div>

        <div className="question-bank-heading-actions">
          <button
            type="button"
            className="question-create-button"
            onClick={handleCreate}
          >
            + Thêm câu hỏi
          </button>

          <button
            type="button"
            className="question-import-button"
            onClick={handleImport}
          >
            Nhập PDF / Văn bản
          </button>
        </div>
      </header>

      <div ref={formRef}>
        {showForm && (
          <QuestionForm
            key={`${editingQuestion?.id ?? 'new'}-${editFormVersion}`}
            subjectId={subjectId}
            question={editingQuestion}
            onSuccess={handleFormSuccess}
            onCancel={handleCancelForm}
          />
        )}

        {showImportForm && (
          <QuestionImportForm
            subjectId={subjectId}
            onSuccess={() => {
              setShowImportForm(false)
              setPage(1)
              setSearch('')
              setTopic('')
              setDifficulty('')
              setSource('')
              setLoading(true)
              setRetryKey((value) => value + 1)
            }}
            onCancel={handleCancelImport}
          />
        )}
      </div>

      <div className="question-bank-filters">
        <input
          type="search"
          placeholder="Tìm kiếm nội dung câu hỏi..."
          aria-label="Tìm kiếm câu hỏi"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value)
            changeFilters()
          }}
        />

        <input
          type="search"
          placeholder="Lọc theo chủ đề..."
          aria-label="Lọc theo chủ đề"
          value={topic}
          onChange={(event) => {
            setTopic(event.target.value)
            changeFilters()
          }}
        />

        <select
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

        <select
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

        <select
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
          <option value="updatedAt">Cũ cập nhật</option>
        </select>
      </div>

      {deleteError && (
        <p className="status-error" role="alert">
          {deleteError}
        </p>
      )}

      {loading ? (
        <p role="status">Đang tải ngân hàng câu hỏi...</p>
      ) : error ? (
        <div role="alert">
          <p>{error}</p>
          <button
            type="button"
            onClick={() => {
              setLoading(true)
              setRetryKey((value) => value + 1)
            }}
          >
            Thử lại
          </button>
        </div>
      ) : questions.length === 0 ? (
        <div className="subjects-empty">
          <h2>Không tìm thấy câu hỏi</h2>
          <p>
            {search || topic || difficulty || source
              ? 'Thử thay đổi từ khóa hoặc bộ lọc.'
              : 'Môn học này chưa có câu hỏi nào.'}
          </p>
        </div>
      ) : (
        <>
          <p>Tổng số câu hỏi: {meta.total}</p>

          <div className="question-bank-list">
            {questions.map((question) => (
              <QuestionCard
                key={question.id}
                question={question}
                onEdit={handleEdit}
                onDelete={handleDelete}
                deleting={deletingId === question.id}
                deleteDisabled={deletingId !== null}
              />
            ))}
          </div>

          <div className="subjects-pagination">
            <button
              type="button"
              disabled={page <= 1 || deletingId !== null}
              onClick={() => {
                setPage((value) => value - 1)
                setLoading(true)
              }}
            >
              Trang trước
            </button>

            <span>
              Trang {meta.page} / {totalPages}
            </span>

            <button
              type="button"
              disabled={page >= totalPages || deletingId !== null}
              onClick={() => {
                setPage((value) => value + 1)
                setLoading(true)
              }}
            >
              Trang sau
            </button>
          </div>
        </>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Xóa câu hỏi khỏi ngân hàng?"
        description="Câu hỏi sẽ bị gỡ khỏi tất cả các đề và lịch sử liên quan. Thao tác này không thể hoàn tác."
        confirmLabel="Xóa câu hỏi"
        cancelLabel="Giữ lại"
        tone="danger"
        loading={deletingId !== null}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void confirmDeleteQuestion()}
      >
        {pendingDelete && (
          <p className="ux-confirm-preview">{pendingDelete.content}</p>
        )}
      </ConfirmDialog>
    </section>
  )
}
