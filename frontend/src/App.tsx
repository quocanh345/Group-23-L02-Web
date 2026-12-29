import AppRouter from './routes/AppRouter'
import { AuthProvider } from './context/AuthContext'
import { ToastProvider } from './context/ToastContext'

import './App.css'
import './ux-upgrades.css'

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <AppRouter />
      </ToastProvider>
    </AuthProvider>
  )
}
