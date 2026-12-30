import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import {
  Activity,
  BarChart3,
  BookOpen,
  CalendarDays,
  ChevronRight,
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
import AiQuotaProvider from '../context/AiQuotaProvider'
import AiQuotaRing from '../components/AiQuotaRing'
import { useAuth } from '../context/auth-context'
import {
  APPEARANCE_CHANGE_EVENT,
  loadAppearance,
  toggleThemeMode,
  type Appearance,
} from '../utils/appearance'
import './MainLayout.css'

const groups = [
  {
    title: 'Học tập',
    items: [
      { to: '/dashboard', label: 'Trang chủ', icon: Home },
      { to: '/schedule', label: 'Lịch học', icon: CalendarDays },
      { to: '/subjects', label: 'Danh sách môn', icon: BookOpen },
    ],
  },
  {
    title: 'Đề thi',
    items: [
      {
        to: '/exams/ai?mode=document',
        label: 'Tạo đề tự động',
        icon: Sparkles,
      },
      { to: '/exams/manual', label: 'Tạo đề thủ công', icon: FilePenLine },
      { to: '/exams/start', label: 'Chế độ làm bài', icon: PlayCircle },
    ],
  },
  {
    title: 'Tiến độ',
    items: [
      { to: '/history', label: 'Lịch sử làm bài', icon: History },
      { to: '/stats', label: 'Thống kê', icon: BarChart3 },
    ],
  },
  {
    title: 'Quản trị',
    admin: true,
    items: [
      {
        to: '/admin/dashboard',
        label: 'Tổng quan quản trị',
        icon: ShieldCheck,
      },
      { to: '/admin', label: 'Quản trị người dùng', icon: Users },
      { to: '/system-status', label: 'Trạng thái hệ thống', icon: Activity },
    ],
  },
]

function getInitials(name?: string): string {
  if (!name?.trim()) return 'U'
  const parts = name.trim().split(/\s+/)
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase()
  return (
    parts[0].charAt(0).toUpperCase() +
    parts[parts.length - 1].charAt(0).toUpperCase()
  )
}

function Brand({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <Link className="sidebar-brand" to="/dashboard" onClick={onNavigate}>
      <span>
        <GraduationCap size={24} aria-hidden="true" />
      </span>
      EduQuiz
    </Link>
  )
}

function Navigation({ onNavigate }: { onNavigate?: () => void }) {
  const { user, logout, loading } = useAuth()
  return (
    <nav className="app-nav" aria-label="Điều hướng chính">
      {groups.map((group) =>
        group.admin && user?.role !== 'admin' ? null : (
          <div key={group.title} className="sidebar-group">
            <span>{group.title}</span>
            {group.items.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/admin'}
                onClick={onNavigate}
              >
                <Icon size={19} aria-hidden="true" />
                {label}
              </NavLink>
            ))}
          </div>
        ),
      )}
      <div className="sidebar-account">
        <NavLink to="/settings" onClick={onNavigate}>
          <Settings size={19} aria-hidden="true" />
          Cài đặt
        </NavLink>
        <button
          type="button"
          disabled={loading}
          onClick={() => {
            onNavigate?.()
            void logout()
          }}
        >
          <LogOut size={19} aria-hidden="true" />
          {loading ? 'Đang đăng xuất…' : 'Đăng xuất'}
        </button>
      </div>
    </nav>
  )
}

