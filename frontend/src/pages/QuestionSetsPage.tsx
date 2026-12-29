import { ChevronRight, ListChecks, Sparkles, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { questionSetsApi, type QuestionSetSort } from '../api/questionSets'
import QuestionSetForm from '../components/QuestionSetForm'
import type {
  PaginationMeta,
  QuestionSetSummary,
  QuestionSet,
  QuestionSetType,
} from '../api/types'

const PAGE_SIZE = 10

export default function QuestionSetsPage() {
  const { id } = useParams<{ id: string }>()
  const subjectId = Number(id)

  const [sets, setSets] = useState<QuestionSetSummary[]>([])

  const [meta, setMeta] = useState<PaginationMeta>({
    page: 1,
    pageSize: PAGE_SIZE,
    total: 0,
  })

  const [page, setPage] = useState(1)
  const [type, setType] = useState<QuestionSetType | ''>('')
  const [sort, setSort] = useState<QuestionSetSort>('-createdAt')

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [deleteError, setDeleteError] = useState('')
  const [deletingId, setDeletingId] = useState<number | null>(null)
  const [retryKey, setRetryKey] = useState(0)
  const [showForm, setShowForm] = useState(false)
  const [editingSet, setEditingSet] = useState<QuestionSet | null>(null)
  const [editingLoadingId, setEditingLoadingId] = useState<number | null>(null)
  const [editError, setEditError] = useState('')
  const createDialog = useRef<HTMLDialogElement>(null)
  const formRef = useRef<HTMLDivElement>(null)

  // Form nằm ở đầu trang: mở form (hoặc đổi đề đang sửa) thì cuộn tới form
  useEffect(() => {
    if (showForm) {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [showForm, editingSet])

  useEffect(() => {
    if (!Number.isSafeInteger(subjectId) || subjectId <= 0) return

    let active = true

    questionSetsApi
      .getAll(subjectId, {
        page,
        pageSize: PAGE_SIZE,
        type: type || undefined,
        sort,
      })
      .then((response) => {
        if (!active) return

        // Trang đang xem không còn đề nào (vd. vừa sửa đề cuối của trang
        // cuối khiến nó không còn khớp bộ lọc): về trang cuối còn dữ liệu
        const lastPage = Math.max(1, Math.ceil(response.meta.total / PAGE_SIZE))

        if (response.data.length === 0 && page > lastPage) {
          setPage(lastPage)
          return
        }

        setSets(response.data)
        setMeta(response.meta)
        setError('')
        setLoading(false)
      })
      .catch((err: unknown) => {
        if (!active) return

        setError(
          err instanceof Error
            ? err.message
            : 'Không thể tải danh sách đề kiểm tra.',
        )
        setLoading(false)
      })

    return () => {
      active = false
    }
  }, [subjectId, page, type, sort, retryKey])

  function changeFilters() {
    setPage(1)
  }

  async function handleEdit(set: QuestionSetSummary) {
    if (editingLoadingId !== null) return

    setEditingLoadingId(set.id)
    setEditError('')

    try {
      const response = await questionSetsApi.getById(set.id)

      setEditingSet(response.data)
      setShowForm(true)
    } catch (err) {
      setEditError(
        err instanceof Error
          ? err.message
          : 'Không thể tải thông tin đề kiểm tra.',
      )
    } finally {
      setEditingLoadingId(null)
    }
  }

  function handleCancelForm() {
    setShowForm(false)
    setEditingSet(null)
  }

  function handleFormSuccess() {
    // Tạo mới thì về trang 1 để thấy đề vừa tạo; sửa thì giữ trang đang xem
    if (!editingSet) setPage(1)

    setShowForm(false)
    setEditingSet(null)

    setLoading(true)
    setRetryKey((value) => value + 1)
  }

  async function handleDelete(set: QuestionSetSummary) {
    const confirmed = window.confirm(
      `Bạn có chắc muốn xóa đề "${set.title}"?\n\n` +
        'Các lượt làm đề này cũng sẽ bị xóa. ' +
        'Câu hỏi trong ngân hàng vẫn được giữ lại.',
    )

    if (!confirmed) return

    setDeletingId(set.id)
    setDeleteError('')

    try {
      await questionSetsApi.remove(set.id)
      setPage(1)
      setLoading(true)
      setRetryKey((value) => value + 1)
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : 'Không thể xóa đề kiểm tra.',
      )
    } finally {
      setDeletingId(null)
    }
  }

  const totalPages = Math.max(1, Math.ceil(meta.total / PAGE_SIZE))

  if (!Number.isSafeInteger(subjectId) || subjectId <= 0) {
    return <p role="alert">Mã môn học không hợp lệ.</p>
  }

  return (
    <section className="subjects-page question-sets-page">
      <Link className="subject-back-link" to={`/subjects/${subjectId}`}>
        ← Quay lại chi tiết môn học
      </Link>

      <header className="question-sets-heading">
        <div>
          <h1>Danh sách đề kiểm tra</h1>
          <p>Quản lý các đề kiểm tra của môn học.</p>
        </div>

        <button
          type="button"
          className="question-set-create-button"
          aria-haspopup="dialog"
          onClick={() => createDialog.current?.showModal()}
        >
          + Tạo đề
        </button>
      </header>

      <dialog
        ref={createDialog}
        className="exam-choice"
        aria-labelledby="exam-choice-title"
      >
        <header>
          <h2 id="exam-choice-title">Chọn cách tạo đề</h2>
          <button
            type="button"
            aria-label="Đóng"
            onClick={() => createDialog.current?.close()}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </header>
        <Link to={`/exams/manual?subjectId=${subjectId}`}>
          <ListChecks aria-hidden="true" />
          <span>
            <strong>Tạo đề thủ công</strong>
            <small>Tự chọn câu hỏi từ ngân hàng của môn học.</small>
          </span>
          <ChevronRight size={18} aria-hidden="true" />
        </Link>
        <Link to={`/exams/ai?mode=document&subjectId=${subjectId}`}>
          <Sparkles aria-hidden="true" />
          <span>
            <strong>Tạo đề tự động</strong>
            <small>Tạo câu hỏi từ tài liệu hoặc ôn lại các câu sai.</small>
          </span>
          <ChevronRight size={18} aria-hidden="true" />
        </Link>
      </dialog>

      {editError && (
        <p className="status-error" role="alert">
          {editError}
        </p>
      )}

      <div ref={formRef}>
        {showForm && (
          <QuestionSetForm
            key={editingSet?.id ?? 'new'}
            subjectId={subjectId}
            question={editingSet}
            onSuccess={handleFormSuccess}
            onCancel={handleCancelForm}
          />
        )}
      </div>

      <div className="question-sets-filters">
        <div className="question-sets-filter-field">
          <label htmlFor="question-set-type">Loại đề</label>
          <select
            id="question-set-type"
            aria-label="Lọc theo loại đề"
            value={type}
            onChange={(event) => {
              setType(event.target.value as QuestionSetType | '')
              changeFilters()
            }}
          >
            <option value="">Tất cả loại đề</option>
            <option value="manual">Thủ công</option>
            <option value="ai">AI</option>
            <option value="review">Ôn tập</option>
          </select>
        </div>

        <div className="question-sets-filter-field">
          <label htmlFor="question-set-sort">Sắp xếp</label>
          <select
            id="question-set-sort"
            aria-label="Sắp xếp đề"
            value={sort}
            onChange={(event) => {
              setSort(event.target.value as QuestionSetSort)
              changeFilters()
            }}
          >
            <option value="-createdAt">Mới nhất</option>
            <option value="createdAt">Cũ nhất</option>
            <option value="title">Tên A–Z</option>
            <option value="-title">Tên Z–A</option>
          </select>
        </div>
      </div>

      {deleteError && (
        <p className="status-error" role="alert">
          {deleteError}
        </p>
      )}

      {loading ? (
        <p role="status">Đang tải danh sách đề...</p>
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
      ) : sets.length === 0 ? (
        <div className="subjects-empty question-sets-empty">
          <span className="question-sets-empty-icon" aria-hidden="true">
            📋
          </span>

          <h2>Chưa có đề kiểm tra</h2>

          <p>
            {type
              ? 'Chưa có đề thuộc loại đã chọn.'
              : 'Môn học này chưa có đề kiểm tra nào.'}
          </p>
        </div>
      ) : (
        <>
          <p>Tổng số đề: {meta.total}</p>

          <div className="question-sets-list">
            {sets.map((set) => (
              <article className="question-set-card" key={set.id}>
                <div>
                  <div className="question-set-card-title-row">
                    <h2>{set.title}</h2>
                    {set.shareCode && (
                      <span className="question-set-shared-badge">
                        Đang chia sẻ
                      </span>
                    )}
                  </div>
                  <p>
                    Loại đề:{' '}
                    {set.type === 'manual'
                      ? 'Thủ công'
                      : set.type === 'ai'
                        ? 'AI'
                        : 'Ôn tập'}
                  </p>
                  <p>Số câu hỏi: {set.questionCount}</p>
                </div>

                <div className="question-set-actions">
                  <Link
                    className="question-set-detail-link"
                    to={`/question-sets/${set.id}`}
                  >
                    Xem chi tiết
                  </Link>

                  <button
                    className="question-set-edit-button"
                    type="button"
                    disabled={editingLoadingId !== null || deletingId !== null}
                    onClick={() => void handleEdit(set)}
                  >
                    {editingLoadingId === set.id ? 'Đang tải...' : 'Sửa'}
                  </button>

                  <button
                    className="question-set-delete-button"
                    type="button"
                    disabled={deletingId !== null}
                    onClick={() => void handleDelete(set)}
                  >
                    {deletingId === set.id ? 'Đang xóa...' : 'Xóa'}
                  </button>
                </div>
              </article>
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
    </section>
  )
}
