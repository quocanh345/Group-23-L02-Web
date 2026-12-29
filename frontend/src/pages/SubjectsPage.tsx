import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  BookOpen,
  CircleHelp,
  FileText,
  Link2,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react'
import { useToast } from '../context/toast-context'
import BlockStatus from '../components/BlockStatus'
import {
  LibraryDialog,
  LibraryEmpty,
  LibrarySearch,
  LibraryPagination,
  DeleteDialog,
} from '../components/Library'
import type { FormEvent } from 'react'
import { subjectsApi, type SubjectSort } from '../api/subjects'
import type { Subject, PaginationMeta } from '../api/types'
import SubjectForm from '../components/SubjectForm'
import { Link, useNavigate } from 'react-router'

function extractShareCode(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''

  const match = trimmed.match(/\/shared\/([A-Za-z0-9_-]{6,32})(?:[/?#]|$)/)
  if (match) return match[1]

  return trimmed
}

type LoadState = 'loading' | 'success' | 'error'

const PAGE_SIZE = 6

export default function SubjectsPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const [joining, setJoining] = useState(false)
  const codeInput = useRef<HTMLInputElement>(null)
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [shareInput, setShareInput] = useState('')
  const [shareInputError, setShareInputError] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null)
  const [pending, setPending] = useState<Subject | null>(null)
  const [meta, setMeta] = useState<PaginationMeta>({
    page: 1,
    pageSize: PAGE_SIZE,
    total: 0,
  })

  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<SubjectSort>('-createdAt')

  const [loadResult, setLoadResult] = useState<{
    key: string
    status: LoadState
  }>({
    key: '',
    status: 'loading',
  })
  const [error, setError] = useState('')
  const [retryKey, setRetryKey] = useState(0)
  const requestKey = JSON.stringify([page, query, sort, retryKey])
  const status: LoadState =
    loadResult.key === requestKey ? loadResult.status : 'loading'

  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search.trim())
    }, 350)

    return () => clearTimeout(timer)
  }, [search])

  // Gọi API khi tìm kiếm, sắp xếp hoặc đổi trang
  useEffect(() => {
    let active = true

    subjectsApi
      .getAll({
        page,
        pageSize: PAGE_SIZE,
        q: query,
        sort,
      })
      .then((response) => {
        if (!active) return

        // Trang đang xem không còn môn nào (vd. vừa đổi tên môn cuối của trang
        // cuối khiến nó không còn khớp ô tìm kiếm): về trang cuối còn dữ liệu
        const lastPage = Math.max(1, Math.ceil(response.meta.total / PAGE_SIZE))

        if (response.data.length === 0 && page > lastPage) {
          setPage(lastPage)
          return
        }

        setSubjects(response.data)
        setMeta(response.meta)
        setError('')
        setLoadResult({
          key: requestKey,
          status: 'success',
        })
      })
      .catch((err: unknown) => {
        if (!active) return

        setError(
          err instanceof Error
            ? err.message
            : 'Không thể tải danh sách môn học',
        )
        setLoadResult({
          key: requestKey,
          status: 'error',
        })
      })

    return () => {
      active = false
    }
  }, [page, query, sort, requestKey])

  function handleFormSuccess() {
    // Tạo mới thì về trang 1 để thấy môn vừa tạo; sửa thì giữ trang đang xem
    if (!editingSubject) {
      setPage(1)
      setSearch('')
      setQuery('')
      setSort('-createdAt')
    }
    toast.success(editingSubject ? 'Đã cập nhật môn học.' : 'Đã tạo môn học.')

    setShowForm(false)
    setEditingSubject(null)
    setRetryKey((value) => value + 1)
  }

  function handleOpenSharedSet(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const code = extractShareCode(shareInput)
    if (!/^[A-Za-z0-9_-]{6,32}$/.test(code)) {
      setShareInputError(
        'Nhập mã gồm 6–32 ký tự hoặc dán liên kết chia sẻ hợp lệ.',
      )
      codeInput.current?.focus()
      return
    }

    setShareInputError('')
    navigate(`/shared/${encodeURIComponent(code)}`)
  }

  function clearSearch() {
    setPage(1)
    setSearch('')
    setQuery('')
  }
  function openForm(subject: Subject | null) {
    setEditingSubject(subject)
    setShowForm(true)
  }
  return (
    <section className="study-page library">
      <header className="study-title">
        <div>
          <h1>Môn học của tôi</h1>
          <p>Chọn một môn để xem câu hỏi và đề kiểm tra.</p>
        </div>
        <div className="library-actions">
          <button
            type="button"
            className="ui-button ui-button-secondary"
            aria-haspopup="dialog"
            onClick={() => {
              setShareInputError('')
              setJoining(true)
            }}
          >
            <Link2 size={18} aria-hidden="true" />
            Mở đề chia sẻ
          </button>
          <button
            type="button"
            className="ui-button ui-button-primary"
            aria-haspopup="dialog"
            onClick={() => openForm(null)}
          >
            <Plus size={19} aria-hidden="true" />
            Tạo môn học
          </button>
        </div>
      </header>
      {joining && (
        <LibraryDialog title="Mở đề chia sẻ" onClose={() => setJoining(false)}>
          <form className="library-form" onSubmit={handleOpenSharedSet}>
            <div>
              <label htmlFor="share-code">Mã chia sẻ hoặc liên kết đề</label>
              <input
                ref={codeInput}
                id="share-code"
                className="ui-input"
                value={shareInput}
                autoCapitalize="none"
                spellCheck={false}
                placeholder="Dán mã hoặc liên kết tại đây"
                onChange={(e) => {
                  setShareInput(e.target.value)
                  setShareInputError('')
                }}
                aria-invalid={!!shareInputError}
                aria-describedby={
                  shareInputError ? 'share-code-error' : undefined
                }
              />
              {shareInputError && (
                <p id="share-code-error" className="field-error" role="alert">
                  {shareInputError}
                </p>
              )}
            </div>
            <p>
              Bạn có thể xem trước nội dung trước khi lưu bản sao vào môn học.
            </p>
            <div className="library-actions">
              <button
                type="button"
                className="ui-button ui-button-ghost"
                onClick={() => setJoining(false)}
              >
                Hủy
              </button>
              <button type="submit" className="ui-button ui-button-primary">
                Xem trước đề
                <ArrowRight size={17} aria-hidden="true" />
              </button>
            </div>
          </form>
        </LibraryDialog>
      )}
      {showForm && (
        <LibraryDialog
          title={editingSubject ? 'Chỉnh sửa môn học' : 'Tạo môn học mới'}
          onClose={() => setShowForm(false)}
        >
          <SubjectForm
            subject={editingSubject}
            onSuccess={handleFormSuccess}
            onCancel={() => setShowForm(false)}
          />
        </LibraryDialog>
      )}
      <div className="library-toolbar" tabIndex={-1}>
        <LibrarySearch
          label="Tìm kiếm môn học"
          value={search}
          onChange={(value) => {
            setSearch(value)
            setPage(1)
          }}
        />
        <select
          className="ui-input"
          aria-label="Sắp xếp môn học"
          value={sort}
          onChange={(e) => {
            setSort(e.target.value as SubjectSort)
            setPage(1)
          }}
        >
          <option value="-createdAt">Mới nhất</option>
          <option value="createdAt">Cũ nhất</option>
          <option value="name">Tên A – Z</option>
          <option value="-name">Tên Z – A</option>
        </select>
        <span className="library-total" role="status">
          {status === 'success' && `${meta.total} môn học`}
        </span>
      </div>
      <BlockStatus
        loading={status === 'loading'}
        error={status === 'error' ? error : null}
        onRetry={() => setRetryKey((v) => v + 1)}
      />
      {status === 'success' &&
        (subjects.length === 0 ? (
          <LibraryEmpty
            title={query ? 'Không tìm thấy môn học' : 'Chưa có môn học'}
            description={
              query
                ? 'Thử tên khác hoặc xóa từ khóa tìm kiếm.'
                : 'Chọn “Tạo môn học” để bắt đầu, hoặc mở một đề được chia sẻ.'
            }
            onClear={query ? clearSearch : undefined}
          />
        ) : (
          <>
            <div className="library-subjects">
              {subjects.map((subject) => (
                <article className="ui-card library-subject" key={subject.id}>
                  <div className="library-subject-top">
                    <span className="library-book" aria-hidden="true">
                      <BookOpen size={24} />
                    </span>
                    <button
                      type="button"
                      className="app-icon-btn"
                      title="Sửa môn học"
                      aria-label={`Sửa môn học ${subject.name}`}
                      onClick={() => openForm(subject)}
                    >
                      <Pencil size={18} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="app-icon-btn library-delete"
                      title="Xóa môn học"
                      aria-label={`Xóa môn học ${subject.name}`}
                      onClick={() => setPending(subject)}
                    >
                      <Trash2 size={18} aria-hidden="true" />
                    </button>
                  </div>
                  <h2>
                    <Link to={`/subjects/${subject.id}`}>
                      <span title={subject.name}>{subject.name}</span>
                      <ArrowRight size={19} aria-hidden="true" />
                    </Link>
                  </h2>
                  <p>{subject.description || 'Chưa có mô tả.'}</p>
                  <div className="library-subject-links">
                    <Link
                      to={`/subjects/${subject.id}/questions`}
                      aria-label={`${subject.questionCount} câu hỏi môn ${subject.name}`}
                    >
                      <CircleHelp size={17} aria-hidden="true" />
                      {subject.questionCount} câu hỏi
                    </Link>
                    <Link
                      to={`/subjects/${subject.id}/question-sets`}
                      aria-label={`${subject.questionSetCount} đề môn ${subject.name}`}
                    >
                      <FileText size={17} aria-hidden="true" />
                      {subject.questionSetCount} đề
                    </Link>
                  </div>
                </article>
              ))}
            </div>
            <LibraryPagination meta={meta} onChange={setPage} />
          </>
        ))}
      <DeleteDialog
        title="Xóa môn học?"
        description="Toàn bộ câu hỏi, đề và lịch sử làm bài của môn này sẽ bị xóa. Thao tác này không thể hoàn tác."
        preview={pending?.name}
        action="Xóa môn học"
        onCancel={() => setPending(null)}
        onRemove={() => subjectsApi.remove(pending!.id)}
        onSuccess={() => {
          setPending(null)
          setRetryKey((v) => v + 1)
          toast.info('Đã xóa môn học.')
        }}
      />
    </section>
  )
}
