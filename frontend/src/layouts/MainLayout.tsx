import AiQuotaProvider from '../context/AiQuotaProvider'
import AiQuotaRing from '../components/AiQuotaRing'
import { useState } from 'react'
import { NavLink, Outlet } from 'react-router'
import { useAuth } from '../context/auth-context'

export default function MainLayout() {
  const { user, logout, loading, alert } = useAuth()
  // Chỉ dùng trên điện thoại: menu ẩn, bấm nút "Menu" mới hiện
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <AiQuotaProvider key={user?.id}>
      <div className="app-layout">
        <aside className="sidebar">
          <div className="sidebar-top">
            <h2>EduQuiz</h2>

            <button
              type="button"
              className="sidebar-toggle"
              aria-expanded={menuOpen}
              aria-controls="main-nav"
              onClick={() => setMenuOpen((open) => !open)}
            >
              {menuOpen ? 'Đóng' : 'Menu'}
            </button>
          </div>

          <nav
            id="main-nav"
            className={menuOpen ? 'open' : undefined}
            onClick={() => setMenuOpen(false)}
          >
            <NavLink to="/dashboard">Trang chủ</NavLink>

            <NavLink to="/schedule">Thời gian biểu</NavLink>

            <NavLink to="/subjects">Danh sách môn</NavLink>

            <NavLink to="/exams/manual">Tạo đề thủ công</NavLink>

            <NavLink to="/exam/auto">Tạo đề tự động</NavLink>

            <NavLink to="/exams/start">Chế độ làm bài</NavLink>

            <NavLink to="/history">Lịch sử làm bài</NavLink>

            <NavLink to="/stats">Thống kê</NavLink>

            {user?.role === 'admin' && (
              <>
                <NavLink to="/admin/dashboard">Tổng quan quản trị</NavLink>
                <NavLink to="/admin" end>
                  Quản trị người dùng
                </NavLink>
                <NavLink to="/system-status">Trạng thái hệ thống</NavLink>
              </>
            )}
          </nav>
        </aside>
        <AiQuotaRing />

        <div className="main-area">
          <header className="app-header">
            <span>Hệ thống học tập EduQuiz</span>

            <div className="header-user">
              <span>{user?.fullName}</span>

              <NavLink to="/settings">Cài đặt</NavLink>

              <button type="button" onClick={logout} disabled={loading}>
                {loading ? 'Đang đăng xuất...' : 'Đăng xuất'}
              </button>
            </div>
          </header>

          {alert && <p role="alert">{alert}</p>}

          <main className="page-content">
            <Outlet />
          </main>
        </div>
      </div>
    </AiQuotaProvider>
  )
}
