import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { attemptsApi } from '../api/attempts'
import type { AttemptDetails } from '../api/types'
import PracticeAttemptPage from './PracticeAttemptPage'
import ExamAttemptPage from './ExamAttemptPage'

type AttemptLoadState = {
  id: number
  attempt: AttemptDetails | null
  error: string
}

export default function AttemptPage() {
  const { id } = useParams<{ id: string }>()

  const validId =
    !!id && /^[1-9]\d*$/.test(id) && Number.isSafeInteger(Number(id))

  const attemptId = validId ? Number(id) : null

  const [result, setResult] = useState<AttemptLoadState | null>(null)

  useEffect(() => {
    if (attemptId === null) return

    let active = true

    attemptsApi
      .getById(attemptId)
      .then((response) => {
        if (!active) return

        setResult({
          id: attemptId,
          attempt: response.data,
          error: '',
        })
      })
      .catch((err: unknown) => {
        if (!active) return

        setResult({
          id: attemptId,
          attempt: null,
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

  if (!result || result.id !== attemptId) {
    return <p role="status">Đang tải lượt làm bài...</p>
  }

  if (result.error) {
    return <p role="alert">{result.error}</p>
  }

  const attempt = result.attempt

  if (!attempt) {
    return <p role="alert">Không tìm thấy lượt làm bài.</p>
  }

  if (attempt.mode === 'practice') {
    return <PracticeAttemptPage key={attempt.id} initialAttempt={attempt} />
  }

  if (attempt.mode === 'exam') {
    return <ExamAttemptPage key={attempt.id} initialAttempt={attempt} />
  }

  return <p role="alert">Chế độ làm bài không hợp lệ.</p>
}
