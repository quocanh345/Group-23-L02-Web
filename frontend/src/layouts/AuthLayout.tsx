import { useEffect } from 'react'
import { useLocation } from 'react-router'

import Hero from '../components/Hero'
import SigninPage from '../pages/SigninPage'
import SignupPage from '../pages/SignupPage'

import { useAuth } from '../context/AuthContext'

import '../Auth.css'

export default function AuthLayout() {
  const { screen, alert, navigate } = useAuth()
  const { pathname } = useLocation()

  useEffect(() => {
    navigate(pathname === '/register' ? 'signup' : 'signin')
    // Tạm đồng bộ URL với screen của prototype.
    // Sẽ bỏ khi refactor Auth Hook.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname])

  return (
    <div className="layout auth-layout">
      <Hero />

      <main className="main">
        <div className="auth-card">
          {alert && (
            <div
              className={`alert show${alert.success ? ' success' : ''}`}
              role="alert"
            >
              {alert.text}
            </div>
          )}

          {screen === 'signup' ? <SignupPage /> : <SigninPage />}
        </div>
      </main>
    </div>
  )
}