function PageTitle() {
  const { pathname } = useLocation()
  const current = groups.find((group) =>
    group.items.some((item) => item.to.split('?')[0] === pathname),
  )
  const title = current?.items.find(
    (item) => item.to.split('?')[0] === pathname,
  )?.label
  const section =
    current?.title ?? (pathname === '/settings' ? 'Tài khoản' : 'Học tập')
  const detail = pathname.endsWith('/questions')
    ? 'Ngân hàng câu hỏi'
    : pathname.endsWith('/question-sets')
      ? 'Danh sách đề'
      : pathname.startsWith('/shared/')
        ? 'Đề chia sẻ'
        : pathname.startsWith('/subjects/')
          ? 'Môn học'
          : pathname.startsWith('/attempts/')
            ? pathname.endsWith('/result')
              ? 'Kết quả'
              : 'Làm bài'
            : pathname === '/settings'
              ? 'Cài đặt'
              : 'Đề kiểm tra'

  return (
    <div className="header-path">
      <span>{section}</span>
      <ChevronRight size={16} aria-hidden="true" />
      <b>{title ?? detail}</b>
    </div>
  )
}

export default function MainLayout() {
  const { user, alert } = useAuth()
  const { pathname } = useLocation()
  const drawer = useRef<HTMLDialogElement>(null)
  const [theme, setTheme] = useState(() => loadAppearance().theme)
  const dark = theme === 'dark'
  const ThemeIcon = dark ? Sun : Moon
  const themeLabel = dark
    ? 'Chuyển sang giao diện sáng'
    : 'Chuyển sang giao diện tối'

  useEffect(() => {
    const sync = (event: Event) =>
      setTheme((event as CustomEvent<Appearance>).detail.theme)
    const desktop = window.matchMedia('(min-width: 901px)')
    const closeMenu = () => drawer.current?.close()
    desktop.addEventListener('change', closeMenu)
    window.addEventListener(APPEARANCE_CHANGE_EVENT, sync)
    return () => {
      desktop.removeEventListener('change', closeMenu)
      window.removeEventListener(APPEARANCE_CHANGE_EVENT, sync)
    }
  }, [])

  useEffect(() => {
    drawer.current?.close()
  }, [pathname])

  function closeMenu() {
    drawer.current?.close()
  }

  return (
    <AiQuotaProvider key={user?.id}>
      <div className="app-layout">
        <a className="app-skip" href="#main-content">
          Đến nội dung chính
        </a>
        <aside className="sidebar">
          <Brand />
          <Navigation />
        </aside>
        <dialog
          ref={drawer}
          className="app-drawer"
          aria-label="Menu"
          onKeyDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            if (event.target === event.currentTarget) closeMenu()
          }}
        >
          <div className="drawer-content">
            <div className="drawer-heading">
              <Brand onNavigate={closeMenu} />
              <button
                className="app-icon-btn"
                type="button"
                aria-label="Đóng menu"
                onClick={closeMenu}
              >
                <X size={22} aria-hidden="true" />
              </button>
            </div>
            <Navigation onNavigate={closeMenu} />
          </div>
        </dialog>
        <div className="main-area">
          <header className="app-header">
            <div className="header-mobile">
              <button
                type="button"
                className="app-icon-btn"
                aria-haspopup="dialog"
                aria-label="Mở menu"
                onClick={() => drawer.current?.showModal()}
              >
                <Menu size={22} aria-hidden="true" />
              </button>
              <Link to="/dashboard">EduQuiz</Link>
            </div>
            <PageTitle />
            <div className="header-user">
              <AiQuotaRing />
              <button
                type="button"
                className="app-icon-btn"
                aria-label={themeLabel}
                title={themeLabel}
                onClick={() => toggleThemeMode()}
              >
                <ThemeIcon size={20} aria-hidden="true" />
              </button>
              <Link
                to="/settings"
                className="header-profile"
                aria-label={`Cài đặt tài khoản của ${user?.fullName}`}
                title={user?.fullName}
              >
                <span className="header-avatar" aria-hidden="true">
                  {getInitials(user?.fullName)}
                </span>
                <span className="header-user-name">{user?.fullName}</span>
              </Link>
            </div>
          </header>
          {alert && (
            <p className="header-alert-banner" role="alert">
              {alert}
            </p>
          )}
          <main id="main-content" tabIndex={-1} className="page-content">
            <Outlet />
          </main>
        </div>
      </div>
    </AiQuotaProvider>
  )
}
