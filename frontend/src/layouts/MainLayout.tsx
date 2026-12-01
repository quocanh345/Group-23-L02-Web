
import { NavLink, Outlet } from 'react-router'

export default function MainLayout() {
  return (
    <div className="app-layout">
      <aside className="sidebar">
        <h2>EduQuiz</h2>

        <nav>
          <NavLink to="/dashboard">Trang chủ</NavLink>
          <NavLink to="/subjects">Danh sách môn</NavLink>
          <NavLink to="/exams/manual">Tạo đề thủ công</NavLink>
          <NavLink to="/exams/ai">Tạo đề tự động</NavLink>
          <NavLink to="/exams/start">Chế độ làm bài</NavLink>
          <NavLink to="/history">Lịch sử làm bài</NavLink>
          <NavLink to="/system-status">Trạng thái hệ thống</NavLink>
        </nav>
      </aside>

      <div className="main-area">
        <header className="app-header">
          <span>Hệ thống học tập EduQuiz</span>
          <NavLink to="/settings">Cài đặt</NavLink>
        </header>

        <main className="page-content">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
