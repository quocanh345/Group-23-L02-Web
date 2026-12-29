import { useEffect, useRef, useState } from 'react'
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
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [shareInput, setShareInput] = useState('')
  const [shareInputError, setShareInputError] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null)
  const formRef = useRef<HTMLDivElement>(null)
  const [deletingId, setDeletingId] = useState<number | null>(null)
  const [deleteError, setDeleteError] = useState('')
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

  // Form nằm ở đầu trang: mở form (hoặc đổi môn đang sửa) thì cuộn tới form
  useEffect(() => {
    if (showForm) {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [showForm, editingSubject])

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

  const totalPages = Math.max(1, Math.ceil(meta.total / meta.pageSize))

  function handleSearch(value: string) {
    setSearch(value)
    setPage(1)
  }

  function handleSort(value: SubjectSort) {
    setSort(value)
    setPage(1)
  }

  function changePage(nextPage: number) {
    setPage(nextPage)
  }

  function retry() {
    setRetryKey((value) => value + 1)
  }

  function openCreateForm() {
    setEditingSubject(null)
    setShowForm(true)
  }

  function openEditForm(subject: Subject) {
    setEditingSubject(subject)
    setShowForm(true)
  }

  async function handleDelete(subject: Subject) {
    const confirmed = window.confirm(
      `Bạn có chắc muốn xóa môn "${subject.name}"?\n\n` +
        'Toàn bộ câu hỏi, đề thi và lịch sử làm bài liên quan cũng sẽ bị xóa. ' +
        'Thao tác này không thể hoàn tác.',
    )

    if (!confirmed) return

    setDeletingId(subject.id)
    setDeleteError('')

    try {
      await subjectsApi.remove(subject.id)

      setPage(1)
      setRetryKey((value) => value + 1)
    } catch (error) {
      setDeleteError(
        error instanceof Error
          ? error.message
          : 'Không thể xóa môn học. Vui lòng thử lại.',
      )
    } finally {
      setDeletingId(null)
    }
  }

  function handleFormSuccess() {
    // Tạo mới thì về trang 1 để thấy môn vừa tạo; sửa thì giữ trang đang xem
    if (!editingSubject) setPage(1)

    setShowForm(false)
    setEditingSubject(null)
    setRetryKey((value) => value + 1)
  }

  function handleOpenSharedSet(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const code = extractShareCode(shareInput)
    if (!/^[A-Za-z0-9_-]{6,32}$/.test(code)) {
      setShareInputError('Vui lòng nhập mã chia sẻ hoặc link đề hợp lệ.')
      return
    }

    setShareInputError('')
    navigate(`/shared/${encodeURIComponent(code)}`)
  }

  return (
    <section className="subjects-page">
      <header className="subjects-heading">
        <div>
          <h1>Danh sách môn học</h1>
          <p>Quản lý các môn học của bạn trên EduQuiz.</p>
        </div>

        <button type="button" onClick={openCreateForm}>
          + Tạo môn học
        </button>
      </header>

      <form className="shared-code-join-bar" onSubmit={handleOpenSharedSet}>
        <div className="shared-code-join-row">
          <input
            type="text"
            value={shareInput}
            onChange={(event) => {
              setShareInput(event.target.value)
              if (shareInputError) setShareInputError('')
            }}
            placeholder="Nhập mã chia sẻ hoặc dán link đề được bạn bè gửi..."
            aria-label="Mã chia sẻ hoặc liên kết đề"
          />
          <button type="submit">Mở đề chia sẻ</button>
        </div>
        {shareInputError && (
          <p className="status-error" role="alert">
            {shareInputError}
          </p>
        )}
      </form>

      {deleteError && (
        <p className="status-error" role="alert">
          {deleteError}
        </p>
      )}

      <div ref={formRef}>
        {showForm && (
          <SubjectForm
            key={editingSubject?.id ?? 'new'}
            subject={editingSubject}
            onSuccess={handleFormSuccess}
            onCancel={() => setShowForm(false)}
          />
        )}
      </div>

      <div className="subjects-toolbar">
        <input
          type="search"
          placeholder="Tìm kiếm môn học..."
          aria-label="Tìm kiếm môn học"
          value={search}
          onChange={(event) => handleSearch(event.target.value)}
        />

        <select
          aria-label="Sắp xếp môn học"
          value={sort}
          onChange={(event) => handleSort(event.target.value as SubjectSort)}
        >
          <option value="-createdAt">Mới nhất</option>
          <option value="createdAt">Cũ nhất</option>
          <option value="name">Tên A → Z</option>
          <option value="-name">Tên Z → A</option>
        </select>
      </div>

      {status === 'loading' && (
        <p role="status">Đang tải danh sách môn học...</p>
      )}

      {status === 'error' && (
        <div role="alert">
          <p>
            Không thể tải danh sách môn học:{' '}
            {loadResult.key === requestKey ? error : ''}
          </p>
          <button type="button" onClick={retry}>
            Thử lại
          </button>
        </div>
      )}

      {status === 'success' && (
        <>
          {subjects.length === 0 ? (
            <div className="subjects-empty">
              <h2>Không tìm thấy môn học</h2>
              <p>
                {query
                  ? 'Hãy thử một từ khóa khác.'
                  : 'Bạn chưa tạo môn học nào.'}
              </p>
            </div>
          ) : (
            <>
              <p>Tổng số môn học: {meta.total}</p>

              <div className="subjects-grid">
                {subjects.map((subject) => (
                  <article key={subject.id} className="subject-card">
                    <h2>
                      <Link to={`/subjects/${subject.id}`}>{subject.name}</Link>
                    </h2>

                    <p>
                      {subject.description || 'Chưa có mô tả cho môn học này.'}
                    </p>

                    <p>Số câu hỏi: {subject.questionCount}</p>

                    <p>Số đề thi: {subject.questionSetCount}</p>

                    <div className="subject-card-actions">
                      <button
                        type="button"
                        onClick={() => openEditForm(subject)}
                      >
                        Sửa môn học
                      </button>

                      <button
                        type="button"
                        className="subject-delete-button"
                        onClick={() => void handleDelete(subject)}
                        disabled={deletingId !== null}
                      >
                        {deletingId === subject.id
                          ? 'Đang xóa...'
                          : 'Xóa môn học'}
                      </button>
                    </div>
                  </article>
                ))}
              </div>

              <div className="subjects-pagination">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => changePage(page - 1)}
                >
                  Trang trước
                </button>

                <span>
                  Trang {page} / {totalPages}
                </span>

                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => changePage(page + 1)}
                >
                  Trang sau
                </button>
              </div>
            </>
          )}
        </>
      )}
    </section>
  )
}
