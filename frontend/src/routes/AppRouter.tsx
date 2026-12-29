import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import MainLayout from '../layouts/MainLayout'
import AuthLayout from '../layouts/AuthLayout'
import ProtectedRoute from './ProtectedRoute'
import AdminRoute from './AdminRoute'

const SubjectsPage = lazy(() => import('../pages/SubjectsPage'))
const NotFoundPage = lazy(() => import('../pages/NotFoundPage'))
const SigninPage = lazy(() => import('../pages/SigninPage'))
const SignupPage = lazy(() => import('../pages/SignupPage'))
const SystemStatusPage = lazy(() => import('../pages/SystemStatusPage'))
const SubjectDetailPage = lazy(() => import('../pages/SubjectDetailPage'))
const QuestionBankPage = lazy(() => import('../pages/QuestionBankPage'))
const QuestionSetsPage = lazy(() => import('../pages/QuestionSetsPage'))
const QuestionSetDetailPage = lazy(
  () => import('../pages/QuestionSetDetailPage'),
)
const SharedQuestionSetPage = lazy(
  () => import('../pages/SharedQuestionSetPage'),
)
const AdminUsersPage = lazy(() => import('../pages/AdminUsersPage'))
const AdminDashboardPage = lazy(() => import('../pages/AdminDashboardPage'))
const StartAttemptPage = lazy(() => import('../pages/StartAttemptPage'))
const AttemptPage = lazy(() => import('../pages/AttemptPage'))
const AttemptResultPage = lazy(() => import('../pages/AttemptResultPage'))
const HistoryPage = lazy(() => import('../pages/HistoryPage'))
const StatsPage = lazy(() => import('../pages/StatsPage'))
const AiExamPage = lazy(() => import('../pages/AiExamPage'))
const ManualExamPage = lazy(() => import('../pages/ManualExamPage'))
const HomePage = lazy(() => import('../pages/HomePage'))
const SettingsPage = lazy(() => import('../pages/SettingsPage'))
const DashboardPage = lazy(() => import('../pages/DashboardPage'))
const ForgotPasswordPage = lazy(() => import('../pages/ForgotPasswordPage'))
const ResetPasswordPage = lazy(() => import('../pages/ResetPasswordPage'))

function RouteLoadingFallback() {
  return (
    <div className="route-loading" role="status" aria-live="polite">
      Đang tải trang…
    </div>
  )
}

export default function AppRouter() {
  return (
    <Suspense fallback={<RouteLoadingFallback />}>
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

            <Route path="/shared/:code" element={<SharedQuestionSetPage />} />

            <Route path="/exams/manual" element={<ManualExamPage />} />

            <Route path="/exams/ai" element={<AiExamPage />} />

            <Route path="/exams/start" element={<StartAttemptPage />} />

            <Route path="/attempts/:id" element={<AttemptPage />} />

            <Route
              path="/attempts/:id/result"
              element={<AttemptResultPage />}
            />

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
    </Suspense>
  )
}
