import { useMemo, useState } from 'react'
import { mockUsers } from '../api/adminMock'
import type { User } from '../api/types'
import { useAuth } from '../context/auth-context'

const PAGE_SIZE = 10

type UserRole = User['role']
type RoleFilter = UserRole | ''

export default function AdminUsersPage() {
  const { user: currentUser } = useAuth()

  const [users, setUsers] = useState<User[]>(() =>
    mockUsers.map((user) => ({ ...user })),
  )

  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('')
  const [page, setPage] = useState(1)
  const [message, setMessage] = useState('')

  const filteredUsers = useMemo(() => {
    const keyword = search.trim().toLowerCase()

    return users
      .filter((user) => {
        const matchesSearch =
          user.fullName.toLowerCase().includes(keyword) ||
          user.email.toLowerCase().includes(keyword)

        const matchesRole = !roleFilter || user.role === roleFilter

        return matchesSearch && matchesRole
      })
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      )
  }, [users, search, roleFilter])

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / PAGE_SIZE))

  const safePage = Math.min(page, totalPages)

  const displayedUsers = filteredUsers.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  )

  function handleChangeRole(target: User) {
    setMessage('')

    if (target.id === currentUser?.id) {
      setMessage('Bạn không thể thay đổi vai trò của chính mình.')
      return
    }

    const nextRole: UserRole = target.role === 'admin' ? 'learner' : 'admin'

    const confirmed = window.confirm(
      `Bạn có chắc muốn đổi vai trò của ${target.fullName} ` +
        `từ ${target.role} sang ${nextRole} không?`,
    )

    if (!confirmed) return

    setUsers((current) =>
      current.map((user) =>
        user.id === target.id ? { ...user, role: nextRole } : user,
      ),
    )

    setMessage(
      `Đã đổi vai trò của ${target.fullName} thành ${nextRole} (dữ liệu giả).`,
    )
  }

  return (
    <section className="subjects-page admin-users-page">
      <header className="admin-users-heading">
        <div>
          <h1>Quản lý người dùng</h1>
          <p>Quản lý tài khoản và phân quyền trong EduQuiz.</p>
        </div>
      </header>

      <p className="admin-users-demo-notice">
        Chế độ demo: Dữ liệu đang được mô phỏng trên frontend. Các thay đổi vai
        trò chưa được lưu vào database.
      </p>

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
            }}
          />

          <select
            aria-label="Lọc theo vai trò"
            value={roleFilter}
            onChange={(event) => {
              setRoleFilter(event.target.value as RoleFilter)
              setPage(1)
            }}
          >
            <option value="">Tất cả vai trò</option>
            <option value="learner">Learner</option>
            <option value="admin">Admin</option>
          </select>
        </div>

        {message && <p role="status">{message}</p>}

        <p>Tổng số người dùng: {filteredUsers.length}</p>

        {displayedUsers.length === 0 ? (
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
                {displayedUsers.map((user) => (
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
                        disabled={user.id === currentUser?.id}
                        onClick={() => handleChangeRole(user)}
                      >
                        {user.id === currentUser?.id
                          ? 'Tài khoản của bạn'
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
            disabled={safePage <= 1}
            onClick={() => setPage(safePage - 1)}
          >
            Trang trước
          </button>

          <span>
            Trang {safePage} / {totalPages}
          </span>

          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage(safePage + 1)}
          >
            Trang sau
          </button>
        </div>
      </div>
    </section>
  )
}
