import { useEffect, useState, type FormEvent } from 'react'
import { questionsApi } from '../api/questions'
import { questionSetsApi } from '../api/questionSets'
import type { Difficulty, Question, QuestionSet } from '../api/types'

export const MAX_SET_QUESTIONS = 200
const PAGE_SIZE = 20

type QuestionSetFormOptions = {
  subjectId: number | null
  question?: QuestionSet
  onSuccess: () => void
}

export function useQuestionSetForm({
  subjectId,
  question,
  onSuccess,
}: QuestionSetFormOptions) {
  const [title, setTitle] = useState(question?.title ?? '')
  const [availableQuestions, setAvailableQuestions] = useState<Question[]>([])
  const [selected, setSelected] = useState<Question[]>(() =>
    question
      ? [...question.questions].sort((a, b) => a.position - b.position)
      : [],
  )
  const [page, setPage] = useState(1)
  const [topic, setTopic] = useState('')
  const [difficulty, setDifficulty] = useState<Difficulty | ''>('')
  const [total, setTotal] = useState(0)
  const [loadingQuestions, setLoadingQuestions] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [loadError, setLoadError] = useState('')
  const [retry, setRetry] = useState(0)
  const selectedIds = selected.map((item) => item.id)
  const unselected = availableQuestions.filter(
    (item) => !selectedIds.includes(item.id),
  )

  useEffect(() => {
    if (subjectId === null) return
    let active = true
    const timer = setTimeout(
      () => {
        questionsApi
          .getAll(subjectId, {
            page,
            pageSize: PAGE_SIZE,
            sort: '-createdAt',
            topic: topic || undefined,
            difficulty: difficulty || undefined,
          })
          .then(({ data, meta }) => {
            if (!active) return
            const lastPage = Math.max(1, Math.ceil(meta.total / PAGE_SIZE))
            if (page > lastPage) {
              setPage(lastPage)
              return
            }
            setLoadError('')
            setAvailableQuestions(data)
            setTotal(meta.total)
            setLoadingQuestions(false)
          })
          .catch((err: unknown) => {
            if (!active) return
            setLoadError(
              err instanceof Error
                ? err.message
                : 'Không thể tải ngân hàng câu hỏi.',
            )
            setLoadingQuestions(false)
          })
      },
      topic ? 350 : 0,
    )

    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [subjectId, page, topic, difficulty, retry])

  function changePage(next: number) {
    setLoadingQuestions(true)
    setPage(next)
  }

  function filter(nextTopic: string, nextDifficulty: Difficulty | '') {
    if (nextTopic === topic && nextDifficulty === difficulty) return
    setTopic(nextTopic)
    setDifficulty(nextDifficulty)
    changePage(1)
  }

  function resetSelection() {
    setSelected([])
    setAvailableQuestions([])
    setTotal(0)
    setTopic('')
    setDifficulty('')
    setLoadError('')
    setError('')
    changePage(1)
  }

  function reload() {
    setLoadingQuestions(true)
    setRetry((n) => n + 1)
  }

  function toggleQuestion(item: Question) {
    setError('')
    setSelected((current) => {
      if (current.some((q) => q.id === item.id)) {
        return current.filter((q) => q.id !== item.id)
      }
      if (current.length >= MAX_SET_QUESTIONS) return current
      return [...current, item]
    })
  }

  function togglePage() {
    if (selected.length + unselected.length > MAX_SET_QUESTIONS) return
    setError('')
    if (unselected.length) {
      setSelected([...selected, ...unselected])
      return
    }
    const pageIds = new Set(availableQuestions.map((item) => item.id))
    setSelected(selected.filter((item) => !pageIds.has(item.id)))
  }

  function moveQuestion(index: number, direction: -1 | 1) {
    setSelected((current) => {
      const nextIndex = index + direction
      if (nextIndex < 0 || nextIndex >= current.length) return current
      const next = [...current]
      ;[next[index], next[nextIndex]] = [next[nextIndex], next[index]]
      return next
    })
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (subjectId === null || loading) return

    if (!title.trim() || title.trim().length > 200) {
      setError(
        !title.trim()
          ? 'Vui lòng nhập tên đề kiểm tra.'
          : 'Tên đề không được vượt quá 200 ký tự.',
      )
      event.currentTarget
        .querySelector<HTMLInputElement>('#question-set-title')
        ?.focus()
      return
    }
    if (selectedIds.length < 1 || selectedIds.length > MAX_SET_QUESTIONS) {
      setError('Vui lòng chọn từ 1 đến 200 câu hỏi.')
      return
    }

    setLoading(true)
    setError('')
    try {
      const data = { title: title.trim(), questionIds: selectedIds }
      if (question) {
        await questionSetsApi.update(question.id, data)
      } else {
        await questionSetsApi.create(subjectId, data)
      }
      onSuccess()
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Không thể lưu đề kiểm tra.',
      )
    } finally {
      setLoading(false)
    }
  }

  return {
    title,
    changeTitle(value: string) {
      setTitle(value)
      setError('')
    },
    availableQuestions,
    selected,
    selectedIds,
    remaining: unselected.length,
    toggleQuestion,
    togglePage,
    moveQuestion,
    resetSelection,
    page,
    pageSize: PAGE_SIZE,
    total,
    changePage,
    topic,
    difficulty,
    filter,
    loadingQuestions,
    loadError,
    reload,
    loading,
    error,
    handleSubmit,
  }
}
