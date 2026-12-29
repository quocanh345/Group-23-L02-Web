import { Navigate, Route, Routes } from 'react-router'
import MainLayout from '../layouts/MainLayout'
import AuthLayout from '../layouts/AuthLayout'
import ProtectedRoute from './ProtectedRoute'
import AdminRoute from './AdminRoute'

import SubjectsPage from '../pages/SubjectsPage'
import NotFoundPage from '../pages/NotFoundPage'
import SigninPage from '../pages/SigninPage'
import SignupPage from '../pages/SignupPage'
import SystemStatusPage from '../pages/SystemStatusPage'
import SubjectDetailPage from '../pages/SubjectDetailPage'
import QuestionBankPage from '../pages/QuestionBankPage'
import QuestionSetsPage from '../pages/QuestionSetsPage'
import QuestionSetDetailPage from '../pages/QuestionSetDetailPage'
import AdminUsersPage from '../pages/AdminUsersPage'
import AdminDashboardPage from '../pages/AdminDashboardPage'
import StartAttemptPage from '../pages/StartAttemptPage'
import AttemptPage from '../pages/AttemptPage'
import AttemptResultPage from '../pages/AttemptResultPage'
import HistoryPage from '../pages/HistoryPage'
import StatsPage from '../pages/StatsPage'
import AiExamPage, { LegacyAiExamRedirect } from '../pages/AiExamPage'
import ManualExamPage from '../pages/ManualExamPage'
import HomePage from '../pages/HomePage'
import SettingsPage from '../pages/SettingsPage'
import DashboardPage from '../pages/DashboardPage'
import ForgotPasswordPage from '../pages/ForgotPasswordPage'
import ResetPasswordPage from '../pages/ResetPasswordPage'

export default function AppRouter() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/dashboard" replace />} />

      {/* Trang công khai */}
      <Route element={<AuthLayout />}>
        <Route path="/login" element={<SigninPage />} />
        <Route path="/register" element={<SignupPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
      </Route>

      {/* Trang yêu cầu đăng nhập */}
      <Route element={<ProtectedRoute />}>
        <Route element={<MainLayout />}>
          <Route path="/dashboard" element={<HomePage />} />

          <Route path="/schedule" element={<DashboardPage />} />

          <Route path="/subjects" element={<SubjectsPage />} />

          <Route path="/subjects/:id" element={<SubjectDetailPage />} />

          <Route
            path="/subjects/:id/questions"
            element={<QuestionBankPage />}
          />

          <Route
            path="/subjects/:id/question-sets"
            element={<QuestionSetsPage />}
          />

          <Route
            path="/question-sets/:setId"
            element={<QuestionSetDetailPage />}
          />

          <Route path="/exams/manual" element={<ManualExamPage />} />

          <Route path="/exams/ai" element={<LegacyAiExamRedirect />} />
          <Route
            path="/exam/auto"
            element={<Navigate replace to="/exam/auto/document" />}
          />
          <Route
            path="/exam/auto/document"
            element={<AiExamPage mode="document" />}
          />
          <Route
            path="/exam/auto/review"
            element={<AiExamPage mode="review" />}
          />

          <Route path="/exams/start" element={<StartAttemptPage />} />

          <Route path="/attempts/:id" element={<AttemptPage />} />

          <Route path="/attempts/:id/result" element={<AttemptResultPage />} />

          <Route path="/history" element={<HistoryPage />} />

          <Route path="/stats" element={<StatsPage />} />

          <Route path="/settings" element={<SettingsPage />} />

          {/* Trang chỉ dành cho admin */}
          <Route element={<AdminRoute />}>
            <Route path="/admin/dashboard" element={<AdminDashboardPage />} />

            <Route path="/admin" element={<AdminUsersPage />} />

            <Route path="/system-status" element={<SystemStatusPage />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}
