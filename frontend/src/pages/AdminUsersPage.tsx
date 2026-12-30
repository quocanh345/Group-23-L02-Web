import { useEffect, useRef, useState } from 'react'
import { adminApi } from '../api/admin'
import { ApiError } from '../api/client'
import type { Role, User, UserStatus } from '../api/types'
import ConfirmDialog from '../components/ConfirmDialog'
import UserStatusDialog from '../components/admin/UserStatusDialog'
import { useAuth } from '../context/auth-context'

const PAGE_SIZE = 10

type RoleFilter = Role | ''
type StatusFilter = UserStatus | ''
type RoleChangeTarget = {
  user: User
  nextRole: Role
}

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

function getStatusErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'CANNOT_CHANGE_OWN_STATUS') {
      return 'Bạn không thể khóa hoặc mở khóa tài khoản của chính mình.'
    }

    if (error.code === 'LAST_ACTIVE_ADMIN') {
      return 'Không thể khóa quản trị viên cuối cùng đang hoạt động.'
    }

    if (error.status === 404) {
      return 'Tài khoản này không còn tồn tại. Danh sách đã được tải lại.'
    }

    if (error.status === 403) {
      return 'Tài khoản của bạn không còn quyền quản trị người dùng.'
    }
  }

  return getErrorMessage(error)
}

