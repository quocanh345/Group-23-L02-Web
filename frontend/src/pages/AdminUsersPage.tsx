import { useEffect, useState } from 'react'
import { adminApi } from '../api/admin'
import { ApiError } from '../api/client'
import type { Role, User } from '../api/types'
import { useAuth } from '../context/auth-context'

const PAGE_SIZE = 10

type RoleFilter = Role | ''

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) {
      return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
    }

    if (error.status === 403) {
      return 'Bạn không có quyền quản trị người dùng.'
    }

    return error.message
  }

  return 'Đã xảy ra lỗi không xác định. Vui lòng thử lại.'
}

export default function AdminUsersPage() {
  const { user: currentUser } = useAuth()

  const [users, setUsers] = useState<User[]>([])
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('')
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)

  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState('')
  const [roleError, setRoleError] = useState('')
  const [message, setMessage] = useState('')
  const [savingUserId, setSavingUserId] = useState<number | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)

  // Tránh gọi API liên tục khi người dùng đang gõ
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim())
    }, 350)

    return () => window.clearTimeout(timer)
  }, [search])

  // Tải danh sách trực tiếp từ backend
  useEffect(() => {
    let cancelled = false

    async function loadUsers() {
      setLoading(true)
      setListError('')

      try {
        const response = await adminApi.listUsers({
          q: debouncedSearch,
          role: roleFilter || undefined,
          page,
          pageSize: PAGE_SIZE,
          sort: '-createdAt',
        })

        if (cancelled) return

        const lastPage = Math.max(1, Math.ceil(response.meta.total / PAGE_SIZE))

        if (page > lastPage) {
          setPage(lastPage)
          return
        }

        setUsers(response.data)
        setTotal(response.meta.total)
      } catch (err) {
        if (cancelled) return

        setUsers([])
        setTotal(0)
        setListError(getErrorMessage(err))
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    void loadUsers()

    return () => {
      cancelled = true
    }
  }, [debouncedSearch, roleFilter, page, refreshKey])

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  function reloadUsers() {
    setRefreshKey((current) => current + 1)
  }

  async function handleChangeRole(target: User) {
    setMessage('')
    setRoleError('')

    if (savingUserId !== null) return

    if (target.id === currentUser?.id) {
      setRoleError('Bạn không thể thay đổi vai trò của chính mình.')
      return
    }

    const nextRole: Role = target.role === 'admin' ? 'learner' : 'admin'

    const confirmed = window.confirm(
      `Bạn có chắc muốn đổi vai trò của ${target.fullName} ` +
        `từ ${target.role} sang ${nextRole} không?`,
    )

    if (!confirmed) return

    setSavingUserId(target.id)

    try {
      await adminApi.updateUserRole(target.id, {
        role: nextRole,
      })

      setMessage(`Đã đổi vai trò của ${target.fullName} thành ${nextRole}.`)

      // Tải lại danh sách từ backend
      reloadUsers()
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 409 && err.code === 'CANNOT_CHANGE_OWN_ROLE') {
          setRoleError('Bạn không thể thay đổi vai trò của chính mình.')
        } else if (err.status === 404) {
          setRoleError('Không tìm thấy người dùng cần cập nhật.')
          reloadUsers()
        } else {
          setRoleError(getErrorMessage(err))
        }
      } else {
        setRoleError(getErrorMessage(err))
      }
    } finally {
      setSavingUserId(null)
    }
  }

  return (
    <section className="subjects-page admin-users-page">
      <header className="admin-users-heading">
        <div>
          <h1>Quản lý người dùng</h1>
          <p>Quản lý tài khoản và phân quyền trong EduQuiz.</p>
        </div>
      </header>

      <div className="admin-users-panel">
        <div className="admin-users-filters">
          <input
            type="search"
            aria-label="Tìm kiếm người dùng"
            placeholder="Tìm theo họ tên hoặc email..."
            value={search}
            onChange={(event) => {
              setSearch(event.target.value)
              setPage(1)
              setMessage('')
            }}
          />

          <select
            aria-label="Lọc theo vai trò"
            value={roleFilter}
            onChange={(event) => {
              setRoleFilter(event.target.value as RoleFilter)
              setPage(1)
              setMessage('')
            }}
          >
            <option value="">Tất cả vai trò</option>
            <option value="learner">Learner</option>
            <option value="admin">Admin</option>
          </select>
        </div>

        {message && <p role="status">{message}</p>}

        {listError && (
          <div role="alert" className="status-error">
            <p>{listError}</p>
            <button type="button" onClick={reloadUsers}>
              Thử lại
            </button>
          </div>
        )}

        {roleError && (
          <p role="alert" className="status-error">
            {roleError}
          </p>
        )}

        {loading ? (
          <p role="status">Đang tải danh sách người dùng...</p>
        ) : !listError ? (
          <>
            <p>Tổng số người dùng: {total}</p>

            {users.length === 0 ? (
              <div className="subjects-empty">
                <h2>Không tìm thấy người dùng</h2>
                <p>Hãy thử thay đổi từ khóa hoặc bộ lọc.</p>
              </div>
            ) : (
              <div className="admin-users-table-wrapper">
                <table className="admin-users-table">
                  <thead>
                    <tr>
                      <th>Người dùng</th>
                      <th>Vai trò</th>
                      <th>Ngày tạo</th>
                      <th>Thao tác</th>
                    </tr>
                  </thead>

                  <tbody>
                    {users.map((user) => (
                      <tr key={user.id}>
                        <td>
                          <strong>{user.fullName}</strong>
                          <span className="admin-user-email">{user.email}</span>
                        </td>

                        <td>
                          <span
                            className={
                              user.role === 'admin'
                                ? 'admin-role-badge admin-role'
                                : 'admin-role-badge learner-role'
                            }
                          >
                            {user.role === 'admin' ? 'Admin' : 'Learner'}
                          </span>
                        </td>

                        <td>
                          {new Date(user.createdAt).toLocaleDateString('vi-VN')}
                        </td>

                        <td>
                          <button
                            type="button"
                            className="admin-change-role-button"
                            disabled={
                              user.id === currentUser?.id ||
                              savingUserId !== null
                            }
                            onClick={() => void handleChangeRole(user)}
                          >
                            {user.id === currentUser?.id
                              ? 'Tài khoản của bạn'
                              : savingUserId === user.id
                                ? 'Đang lưu...'
                                : 'Đổi vai trò'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="subjects-pagination">
              <button
                type="button"
                disabled={page <= 1 || savingUserId !== null}
                onClick={() => setPage((current) => current - 1)}
              >
                Trang trước
              </button>

              <span>
                Trang {page} / {totalPages}
              </span>

              <button
                type="button"
                disabled={page >= totalPages || savingUserId !== null}
                onClick={() => setPage((current) => current + 1)}
              >
                Trang sau
              </button>
            </div>
          </>
        ) : null}
      </div>
    </section>
  )
}
