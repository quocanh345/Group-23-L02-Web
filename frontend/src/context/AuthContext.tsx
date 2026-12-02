import type { ReactNode } from 'react'
import { useEduQuizAuth } from '../hooks/useEduQuizAuth'
import { AuthContext } from './auth-context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const auth = useEduQuizAuth()

  return <AuthContext.Provider value={auth}>{children}</AuthContext.Provider>
}
