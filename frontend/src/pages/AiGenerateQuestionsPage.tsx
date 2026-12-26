import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { aiApi, type AiGeneratedQuestion } from '../api/ai'
import { ApiError } from '../api/client'
import { questionsApi } from '../api/questions'
import { subjectsApi } from '../api/subjects'
import type { AiQuota, Difficulty, Subject } from '../api/types'
import QuestionForm from '../components/QuestionForm'

function isValidQuestion(question: AiGeneratedQuestion): boolean {
  const correctCount = question.options.filter(
    (option) => option.isCorrect,
  ).length

  return (
    question.content.trim().length >= 1 &&
    question.content.trim().length <= 5000 &&
    (question.topic?.length ?? 0) <= 100 &&
    (question.explanation?.length ?? 0) <= 5000 &&
    question.options.length >= 2 &&
    question.options.length <= 6 &&
    question.options.every(
      (option) =>
        option.content.trim().length >= 1 &&
        option.content.trim().length <= 1000,
    ) &&
    correctCount === 1
  )
}

function getAiError(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case 'AI_QUOTA_EXCEEDED':
        return 'Bạn đã hết lượt sử dụng AI.'
      case 'AI_PROVIDER_ERROR':
        return 'AI đang gặp lỗi. Vui lòng thử lại sau.'
      case 'VALIDATION_ERROR':
        return 'Dữ liệu không hợp lệ. Vui lòng kiểm tra lại.'
      default:
        return error.message
    }
  }

  return 'Không thể xử lý yêu cầu. Vui lòng thử lại.'
}

