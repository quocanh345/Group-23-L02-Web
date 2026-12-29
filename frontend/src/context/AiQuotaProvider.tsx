import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import type { AiQuota } from '../api/types'
import { aiApi } from '../api/ai'
import { AiQuotaContext } from './ai-quota'

export default function AiQuotaProvider({ children }: { children: ReactNode }) {
  const [quota, update] = useState<AiQuota | null>(null)
  const [failed, setFailed] = useState(false)
  const version = useRef(0)
  const setQuota = useCallback((value: AiQuota) => {
    version.current++
    update(value)
    setFailed(false)
  }, [])
  const refresh = useCallback(async () => {
    const request = ++version.current
    try {
      const { data } = await aiApi.getQuota()
      if (request === version.current) setQuota(data)
    } catch {
      if (request === version.current) setFailed(true)
    }
  }, [setQuota])
  useEffect(() => {
    const initial = window.setTimeout(refresh, 0)
    window.addEventListener('focus', refresh)
    return () => {
      window.clearTimeout(initial)
      window.removeEventListener('focus', refresh)
    }
  }, [refresh])
  useEffect(() => {
    if (!quota) return
    const delay = Date.parse(quota.resetsAt) - Date.now()
    const timer = window.setTimeout(refresh, delay > 0 ? delay + 1000 : 60000)
    return () => window.clearTimeout(timer)
  }, [quota, refresh])
  return (
    <AiQuotaContext.Provider value={{ quota, setQuota, refresh, failed }}>
      {children}
    </AiQuotaContext.Provider>
  )
}
