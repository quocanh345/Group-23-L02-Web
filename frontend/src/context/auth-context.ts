import { createContext, useContext } from 'react'
import type { useEduQuizAuth } from '../hooks/useEduQuizAuth'

export type AuthValue = ReturnType<typeof useEduQuizAuth>

export const AuthContext = createContext<AuthValue | null>(null)

export function useAuth() {
  const auth = useContext(AuthContext)

  if (!auth) {
    throw new Error('useAuth must be called inside AuthProvider')
  }

  return auth
}
