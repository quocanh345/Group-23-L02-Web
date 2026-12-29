import { useEffect, useState } from 'react'
import { NavLink, Outlet } from 'react-router'
import AiQuotaProvider from '../context/AiQuotaProvider'
import AiQuotaRing from '../components/AiQuotaRing'
import {
  Activity,
  BarChart3,
  BookOpen,
  CalendarDays,
  FilePenLine,
  GraduationCap,
  History,
  Home,
  LogOut,
  Menu,
  Moon,
  PlayCircle,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Users,
  X,
} from 'lucide-react'
import { useAuth } from '../context/auth-context'
import {
  APPEARANCE_CHANGE_EVENT,
  loadAppearance,
  toggleThemeMode,
  type ThemeId,
} from '../utils/appearance'

function getInitials(name?: string): string {
  if (!name?.trim()) return 'U'
  const parts = name.trim().split(/\s+/)
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase()
  return (
    parts[0].charAt(0).toUpperCase() +
    parts[parts.length - 1].charAt(0).toUpperCase()
  )
}

export default function MainLayout() {
  const { user, logout, loading, alert } = useAuth()
  // Chỉ dùng trên điện thoại: menu ẩn, bấm nút "Menu" mới hiện
  const [menuOpen, setMenuOpen] = useState(false)
  const [theme, setTheme] = useState<ThemeId>(() => loadAppearance().theme)

  useEffect(() => {
    function handleAppearanceChange(event: Event) {
      const custom = event as CustomEvent<{ theme?: ThemeId }>
      if (custom.detail?.theme) {
        setTheme(custom.detail.theme)
      } else {
        setTheme(loadAppearance().theme)
      }
    }

    window.addEventListener(APPEARANCE_CHANGE_EVENT, handleAppearanceChange)
    return () => {
      window.removeEventListener(
        APPEARANCE_CHANGE_EVENT,
        handleAppearanceChange,
      )
    }
  }, [])

  function handleToggleTheme() {
    const next = toggleThemeMode()
    setTheme(next.theme)
  }

  return (
    <AiQuotaProvider key={user?.id}>
      <div className="app-layout">
        <aside className="sidebar">
          <div className="sidebar-top">
            <NavLink
              to="/dashboard"
              className="sidebar-brand"
              onClick={() => setMenuOpen(false)}
            >
              <span className="sidebar-brand-mark" aria-hidden="true">
                <GraduationCap size={20} />
              </span>
              <span>EduQuiz</span>
            </NavLink>

            <button
              type="button"
              className="sidebar-toggle"
              aria-expanded={menuOpen}
              aria-controls="main-nav"
              onClick={() => setMenuOpen((open) => !open)}
            >
              {menuOpen ? (
                <>
                  <X size={16} aria-hidden="true" />
                  <span>Đóng</span>
                </>
              ) : (
                <>
                  <Menu size={16} aria-hidden="true" />
                  <span>Menu</span>
                </>
              )}
            </button>
          </div>

          <nav
            id="main-nav"
            className={menuOpen ? 'open' : undefined}
            onClick={() => setMenuOpen(false)}
          >
            <div className="sidebar-group">
              <span className="sidebar-group-label">Tổng quan</span>

              <NavLink to="/dashboard">
                <Home size={18} aria-hidden="true" />
                <span>Trang chủ</span>
              </NavLink>

              <NavLink to="/schedule">
                <CalendarDays size={18} aria-hidden="true" />
                <span>Thời gian biểu</span>
              </NavLink>
            </div>

            <div className="sidebar-group">
              <span className="sidebar-group-label">Học tập &amp; Đề thi</span>

              <NavLink to="/subjects">
                <BookOpen size={18} aria-hidden="true" />
                <span>Danh sách môn</span>
              </NavLink>

              <NavLink to="/exams/manual">
                <FilePenLine size={18} aria-hidden="true" />
                <span>Tạo đề thủ công</span>
              </NavLink>

              <NavLink to="/exams/ai?mode=document">
                <Sparkles size={18} aria-hidden="true" />
                <span>Tạo đề tự động</span>
              </NavLink>

              <NavLink to="/exams/start">
                <PlayCircle size={18} aria-hidden="true" />
                <span>Chế độ làm bài</span>
              </NavLink>
            </div>

            <div className="sidebar-group">
              <span className="sidebar-group-label">Tiến độ</span>

              <NavLink to="/history">
                <History size={18} aria-hidden="true" />
                <span>Lịch sử làm bài</span>
              </NavLink>

              <NavLink to="/stats">
                <BarChart3 size={18} aria-hidden="true" />
                <span>Thống kê</span>
              </NavLink>
            </div>

            {user?.role === 'admin' && (
              <div className="sidebar-group">
                <span className="sidebar-group-label">Quản trị</span>

                <NavLink to="/admin/dashboard">
                  <ShieldCheck size={18} aria-hidden="true" />
                  <span>Tổng quan quản trị</span>
                </NavLink>

                <NavLink to="/admin" end>
                  <Users size={18} aria-hidden="true" />
                  <span>Quản trị người dùng</span>
                </NavLink>

                <NavLink to="/system-status">
                  <Activity size={18} aria-hidden="true" />
                  <span>Trạng thái hệ thống</span>
                </NavLink>
              </div>
            )}
          </nav>
        </aside>
        <AiQuotaRing />

        <div className="main-area">
          <header className="app-header">
            <span className="header-tagline">Hệ thống học tập EduQuiz</span>

            <div className="header-user">
              <button
                type="button"
                className="header-icon-btn"
                onClick={handleToggleTheme}
                aria-label={
                  theme === 'dark'
                    ? 'Chuyển sang giao diện sáng'
                    : 'Chuyển sang giao diện tối'
                }
                title={
                  theme === 'dark' ? 'Chuyển sang chế độ sáng' : 'Chế độ tối'
                }
              >
                {theme === 'dark' ? (
                  <Sun size={16} aria-hidden="true" />
                ) : (
                  <Moon size={16} aria-hidden="true" />
                )}
                <span className="header-btn-label">
                  {theme === 'dark' ? 'Sáng' : 'Tối'}
                </span>
              </button>

              <span className="header-user-chip">
                <span className="header-avatar" aria-hidden="true">
                  {getInitials(user?.fullName)}
                </span>
                <span className="header-user-name">{user?.fullName}</span>
              </span>

              <NavLink to="/settings" className="header-icon-link">
                <Settings size={16} aria-hidden="true" />
                <span>Cài đặt</span>
              </NavLink>

              <button
                type="button"
                className="header-icon-btn"
                onClick={logout}
                disabled={loading}
              >
                <LogOut size={16} aria-hidden="true" />
                <span>{loading ? 'Đang đăng xuất...' : 'Đăng xuất'}</span>
              </button>
            </div>
          </header>

          {alert && (
            <p className="header-alert-banner" role="alert">
              {alert}
            </p>
          )}

          <main className="page-content">
            <Outlet />
          </main>
        </div>
      </div>
    </AiQuotaProvider>
  )
}
