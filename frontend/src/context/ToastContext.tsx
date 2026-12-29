import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react'
import { ToastContext, type ToastApi, type ToastType } from './toast-context'

interface ToastItem {
  id: number
  message: string
  type: ToastType
}

const MAX_TOASTS = 4

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const nextIdRef = useRef(1)
  const timersRef = useRef<Map<number, number>>(new Map())

  const dismiss = useCallback((id: number) => {
    const timer = timersRef.current.get(id)
    if (timer !== undefined) {
      window.clearTimeout(timer)
      timersRef.current.delete(id)
    }
    setToasts((current) => current.filter((item) => item.id !== id))
  }, [])

  useEffect(() => {
    const timers = timersRef.current
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer))
      timers.clear()
    }
  }, [])

  const show = useCallback(
    (message: string, type: ToastType = 'info', durationMs = 3400) => {
      const id = nextIdRef.current++

      setToasts((current) => {
        const next = [...current, { id, message, type }]
        if (next.length <= MAX_TOASTS) return next

        const removed = next.slice(0, next.length - MAX_TOASTS)
        removed.forEach((item) => {
          const timer = timersRef.current.get(item.id)
          if (timer !== undefined) {
            window.clearTimeout(timer)
            timersRef.current.delete(item.id)
          }
        })
        return next.slice(-MAX_TOASTS)
      })

      const timer = window.setTimeout(() => {
        dismiss(id)
      }, durationMs)
      timersRef.current.set(id, timer)
    },
    [dismiss],
  )

  const api = useMemo<ToastApi>(
    () => ({
      show,
      success: (message, durationMs) => show(message, 'success', durationMs),
      error: (message, durationMs) =>
        show(message, 'error', durationMs ?? 4500),
      warning: (message, durationMs) => show(message, 'warning', durationMs),
      info: (message, durationMs) => show(message, 'info', durationMs),
    }),
    [show],
  )

  return (
    <ToastContext.Provider value={api}>
      {children}

      <div
        className="ux-toast-stack"
        aria-live="polite"
        aria-atomic="false"
        role="region"
        aria-label="Thông báo hệ thống"
      >
        {toasts.map((toast) => {
          const Icon =
            toast.type === 'success'
              ? CheckCircle2
              : toast.type === 'error'
                ? AlertCircle
                : toast.type === 'warning'
                  ? AlertTriangle
                  : Info

          return (
            <div
              key={toast.id}
              className={`ux-toast ux-toast-${toast.type}`}
              role={toast.type === 'error' ? 'alert' : 'status'}
            >
              <Icon size={18} className="ux-toast-icon" aria-hidden="true" />
              <span className="ux-toast-message">{toast.message}</span>
              <button
                type="button"
                className="ux-toast-close"
                aria-label="Đóng thông báo"
                onClick={() => dismiss(toast.id)}
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}
