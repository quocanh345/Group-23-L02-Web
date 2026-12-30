import {
  ArrowRight,
  ChevronRight,
  ListChecks,
  Link2,
  Sparkles,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react'
import {
  LibraryBack,
  LibraryDialog,
  LibraryEmpty,
  LibraryPagination,
  DeleteDialog,
  SetKind,
} from '../components/Library'
import BlockStatus from '../components/BlockStatus'
import { useToast } from '../context/toast-context'
import { useEffect, useState } from 'react'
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

  const toast = useToast()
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
  const [pending, setPending] = useState<QuestionSetSummary | null>(null)
  const [retryKey, setRetryKey] = useState(0)
  const [choosing, setChoosing] = useState(false)
  const [editingSet, setEditingSet] = useState<QuestionSet | null>(null)
  const [editingLoadingId, setEditingLoadingId] = useState<number | null>(null)
  const [editError, setEditError] = useState('')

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
    setLoading(true)
  }

  async function handleEdit(set: QuestionSetSummary) {
    if (editingLoadingId !== null) return

    setEditingLoadingId(set.id)
    setEditError('')

    try {
      const response = await questionSetsApi.getById(set.id)

      setEditingSet(response.data)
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

  if (!Number.isSafeInteger(subjectId) || subjectId <= 0)
    return <p role="alert">Mã môn học không hợp lệ.</p>
  function refresh() {
    setLoading(true)
    setRetryKey((value) => value + 1)
  }
  return (
    <section className="study-page library">
      <LibraryBack to={`/subjects/${subjectId}`}>Chi tiết môn học</LibraryBack>
      <header className="study-title">
        <div>
          <h1>Danh sách đề kiểm tra</h1>
          <p>Mở một đề để xem nội dung, luyện tập hoặc chia sẻ.</p>
        </div>
        <button
          type="button"
          className="ui-button ui-button-primary"
          aria-haspopup="dialog"
          onClick={() => setChoosing(true)}
        >
          <Plus size={18} aria-hidden="true" />
          Tạo đề
        </button>
      </header>
      {choosing && (
        <LibraryDialog
          title="Chọn cách tạo đề"
          onClose={() => setChoosing(false)}
        >
          <div className="library-methods">
            {' '}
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
          </div>
        </LibraryDialog>
      )}
      {editingSet && (
        <LibraryDialog
          wide
          title="Chỉnh sửa đề"
          onClose={() => setEditingSet(null)}
        >
          <QuestionSetForm
            subjectId={subjectId}
            question={editingSet}
            onSuccess={() => {
              setEditingSet(null)
              toast.success('Đã cập nhật đề kiểm tra.')
              refresh()
            }}
            onCancel={() => setEditingSet(null)}
          />
        </LibraryDialog>
      )}
      <div className="library-toolbar" tabIndex={-1}>
        <select
          className="ui-input"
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
        <select
          className="ui-input"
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
        <span className="library-total" role="status">
          {!loading && !error && `${meta.total} đề`}
        </span>
      </div>
      {editError && (
        <p role="alert" className="status-error">
          {editError}
        </p>
      )}
      <BlockStatus loading={loading} error={error} onRetry={refresh} />
      {!loading &&
        !error &&
        (sets.length === 0 ? (
          <LibraryEmpty
            title={type ? 'Không tìm thấy đề phù hợp' : 'Chưa có đề kiểm tra'}
            description={
              type
                ? 'Thử chọn loại đề khác.'
                : 'Chọn “Tạo đề” để dùng câu hỏi trong ngân hàng hoặc tạo đề tự động.'
            }
            onClear={
              type
                ? () => {
                    setType('')
                    changeFilters()
                  }
                : undefined
            }
          />
        ) : (
          <>
            <div className="library-sets">
              {sets.map((set) => (
                <article className="ui-card library-set" key={set.id}>
                  <SetKind type={set.type} iconOnly />
                  <div className="library-set-info">
                    <h2>
                      <Link to={`/question-sets/${set.id}`}>{set.title}</Link>
                    </h2>
                    <div className="library-meta">
                      <SetKind type={set.type} />
                      <span>{set.questionCount} câu hỏi</span>
                      <time dateTime={set.createdAt}>
                        {new Date(set.createdAt).toLocaleDateString('vi-VN')}
                      </time>
                      {set.shareCode && (
                        <span className="library-tag green">
                          <Link2 size={15} aria-hidden="true" />
                          Đang chia sẻ
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="library-actions">
                    <button
                      className="app-icon-btn"
                      type="button"
                      title="Sửa đề"
                      aria-label={`Sửa đề ${set.title}`}
                      disabled={editingLoadingId !== null}
                      onClick={() => void handleEdit(set)}
                    >
                      <Pencil size={18} aria-hidden="true" />
                    </button>
                    <button
                      className="app-icon-btn library-delete"
                      type="button"
                      title="Xóa đề"
                      aria-label={`Xóa đề ${set.title}`}
                      disabled={editingLoadingId !== null}
                      onClick={() => setPending(set)}
                    >
                      <Trash2 size={18} aria-hidden="true" />
                    </button>
                    <Link
                      className="ui-button ui-button-secondary"
                      to={`/question-sets/${set.id}`}
                      aria-label={`Xem đề ${set.title}`}
                    >
                      {editingLoadingId === set.id ? 'Đang tải…' : 'Xem đề'}
                      <ArrowRight size={17} aria-hidden="true" />
                    </Link>
                  </div>
                </article>
              ))}
            </div>
            <LibraryPagination
              meta={meta}
              onChange={(page) => {
                setPage(page)
                setLoading(true)
              }}
            />
          </>
        ))}
      <DeleteDialog
        title="Xóa đề kiểm tra?"
        description="Các lượt làm đề này cũng sẽ bị xóa. Câu hỏi trong ngân hàng vẫn được giữ lại."
        preview={pending?.title}
        action="Xóa đề"
        onCancel={() => setPending(null)}
        onRemove={() => questionSetsApi.remove(pending!.id)}
        onSuccess={() => {
          setPending(null)
          toast.info('Đã xóa đề kiểm tra.')
          refresh()
        }}
      />
    </section>
  )
}
