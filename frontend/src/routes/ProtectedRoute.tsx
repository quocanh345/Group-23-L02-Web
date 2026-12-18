import { Navigate, Outlet, useLocation } from 'react-router'
import { useAuth } from '../context/auth-context'

export default function ProtectedRoute() {
  const { user, loggedOut, initializing, sessionError, retrySession } =
    useAuth()
  const location = useLocation()

  if (initializing) {
    return <p>Đang kiểm tra phiên đăng nhập...</p>
  }

  if (sessionError) {
    return (
      <div>
        <p role="alert">{sessionError}</p>
        <button onClick={retrySession}>Thử lại</button>
      </div>
    )
  }

  if (!user) {
    // Nhớ trang đang mở (kể cả tham số trên URL) để đăng nhập xong quay lại.
    // Tự bấm Đăng xuất thì không cần nhớ.
    const from = `${location.pathname}${location.search}${location.hash}`

    return (
      <Navigate to="/login" replace state={loggedOut ? undefined : { from }} />
    )
  }

  return <Outlet />
}
