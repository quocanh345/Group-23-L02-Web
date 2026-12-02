import { Navigate, Outlet } from 'react-router'
import { useAuth } from '../context/auth-context'

export default function AdminRoute() {
  const { user } = useAuth()

  if (!user) {
    return <Navigate to="/login" replace />
  }

  if (user.role !== 'admin') {
    return <Navigate to="/subjects" replace />
  }

  return <Outlet />
}
