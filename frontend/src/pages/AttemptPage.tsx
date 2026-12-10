import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { attemptsApi } from '../api/attempts'
import type { AttemptMode } from '../api/types'
import PracticeAttemptPage from './PracticeAttemptPage'
import AttemptPendingPage from './AttemptPendingPage'

type AttemptModeState = {
  id: number
  mode: AttemptMode | null
  error: string
}

export default function AttemptPage() {
  const { id } = useParams<{ id: string }>()

  const validId =
    !!id && /^[1-9]\d*$/.test(id) && Number.isSafeInteger(Number(id))

  const attemptId = validId ? Number(id) : null

  const [result, setResult] = useState<AttemptModeState | null>(null)

  useEffect(() => {
    if (attemptId === null) return

    let active = true

    attemptsApi
      .getById(attemptId)
      .then((response) => {
        if (!active) return

        setResult({
          id: attemptId,
          mode: response.data.mode,
          error: '',
        })
      })
      .catch((err: unknown) => {
        if (!active) return

        setResult({
          id: attemptId,
          mode: null,
          error:
            err instanceof Error ? err.message : 'Không thể tải lượt làm bài.',
        })
      })

    return () => {
      active = false
    }
  }, [attemptId])

  if (attemptId === null) {
    return <p role="alert">Mã lượt làm bài không hợp lệ.</p>
  }

  // Khi ID thay đổi, không hiển thị dữ liệu của lượt làm bài trước.
  if (!result || result.id !== attemptId) {
    return <p role="status">Đang tải lượt làm bài...</p>
  }

  if (result.error) {
    return <p role="alert">{result.error}</p>
  }

  if (result.mode === 'practice') {
    return <PracticeAttemptPage />
  }

  if (result.mode === 'exam') {
    return <AttemptPendingPage />
  }

  return <p role="alert">Không tìm thấy lượt làm bài.</p>
}
