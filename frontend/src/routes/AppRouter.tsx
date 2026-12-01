
import { Navigate, Route, Routes } from 'react-router'
import MainLayout from '../layouts/MainLayout'
import PlaceholderPage from '../components/PlaceholderPage'
import SubjectsPage from '../pages/SubjectsPage'
import NotFoundPage from '../pages/NotFoundPage'
import SystemStatusPage from '../pages/SystemStatusPage'

export default function AppRouter() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/dashboard" replace />} />

      <Route element={<MainLayout />}>
        <Route
          path="/dashboard"
          element={<PlaceholderPage title="Trang chủ" />}
        />

        <Route path="/subjects" element={<SubjectsPage />} />

        <Route
          path="/exams/manual"
          element={<PlaceholderPage title="Tạo đề thủ công" />}
        />

        <Route
          path="/exams/ai"
          element={<PlaceholderPage title="Tạo đề tự động" />}
        />

        <Route
          path="/exams/start"
          element={<PlaceholderPage title="Chọn chế độ làm bài" />}
        />

        <Route
          path="/history"
          element={<PlaceholderPage title="Lịch sử làm bài" />}
        />

        <Route path="/settings" element={<PlaceholderPage title="Cài đặt" />} />

        <Route path="/system-status" element={<SystemStatusPage />} />
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}
