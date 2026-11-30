import { useCallback, useEffect, useRef, useState } from 'react'
import { getHealth, type HealthData } from '../api/health'

type HealthState =
  | { kind: 'loading' }
  | { kind: 'success'; data: HealthData }
  | { kind: 'error'; message: string }

export default function ServerStatus() {
  const [health, setHealth] = useState<HealthState>({
    kind: 'loading',
  })

  const controllerRef = useRef<AbortController | null>(null)

  const checkHealth = useCallback(async () => {
    controllerRef.current?.abort()

    const controller = new AbortController()
    controllerRef.current = controller

    setHealth({ kind: 'loading' })

    try {
      const result = await getHealth(controller.signal)

      if (!controller.signal.aborted) {
        setHealth({
          kind: 'success',
          data: result.data,
        })
      }
    } catch (error) {
      if (controller.signal.aborted) return

      setHealth({
        kind: 'error',
        message: error instanceof Error ? error.message : 'Lỗi không xác định',
      })
    }
  }, [])

  useEffect(() => {
    void checkHealth()

    return () => {
      controllerRef.current?.abort()
    }
  }, [checkHealth])

  return (
    <section className="server-status">
      <h1>Trạng thái hệ thống</h1>

      {health.kind === 'loading' && (
        <p role="status">Đang kiểm tra kết nối...</p>
      )}

      {health.kind === 'success' && (
        <div>
          <p className="status-success">Backend: Đang phản hồi</p>

          <p
            className={
              health.data.database === 'ok' ? 'status-success' : 'status-error'
            }
          >
            Database:{' '}
            {health.data.database === 'ok' ? 'Đã kết nối' : 'Mất kết nối'}
          </p>

          {health.data.status === 'error' && (
            <p className="status-error" role="alert">
              Hệ thống đang gặp sự cố.
            </p>
          )}
        </div>
      )}

      {health.kind === 'error' && (
        <div role="alert">
          <p className="status-error">Backend: Không thể kiểm tra trạng thái</p>

          <p>Database: Chưa xác định</p>

          <p>Chi tiết: {health.message}</p>
        </div>
      )}

      <button
        type="button"
        onClick={() => void checkHealth()}
        disabled={health.kind === 'loading'}
      >
        {health.kind === 'loading' ? 'Đang kiểm tra...' : 'Kiểm tra lại'}
      </button>
    </section>
  )
}
