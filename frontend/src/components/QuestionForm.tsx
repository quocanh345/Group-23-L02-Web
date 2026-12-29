import { useRef, useState, type SubmitEvent } from 'react'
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
  const form = useRef<HTMLFormElement>(null)
  function focusInvalid() {
    requestAnimationFrame(() =>
      form.current
        ?.querySelector<HTMLElement>('[aria-invalid="true"]')
        ?.focus(),
    )
  }
  function clearError(field: string) {
    setSuccess('')
    setError('')
    setFieldErrors((previous) => ({ ...previous, [field]: '' }))
  }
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
    clearError(`options.${index}.content`)
    setAnswers((current) =>
      current.map((answer, i) =>
        i === index ? { ...answer, content: value } : answer,
      ),
    )
  }

  function selectCorrectAnswer(index: number) {
    clearError('options')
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
    setFieldErrors({})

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
    if (!validateForm()) {
      focusInvalid()
      return
    }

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
        requestAnimationFrame(() =>
          form.current?.querySelector('textarea')?.focus(),
        )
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
        focusInvalid()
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
    <form
      ref={form}
      aria-busy={loading}
      className="question-form"
      onSubmit={handleSubmit}
      noValidate
    >
      {draftQuestion && <h2>Chỉnh sửa câu hỏi nháp</h2>}

      <div>
        <label htmlFor="question-content">Nội dung câu hỏi *</label>
        <textarea
          id="question-content"
          className="ui-input"
          disabled={loading}
          aria-invalid={!!fieldErrors.content}
          aria-describedby={
            fieldErrors.content ? 'question-content-error' : undefined
          }
          value={content}
          onChange={(event) => {
            setContent(event.target.value)
            clearError('content')
          }}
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
          <p id="question-content-error" className="field-error" role="alert">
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
          className="ui-input"
          disabled={loading}
          aria-invalid={!!fieldErrors.topic}
          aria-describedby={
            fieldErrors.topic ? 'question-topic-error' : undefined
          }
          value={topic}
          onChange={(event) => {
            setTopic(event.target.value)
            clearError('topic')
          }}
          maxLength={100}
        />
        {fieldErrors.topic && (
          <p id="question-topic-error" className="field-error" role="alert">
            {fieldErrors.topic}
          </p>
        )}
      </div>

      <div>
        <label htmlFor="question-difficulty">Độ khó</label>
        <select
          id="question-difficulty"
          className="ui-input"
          disabled={loading}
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
          className="ui-input"
          disabled={loading}
          aria-invalid={!!fieldErrors.explanation}
          aria-describedby={
            fieldErrors.explanation ? 'question-explanation-error' : undefined
          }
          value={explanation}
          onChange={(event) => {
            setExplanation(event.target.value)
            clearError('explanation')
          }}
          maxLength={5000}
          rows={3}
        />
        {fieldErrors.explanation && (
          <p
            id="question-explanation-error"
            className="field-error"
            role="alert"
          >
            {fieldErrors.explanation}
          </p>
        )}
      </div>

      <div className="question-form-options">
        <h3>Danh sách đáp án</h3>
        <p>Nhập 2–6 đáp án và chọn một đáp án đúng.</p>

        {answers.map((answer, index) => (
          <div className="question-form-option" key={index}>
            <input
              type="radio"
              name="correct-answer"
              disabled={loading}
              aria-invalid={!!fieldErrors.options}
              aria-describedby={
                fieldErrors.options ? 'question-options-error' : undefined
              }
              checked={answer.isCorrect}
              onChange={() => selectCorrectAnswer(index)}
              aria-label={`Chọn đáp án ${index + 1} là đúng`}
            />

            <input
              type="text"
              value={answer.content}
              className="ui-input"
              disabled={loading}
              aria-label={`Đáp án ${String.fromCharCode(65 + index)}`}
              aria-invalid={!!fieldErrors[`options.${index}.content`]}
              aria-describedby={
                fieldErrors[`options.${index}.content`]
                  ? `answer-${index}-error`
                  : undefined
              }
              onChange={(event) => updateAnswer(index, event.target.value)}
              placeholder={`Đáp án ${String.fromCharCode(65 + index)}`}
              maxLength={1000}
              required
            />

            {fieldErrors[`options.${index}.content`] && (
              <p
                id={`answer-${index}-error`}
                className="field-error"
                role="alert"
              >
                {fieldErrors[`options.${index}.content`]}
              </p>
            )}

            <button
              type="button"
              onClick={() => removeAnswer(index)}
              disabled={loading || answers.length <= 2}
              aria-label={`Xóa đáp án ${String.fromCharCode(65 + index)}`}
            >
              Xóa
            </button>
          </div>
        ))}

        {fieldErrors.options && (
          <p id="question-options-error" className="field-error" role="alert">
            {fieldErrors.options}
          </p>
        )}

        <button
          type="button"
          onClick={addAnswer}
          disabled={loading || answers.length >= 6}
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
        <button type="button" onClick={onCancel} disabled={loading}>
          {success ? 'Xong' : 'Hủy'}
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