export default function AiGenerateQuestionsPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()

  const initialSubjectId = Number(searchParams.get('subjectId'))

  const [subjects, setSubjects] = useState<Subject[]>([])
  const [subjectId, setSubjectId] = useState(
    Number.isInteger(initialSubjectId) && initialSubjectId > 0
      ? initialSubjectId
      : 0,
  )

  const [text, setText] = useState('')
  const [count, setCount] = useState(5)
  const [difficulty, setDifficulty] = useState<Difficulty | ''>('')
  const [topic, setTopic] = useState('')
  const [drafts, setDrafts] = useState<AiGeneratedQuestion[]>([])
  const [generationResult, setGenerationResult] = useState<{
    requested: number
    received: number
  } | null>(null)
  const [editingIndex, setEditingIndex] = useState<number | null>(null)

  const [quota, setQuota] = useState<AiQuota | null>(null)
  const [loadingSubjects, setLoadingSubjects] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [saveError, setSaveError] = useState('')

  useEffect(() => {
    let active = true

    subjectsApi
      .getAll({ page: 1, pageSize: 100, sort: 'name' })
      .then((response) => {
        if (active) setSubjects(response.data)
      })
      .catch(() => {
        if (active) {
          setError('Không thể tải danh sách môn học.')
        }
      })
      .finally(() => {
        if (active) setLoadingSubjects(false)
      })

    aiApi
      .getQuota()
      .then((response) => {
        if (active) setQuota(response.data)
      })
      .catch(() => {
        // API sinh câu hỏi vẫn tự kiểm tra quota ở backend.
      })

    return () => {
      active = false
    }
  }, [])

  const canSave =
    !generating &&
    !saving &&
    editingIndex === null &&
    subjects.some((subject) => subject.id === subjectId) &&
    drafts.length > 0 &&
    drafts.every(isValidQuestion)

  async function handleGenerate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (generating || saving) return

    if (text.trim().length < 100 || text.length > 20000) {
      setError('Tài liệu phải có từ 100 đến 20.000 ký tự.')
      return
    }

    if (!Number.isInteger(count) || count < 1 || count > 20) {
      setError('Số câu hỏi phải từ 1 đến 20.')
      return
    }

    if (topic.trim().length > 100) {
      setError('Chủ đề không được vượt quá 100 ký tự.')
      return
    }

    if (quota?.remaining === 0) {
      setError('Bạn đã hết lượt sử dụng AI.')
      return
    }

    const sourceText = text

    setGenerating(true)
    setError('')
    setSaveError('')

    try {
      const response = await aiApi.generateQuestions({
        text: sourceText,
        count,
        ...(difficulty ? { difficulty } : {}),
        ...(topic.trim() ? { topic: topic.trim() } : {}),
      })

      setDrafts(response.data.questions)
      setGenerationResult({
        requested: count,
        received: response.data.questions.length,
      })
      setQuota(response.data.quota)
      setEditingIndex(null)
    } catch (err) {
      setError(getAiError(err))
    } finally {
      setGenerating(false)
    }
  }

  function handleSaveDraft(index: number, updated: AiGeneratedQuestion) {
    setDrafts((current) =>
      current.map((question, i) =>
        i === index
          ? {
              ...updated,
              sourceExcerpt: question.sourceExcerpt,
            }
          : question,
      ),
    )
    setEditingIndex(null)
  }

  function handleDeleteDraft(index: number) {
    setDrafts((current) => current.filter((_, i) => i !== index))
    setEditingIndex(null)
  }

  async function handleBulkSave() {
    if (!canSave) return

    setSaving(true)
    setSaveError('')

    try {
      await questionsApi.bulkCreate(
        subjectId,
        drafts.map((question) => {
          const { sourceExcerpt, ...questionData } = question

          return {
            ...questionData,
            source: 'ai' as const,
            ...(sourceExcerpt != null ? { sourceExcerpt } : {}),
          }
        }),
      )

      navigate(`/subjects/${subjectId}/questions`)
    } catch (err) {
      setSaveError(getAiError(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="subjects-page ai-review-page">
      <header className="subjects-heading">
        <div>
          <h1>Tạo đề tự động</h1>
          <p>Sinh câu hỏi trắc nghiệm từ nội dung tài liệu học tập.</p>
        </div>
      </header>

      <div className="ai-review-card ai-generate-card">
        <h2>Tạo câu hỏi từ tài liệu</h2>
        <p>
          Dán tài liệu, chọn số câu hỏi và xem trước kết quả trước khi lưu vào
          Ngân hàng câu hỏi.
        </p>

        {quota && (
          <p className="ai-review-note" role="status">
            Lượt AI còn lại hôm nay: <strong>{quota.remaining}</strong> /{' '}
            {quota.limit}
          </p>
        )}

        <form onSubmit={(event) => void handleGenerate(event)}>
          <div className="ai-review-field">
            <label htmlFor="ai-document-subject">Môn học *</label>
            <select
              id="ai-document-subject"
              value={subjectId || ''}
              disabled={loadingSubjects || generating || saving}
              onChange={(event) => setSubjectId(Number(event.target.value))}
              required
            >
              <option value="">Chọn môn học</option>
              {subjects.map((subject) => (
                <option key={subject.id} value={subject.id}>
                  {subject.name}
                </option>
              ))}
            </select>
          </div>

          <div className="ai-review-field">
            <label htmlFor="ai-document-text">Nội dung tài liệu *</label>
            <textarea
              id="ai-document-text"
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="Dán nội dung tài liệu học tập tại đây..."
              rows={10}
              maxLength={20000}
              disabled={generating || saving}
              required
            />
            <span className="ai-generate-counter">
              {text.length.toLocaleString('vi-VN')} / 20.000 ký tự
            </span>
          </div>

          <div className="ai-review-grid">
            <div className="ai-review-field">
              <label htmlFor="ai-document-count">Số câu hỏi (1–20)</label>
              <input
                id="ai-document-count"
                type="number"
                min={1}
                max={20}
                step={1}
                value={Number.isNaN(count) ? '' : count}
                onChange={(event) => setCount(event.target.valueAsNumber)}
                disabled={generating || saving}
                required
              />
            </div>

            <div className="ai-review-field">
              <label htmlFor="ai-document-difficulty">Độ khó</label>
              <select
                id="ai-document-difficulty"
                value={difficulty}
                onChange={(event) =>
                  setDifficulty(event.target.value as Difficulty | '')
                }
                disabled={generating || saving}
              >
                <option value="">AI tự chọn</option>
                <option value="easy">Dễ</option>
                <option value="medium">Trung bình</option>
                <option value="hard">Khó</option>
              </select>
            </div>
          </div>

          {/* Hướng dẫn nằm ngoài ai-review-grid */}
          <p className="ai-generate-hint">
            Lưu ý: AI có thể tạo ít câu hơn yêu cầu nếu tài liệu chưa đủ thông
            tin hoặc câu hỏi không hợp lệ.
          </p>

          {/* Giữ nguyên phần Chủ đề */}
          <div className="ai-review-field">
            <label htmlFor="ai-document-topic">Chủ đề (không bắt buộc)</label>
            <input
              id="ai-document-topic"
              value={topic}
              onChange={(event) => setTopic(event.target.value)}
              maxLength={100}
              placeholder="Ví dụ: Tầng giao vận"
              disabled={generating || saving}
            />
          </div>

          {error && (
            <p className="status-error" role="alert">
              {error}
            </p>
          )}

          {generating && (
            <p className="ai-generate-loading" role="status">
              Đang tạo câu hỏi bằng AI. Quá trình này có thể kéo dài tối đa 60
              giây...
            </p>
          )}

          <div className="ai-review-actions">
            <button
              type="submit"
              className="ai-review-submit"
              disabled={
                generating ||
                saving ||
                loadingSubjects ||
                !subjectId ||
                text.trim().length < 100 ||
                text.length > 20000 ||
                !Number.isInteger(count) ||
                count < 1 ||
                count > 20
              }
            >
              {generating ? 'Đang tạo câu hỏi...' : 'Sinh câu hỏi'}
            </button>
          </div>
        </form>
      </div>

      {drafts.length > 0 && (
        <div className="ai-review-card ai-generate-preview">
          <h2>Câu hỏi đã tạo ({drafts.length})</h2>
          <p>Xem và chỉnh sửa các câu hỏi trước khi lưu.</p>

          {generationResult && (
            <p className="ai-generate-result-note" role="status">
              {generationResult.received === generationResult.requested
                ? `AI đã tạo đủ ${generationResult.received}/${generationResult.requested} câu hỏi hợp lệ.`
                : `AI đã tạo ${generationResult.received}/${generationResult.requested} câu hỏi hợp lệ. Một số câu có thể không đáp ứng yêu cầu hoặc nội dung tài liệu chưa đủ.`}
              {drafts.length !== generationResult.received &&
                ` Hiện còn ${drafts.length} câu trong bản nháp.`}
            </p>
          )}

          {drafts.map((question, index) => (
            <article key={index} className="question-import-item">
              <h3>
                Câu {index + 1}: {question.content}
              </h3>

              <ul>
                {question.options.map((option, optionIndex) => (
                  <li key={optionIndex}>
                    {String.fromCharCode(65 + optionIndex)}. {option.content}
                    {option.isCorrect && ' ✓'}
                  </li>
                ))}
              </ul>

              {question.explanation && (
                <p>
                  <strong>Giải thích:</strong> {question.explanation}
                </p>
              )}

              {question.sourceExcerpt && (
                <blockquote className="ai-generate-excerpt">
                  <strong>Trích dẫn từ tài liệu:</strong>{' '}
                  {question.sourceExcerpt}
                </blockquote>
              )}

              {!isValidQuestion(question) && (
                <p className="status-error" role="alert">
                  Câu hỏi chưa hợp lệ. Vui lòng chỉnh sửa trước khi lưu.
                </p>
              )}

              <div className="question-import-item-actions">
                <button
                  type="button"
                  disabled={generating || saving}
                  onClick={() =>
                    setEditingIndex(editingIndex === index ? null : index)
                  }
                >
                  {editingIndex === index ? 'Đóng chỉnh sửa' : 'Chỉnh sửa'}
                </button>

                <button
                  type="button"
                  className="question-import-delete-button"
                  disabled={generating || saving}
                  onClick={() => handleDeleteDraft(index)}
                >
                  Xóa câu
                </button>
              </div>

              {editingIndex === index && (
                <QuestionForm
                  key={index}
                  subjectId={subjectId}
                  draftQuestion={question}
                  onSaveDraft={(updated) => handleSaveDraft(index, updated)}
                  onSuccess={() => {}}
                  onCancel={() => setEditingIndex(null)}
                />
              )}
            </article>
          ))}

          {saveError && (
            <p className="status-error" role="alert">
              {saveError}
            </p>
          )}

          <div className="ai-review-actions">
            <button
              type="button"
              className="ai-review-submit"
              disabled={!canSave}
              onClick={() => void handleBulkSave()}
            >
              {saving
                ? 'Đang lưu...'
                : `Lưu ${drafts.length} câu hỏi vào ngân hàng`}
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