export default function AdminUsersPage() {
  const { user: currentUser } = useAuth()

  const [users, setUsers] = useState<User[]>([])
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('')
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)

  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState('')
  const [actionError, setActionError] = useState('')
  const [message, setMessage] = useState('')
  const [savingUserId, setSavingUserId] = useState<number | null>(null)
  // Tài khoản đang mở hộp xác nhận khóa/mở khóa
  const [statusTarget, setStatusTarget] = useState<User | null>(null)
  // Tài khoản đang mở hộp xác nhận đổi vai trò
  const [roleTarget, setRoleTarget] = useState<RoleChangeTarget | null>(null)
  // Chặn bấm lặp ngay lập tức, kể cả khi state chưa kịp cập nhật
  const statusSavingRef = useRef(false)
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
          status: statusFilter || undefined,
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
  }, [debouncedSearch, roleFilter, statusFilter, page, refreshKey])

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  function reloadUsers() {
    setRefreshKey((current) => current + 1)
  }

  function openRoleDialog(target: User) {
    setMessage('')
    setActionError('')

    if (savingUserId !== null) return

    if (target.id === currentUser?.id) {
      setActionError('Bạn không thể thay đổi vai trò của chính mình.')
      return
    }

    const nextRole: Role = target.role === 'admin' ? 'learner' : 'admin'
    setRoleTarget({ user: target, nextRole })
  }

  async function handleConfirmRole() {
    const target = roleTarget
    if (!target || savingUserId !== null) return

    setSavingUserId(target.user.id)

    try {
      await adminApi.updateUserRole(target.user.id, {
        role: target.nextRole,
      })

      setMessage(
        `Đã đổi vai trò của ${target.user.fullName} thành ${target.nextRole}.`,
      )

      // Tải lại danh sách từ backend
      reloadUsers()
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 409 && err.code === 'CANNOT_CHANGE_OWN_ROLE') {
          setActionError('Bạn không thể thay đổi vai trò của chính mình.')
        } else if (err.status === 404) {
          setActionError('Không tìm thấy người dùng cần cập nhật.')
          reloadUsers()
        } else {
          setActionError(getErrorMessage(err))
        }
      } else {
        setActionError(getErrorMessage(err))
      }
    } finally {
      setSavingUserId(null)
      setRoleTarget(null)
    }
  }

  function openStatusDialog(target: User) {
    setMessage('')
    setActionError('')

    if (savingUserId !== null) return

    if (target.id === currentUser?.id) {
      setActionError(
        'Bạn không thể khóa hoặc mở khóa tài khoản của chính mình.',
      )
      return
    }

    setStatusTarget(target)
  }

  async function handleConfirmStatus() {
    const target = statusTarget

    if (!target || savingUserId !== null || statusSavingRef.current) return

    const nextStatus: UserStatus =
      target.status === 'locked' ? 'active' : 'locked'

    statusSavingRef.current = true
    setSavingUserId(target.id)

    try {
      await adminApi.updateUserStatus(target.id, { status: nextStatus })

      setMessage(
        nextStatus === 'locked'
          ? `Đã khóa tài khoản ${target.fullName}. Người này đã bị đăng xuất khỏi mọi thiết bị.`
          : `Đã mở khóa tài khoản ${target.fullName}.`,
      )

      // Chỉ đổi giao diện sau khi API thành công: tải lại trang hiện tại,
      // giữ nguyên từ khóa, bộ lọc và số trang
      reloadUsers()
    } catch (err) {
      setActionError(getStatusErrorMessage(err))

      if (err instanceof ApiError && err.status === 404) {
        reloadUsers()
      }
    } finally {
      statusSavingRef.current = false
      setSavingUserId(null)
      setStatusTarget(null)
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

          <select
            aria-label="Lọc theo trạng thái"
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value as StatusFilter)
              setPage(1)
              setMessage('')
            }}
          >
            <option value="">Tất cả trạng thái</option>
            <option value="active">Đang hoạt động</option>
            <option value="locked">Đã khóa</option>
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

        {actionError && (
          <p role="alert" className="status-error">
            {actionError}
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
                      <th>Trạng thái</th>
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
                          <span
                            className={
                              user.status === 'locked'
                                ? 'admin-status-badge locked-status'
                                : 'admin-status-badge active-status'
                            }
                          >
                            {user.status === 'locked'
                              ? 'Đã khóa'
                              : 'Đang hoạt động'}
                          </span>
                        </td>

                        <td>
                          {new Date(user.createdAt).toLocaleDateString('vi-VN')}
                        </td>

                        <td>
                          <div className="admin-user-actions">
                            <button
                              type="button"
                              className="admin-change-role-button"
                              disabled={
                                user.id === currentUser?.id ||
                                savingUserId !== null
                              }
                              onClick={() => openRoleDialog(user)}
                            >
                              {user.id === currentUser?.id
                                ? 'Tài khoản của bạn'
                                : savingUserId === user.id &&
                                    statusTarget === null
                                  ? 'Đang lưu...'
                                  : 'Đổi vai trò'}
                            </button>

                            {user.id !== currentUser?.id && (
                              <button
                                type="button"
                                className={
                                  user.status === 'locked'
                                    ? 'admin-status-button unlock'
                                    : 'admin-status-button lock'
                                }
                                disabled={savingUserId !== null}
                                onClick={() => openStatusDialog(user)}
                              >
                                {user.status === 'locked' ? 'Mở khóa' : 'Khóa'}
                              </button>
                            )}
                          </div>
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

      <UserStatusDialog
        target={statusTarget}
        saving={statusTarget !== null && savingUserId === statusTarget.id}
        onConfirm={() => void handleConfirmStatus()}
        onCancel={() => setStatusTarget(null)}
      />

      <ConfirmDialog
        open={roleTarget !== null}
        title="Đổi vai trò tài khoản?"
        description={
          roleTarget
            ? `Bạn có chắc muốn đổi vai trò của ${roleTarget.user.fullName} từ ${roleTarget.user.role} sang ${roleTarget.nextRole} không?`
            : undefined
        }
        confirmLabel={
          roleTarget ? `Đổi thành ${roleTarget.nextRole}` : 'Đổi vai trò'
        }
        cancelLabel="Giữ nguyên"
        loading={roleTarget !== null && savingUserId === roleTarget.user.id}
        onCancel={() => setRoleTarget(null)}
        onConfirm={() => void handleConfirmRole()}
      />
    </section>
  )
}
