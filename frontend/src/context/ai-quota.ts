import { createContext, useContext } from 'react'
import type { AiQuota } from '../api/types'

export const AiQuotaContext = createContext<{
  quota: AiQuota | null
  setQuota: (value: AiQuota) => void
  refresh: () => Promise<void>
  failed: boolean
} | null>(null)

export function useAiQuota() {
  const context = useContext(AiQuotaContext)
  if (!context) throw new Error('Missing AiQuotaProvider')
  return context
}
