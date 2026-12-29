import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { questionSetsApi } from '../api/questionSets'
import type { QuestionSet } from '../api/types'
import QuestionImages from '../components/QuestionImages'
import AiSolveBatchPanel from '../components/AiSolveBatchPanel'

export default function QuestionSetDetailPage() {
  const { setId } = useParams<{ setId: string }>()
  const id = Number(setId)

  const [set, setSet] = useState<QuestionSet | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!Number.isSafeInteger(id) || id <= 0) return

    let active = true

    questionSetsApi
      .getById(id)
      .then((response) => {
        if (!active) return

        setSet(response.data)
        setError('')
        setLoading(false)
      })
      .catch((err: unknown) => {
        if (!active) return

        setError(
          err instanceof Error
            ? err.message
            : 'Không thể tải chi tiết đề kiểm tra.',
        )
        setLoading(false)
      })

    return () => {
      active = false
    }
  }, [id])

  if (!Number.isSafeInteger(id) || id <= 0) {
    return <p role="alert">Mã đề kiểm tra không hợp lệ.</p>
  }

  if (loading) {
    return <p role="status">Đang tải chi tiết đề kiểm tra...</p>
  }

  if (error) {
    return <p role="alert">{error}</p>
  }

  if (!set) {
    return <p>Không tìm thấy đề kiểm tra.</p>
  }

  const questions = [...set.questions].sort((a, b) => a.position - b.position)

  return (
    <section className="subjects-page question-set-detail-page">
      <Link
        className="subject-back-link"
        to={`/subjects/${set.subjectId}/question-sets`}
      >
        ← Quay lại danh sách đề
      </Link>

      <header className="question-set-detail-heading">
        <h1>{set.title}</h1>

        <p>
          Loại đề:{' '}
          {set.type === 'manual'
            ? 'Thủ công'
            : set.type === 'ai'
              ? 'AI'
              : 'Ôn tập'}
        </p>

        <p>Số câu hỏi: {set.questionCount}</p>
      </header>

      <AiSolveBatchPanel
        key={set.id}
        setId={set.id}
        questions={questions}
        onExplanationSaved={(questionId, explanation) => {
          setSet((current) => {
            if (!current) return current

            return {
              ...current,
              questions: current.questions.map((question) =>
                question.id === questionId
                  ? { ...question, explanation }
                  : question,
              ),
            }
          })
        }}

        onQuestionUpdated={(updatedQuestion) => {
          setSet((current) => {
            if (!current) return current

            return {
              ...current,
              questions: current.questions.map((question) =>
                question.id === updatedQuestion.id
                  ? {
                      ...updatedQuestion,
                      position: question.position,
                    }
                  : question,
              ),
            }
          })
        }}
      />

      <div className="question-set-detail-list">
        {questions.map((question, index) => (
          <article className="question-set-detail-card" key={question.id}>
            <h2>
              Câu {index + 1}: {question.content}
            </h2>

            <p>
              Độ khó:{' '}
              {question.difficulty === 'easy'
                ? 'Dễ'
                : question.difficulty === 'medium'
                  ? 'Trung bình'
                  : 'Khó'}
            </p>

            {question.topic && <p>Chủ đề: {question.topic}</p>}

            <QuestionImages
              images={question.images}
              questionLabel={`câu ${index + 1}`}
            />

            <ul>
              {[...question.options]
                .sort((a, b) => a.position - b.position)
                .map((option, optionIndex) => (
                  <li
                    key={option.id}
                    className={
                      option.isCorrect ? 'question-set-correct-option' : ''
                    }
                  >
                    <span>
                      {String.fromCharCode(65 + optionIndex)}. {option.content}
                    </span>

                    {option.isCorrect && <strong> ✓ Đáp án đúng</strong>}
                  </li>
                ))}
            </ul>

            {question.explanation && (
              <p className="question-set-explanation">
                <strong>Giải thích:</strong> {question.explanation}
              </p>
            )}
          </article>
        ))}
      </div>
    </section>
  )
}
