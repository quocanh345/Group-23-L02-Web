import { useState, type SubmitEvent } from 'react'
import type { Question, Difficulty } from '../api/types'
import { questionsApi } from '../api/questions'
import { ApiError } from '../api/client'
import type { QuestionInput } from '../api/types'
import QuestionImages from './QuestionImages'
interface QuestionFormProps {
  subjectId: number
  question?: Question | null
  draftQuestion?: QuestionInput | null
  onSaveDraft?: (data: QuestionInput) => void
  onSuccess: () => void
  onCancel: () => void
}

interface AnswerInput {
  content: string
  isCorrect: boolean
}

const initialAnswers: AnswerInput[] = [
  { content: '', isCorrect: true },
  { content: '', isCorrect: false },
  { content: '', isCorrect: false },
  { content: '', isCorrect: false },
]

export default function QuestionForm({
  subjectId,
  question,
  draftQuestion,
  onSaveDraft,
  onSuccess,
  onCancel,
}: QuestionFormProps) {
  const initialQuestion = draftQuestion ?? question
  const [content, setContent] = useState(initialQuestion?.content ?? '')
  const [explanation, setExplanation] = useState(
    initialQuestion?.explanation ?? '',
  )
  const [topic, setTopic] = useState(initialQuestion?.topic ?? '')
  const [difficulty, setDifficulty] = useState<Difficulty>(
    initialQuestion?.difficulty ?? 'medium',
  )

  const [answers, setAnswers] = useState<AnswerInput[]>(() => {
    if (draftQuestion) {
      return draftQuestion.options.map((option) => ({
        content: option.content,
        isCorrect: option.isCorrect,
      }))
    }

    if (question) {
      return [...question.options]
        .sort((a, b) => a.position - b.position)
        .map((option) => ({
          content: option.content,
          isCorrect: option.isCorrect,
        }))
    }

    return initialAnswers.map((answer) => ({ ...answer }))
  })

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  const isEditing = Boolean(question || draftQuestion)

  function updateAnswer(index: number, value: string) {
    setAnswers((current) =>
      current.map((answer, i) =>
        i === index ? { ...answer, content: value } : answer,
      ),
    )
  }

  function selectCorrectAnswer(index: number) {
    setAnswers((current) =>
      current.map((answer, i) => ({
        ...answer,
        isCorrect: i === index,
      })),
    )
  }

  function addAnswer() {
    if (answers.length >= 6) return

    setAnswers((current) => [...current, { content: '', isCorrect: false }])
  }

  function removeAnswer(index: number) {
    if (answers.length <= 2) return

    setAnswers((current) => {
      const next = current.filter((_, i) => i !== index)

      if (!draftQuestion && !next.some((answer) => answer.isCorrect)) {
        next[0] = { ...next[0], isCorrect: true }
      }

      return next
    })
  }

  function validateForm(): boolean {
    const errors: Record<string, string> = {}

    if (!content.trim()) {
      errors.content = 'Vui lòng nhập nội dung câu hỏi.'
    } else if (content.trim().length > 5000) {
      errors.content = 'Nội dung tối đa 5000 ký tự.'
    }

    if (explanation.length > 5000) {
      errors.explanation = 'Giải thích tối đa 5000 ký tự.'
    }

    if (topic.trim().length > 100) {
      errors.topic = 'Chủ đề tối đa 100 ký tự.'
    }

    if (answers.length < 2 || answers.length > 6) {
      errors.options = 'Câu hỏi phải có từ 2 đến 6 đáp án.'
    }

    answers.forEach((answer, index) => {
      if (!answer.content.trim()) {
        errors[`options.${index}.content`] =
          `Vui lòng nhập nội dung đáp án ${index + 1}.`
      } else if (answer.content.trim().length > 1000) {
        errors[`options.${index}.content`] =
          'Nội dung đáp án tối đa 1000 ký tự.'
      }
    })

    if (answers.filter((answer) => answer.isCorrect).length !== 1) {
      errors.options = 'Phải chọn chính xác một đáp án đúng.'
    }

    setFieldErrors(errors)

    return Object.keys(errors).length === 0
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()

    if (loading) return
    setError('')
    setSuccess('')
    if (!validateForm()) return

    const data: QuestionInput = {
      content: content.trim(),
      explanation: explanation.trim() || null,
      topic: topic.trim() || null,
      difficulty,
      options: answers.map((answer) => ({
        content: answer.content.trim(),
        isCorrect: answer.isCorrect,
      })),
    }

    if (onSaveDraft) {
      onSaveDraft(data)
      return
    }

    setLoading(true)

    try {
      if (question) {
        await questionsApi.update(question.id, data)
      } else {
        await questionsApi.create(subjectId, data)

        setContent('')
        setExplanation('')
        setDifficulty('medium')
        setAnswers(initialAnswers.map((answer) => ({ ...answer })))
        setFieldErrors({})
        setSuccess('Đã thêm câu hỏi thành công! Bạn có thể nhập câu tiếp theo.')
      }

      onSuccess()
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message)

        const errors: Record<string, string> = {}

        for (const detail of err.details) {
          const field = detail.field.replace(/\[(\d+)\]/g, '.$1')
          errors[field] = detail.message
        }

        setFieldErrors(errors)
      } else {
        setError(
          err instanceof Error
            ? err.message
            : 'Không thể lưu câu hỏi. Vui lòng thử lại.',
        )
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <form className="question-form" onSubmit={handleSubmit} noValidate>
      <h2>{isEditing ? 'Chỉnh sửa câu hỏi' : 'Thêm câu hỏi mới'}</h2>

      <div>
        <label htmlFor="question-content">Nội dung câu hỏi *</label>
        <textarea
          id="question-content"
          value={content}
          onChange={(event) => setContent(event.target.value)}
          maxLength={5000}
          rows={3}
          required
        />
        {success && (
          <p role="status" className="status-success">
            {success}
          </p>
        )}
        {fieldErrors.content && (
          <p className="field-error" role="alert">
            {fieldErrors.content}
          </p>
        )}
      </div>

      {!draftQuestion && question?.images && question.images.length > 0 && (
        <div className="question-form-existing-images">
          <p className="question-form-existing-images-note">
            Hình minh họa hiện có ({question.images.length} ảnh — sẽ được giữ
            nguyên khi lưu thay đổi):
          </p>
          <QuestionImages
            images={question.images}
            questionLabel={`câu hỏi #${question.id}`}
          />
        </div>
      )}

      <div>
        <label htmlFor="question-topic">Chủ đề</label>
        <input
          id="question-topic"
          value={topic}
          onChange={(event) => setTopic(event.target.value)}
          maxLength={100}
        />
        {fieldErrors.topic && (
          <p className="field-error" role="alert">
            {fieldErrors.topic}
          </p>
        )}
      </div>

      <div>
        <label htmlFor="question-difficulty">Độ khó</label>
        <select
          id="question-difficulty"
          value={difficulty}
          onChange={(event) => setDifficulty(event.target.value as Difficulty)}
        >
          <option value="easy">Dễ</option>
          <option value="medium">Trung bình</option>
          <option value="hard">Khó</option>
        </select>
      </div>

      <div>
        <label htmlFor="question-explanation">Giải thích</label>
        <textarea
          id="question-explanation"
          value={explanation}
          onChange={(event) => setExplanation(event.target.value)}
          maxLength={5000}
          rows={3}
        />
        {fieldErrors.explanation && (
          <p className="field-error" role="alert">
            {fieldErrors.explanation}
          </p>
        )}
      </div>

      <div className="question-form-options">
        <h3>Danh sách đáp án</h3>
        <p>Chọn chính xác một đáp án đúng (2–6 đáp án).</p>

        {answers.map((answer, index) => (
          <div className="question-form-option" key={index}>
            <input
              type="radio"
              name="correct-answer"
              checked={answer.isCorrect}
              onChange={() => selectCorrectAnswer(index)}
              aria-label={`Chọn đáp án ${index + 1} là đúng`}
            />

            <input
              type="text"
              value={answer.content}
              onChange={(event) => updateAnswer(index, event.target.value)}
              placeholder={`Đáp án ${String.fromCharCode(65 + index)}`}
              maxLength={1000}
              required
            />

            {fieldErrors[`options.${index}.content`] && (
              <p className="field-error" role="alert">
                {fieldErrors[`options.${index}.content`]}
              </p>
            )}

            <button
              type="button"
              onClick={() => removeAnswer(index)}
              disabled={answers.length <= 2}
            >
              Xóa
            </button>
          </div>
        ))}

        {fieldErrors.options && (
          <p className="field-error" role="alert">
            {fieldErrors.options}
          </p>
        )}

        <button
          type="button"
          onClick={addAnswer}
          disabled={answers.length >= 6}
        >
          + Thêm đáp án
        </button>
      </div>

      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}

      <div className="question-form-actions">
        <button type="button" onClick={onCancel}>
          Hủy
        </button>

        <button type="submit" disabled={loading}>
          {loading
            ? 'Đang lưu...'
            : onSaveDraft
              ? 'Lưu bản nháp'
              : isEditing
                ? 'Lưu thay đổi'
                : 'Tạo câu hỏi'}
        </button>
      </div>
    </form>
  )
}
