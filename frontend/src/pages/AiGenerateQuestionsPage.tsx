import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import {
  CircleCheck,
  Eye,
  FileText,
  LoaderCircle,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { aiApi, type AiGeneratedQuestion } from '../api/ai'
import { ApiError } from '../api/client'
import { questionsApi } from '../api/questions'
import { subjectsApi } from '../api/subjects'
import type { Difficulty } from '../api/types'
import PdfPageCompareDialog from '../components/PdfPageCompareDialog'
import PdfTextInput from '../components/PdfTextInput'
import QuestionForm from '../components/QuestionForm'
import { useAiQuota } from '../context/ai-quota'
import { useBlockData } from '../hooks/useBlockData'
import { useConfirmation } from '../hooks/useConfirmation'
import {
  createPdfPreviewSource,
  type PdfPreviewSource,
} from '../lib/pdf/pdf.preview'
import type { PdfPageResult, PdfTextResult } from '../lib/pdf/pdf.types'

import './AiGenerateQuestionsPage.css'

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

const MIN_TEXT = 100
const MAX_TEXT = 20000
const COUNT_PRESETS = [5, 10, 15, 20]

async function getSubjects() {
  const { data } = await subjectsApi.getAll({
    page: 1,
    pageSize: 100,
    sort: 'name',
  })
  return data
}

export default function AiGenerateQuestionsPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { ask, confirmation } = useConfirmation()

  const initialSubjectId = Number(searchParams.get('subjectId'))

  const subjects = useBlockData(getSubjects)
  const resultHeading = useRef<HTMLHeadingElement>(null)
  const textInput = useRef<HTMLTextAreaElement>(null)
  const [subjectId, setSubjectId] = useState(
    Number.isInteger(initialSubjectId) && initialSubjectId > 0
      ? initialSubjectId
      : 0,
  )
  const [text, setText] = useState('')
  const [pdf, setPdf] = useState<{
    source: PdfPreviewSource
    pages: PdfPageResult[]
  } | null>(null)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [documentKey, setDocumentKey] = useState(0)
  const [readingPdf, setReadingPdf] = useState(false)
  const [count, setCount] = useState(5)
  const [difficulty, setDifficulty] = useState<Difficulty | ''>('')
  const [topic, setTopic] = useState('')
  const [drafts, setDrafts] = useState<AiGeneratedQuestion[]>([])
  const [generationResult, setGenerationResult] = useState<{
    text: string
    requested: number
    received: number
  } | null>(null)
  const [editingIndex, setEditingIndex] = useState<number | null>(null)

  const { quota, setQuota, refresh, failed } = useAiQuota()
  const [generating, setGenerating] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [saveError, setSaveError] = useState('')

  const submitting = generating || saving
  const busy = submitting || readingPdf
  const textLength = text.trim().length
  const validSubject = subjects.data?.some(
    (subject) => subject.id === subjectId,
  )
  const validCount = Number.isInteger(count) && count >= 1 && count <= 20
  const validText = textLength >= MIN_TEXT && text.length <= MAX_TEXT
  const canGenerate =
    !busy &&
    editingIndex === null &&
    validSubject &&
    validText &&
    validCount &&
    topic.trim().length <= 100 &&
    quota?.remaining !== 0
  const canSave =
    !busy &&
    editingIndex === null &&
    validSubject &&
    drafts.length > 0 &&
    drafts.every(isValidQuestion)

  useEffect(
    () => () => {
      void pdf?.source.destroy()
    },
    [pdf],
  )

  useEffect(() => {
    if (!generationResult) return
    resultHeading.current?.focus({ preventScroll: true })
    resultHeading.current?.scrollIntoView({ block: 'start' })
  }, [generationResult])

  async function handlePdfExtract(
    result: PdfTextResult,
    file: File,
    signal: AbortSignal,
  ) {
    if (
      text.trim() &&
      text !== result.text &&
      !(await ask({
        title: 'Thay nội dung tài liệu?',
        description:
          'Văn bản đang nhập sẽ được thay bằng nội dung đọc từ PDF. Các câu hỏi đã tạo vẫn được giữ lại.',
        confirmLabel: 'Thay nội dung',
        tone: 'danger',
      }))
    )
      return false

    signal.throwIfAborted()
    setPdf({ source: createPdfPreviewSource(file), pages: result.pages })
    setText(result.text)
    setError('')
    return true
  }

  async function clearDocument() {
    if (
      !(await ask({
        title: 'Xóa tài liệu đang nhập?',
        description:
          'Văn bản và tệp PDF sẽ được gỡ khỏi trang. Các câu hỏi đã tạo vẫn được giữ lại.',
        confirmLabel: 'Xóa tài liệu',
        tone: 'danger',
      }))
    )
      return
    setDocumentKey((current) => current + 1)
    setPdf(null)
    setText('')
    setError('')
    textInput.current?.focus()
  }

  async function handleGenerate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canGenerate) return

    if (drafts.length > 0) {
      const accepted = await ask({
        title: 'Tạo lại câu hỏi?',
        description:
          'Kết quả hiện tại sẽ được thay bằng bộ câu hỏi mới sau khi AI hoàn tất.',
        confirmLabel: 'Tạo lại',
      })

      if (!accepted) return
    }

    setGenerating(true)
    setError('')
    setSaveError('')

    try {
      const response = await aiApi.generateQuestions({
        text,
        count,
        ...(difficulty ? { difficulty } : {}),
        ...(topic.trim() ? { topic: topic.trim() } : {}),
      })

      const { questions, quota: nextQuota } = response.data
      setQuota(nextQuota)
      if (!questions.length) {
        setError(
          'AI chưa tạo được câu hỏi hợp lệ. Hãy bổ sung nội dung tài liệu và thử lại.',
        )
        return
      }
      setDrafts(questions)
      setGenerationResult({
        text,
        requested: count,
        received: questions.length,
      })
    } catch (err) {
      if (err instanceof ApiError && err.code === 'AI_QUOTA_EXCEEDED')
        void refresh()
      setError(getAiError(err))
    } finally {
      setGenerating(false)
    }
  }

  function handleSaveDraft(index: number, updated: AiGeneratedQuestion) {
    setSaveError('')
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

  async function handleDeleteDraft(index: number) {
    if (
      !(await ask({
        title: 'Xóa câu ' + (index + 1) + '?',
        description: 'Câu hỏi sẽ bị xóa khỏi bản nháp.',
        confirmLabel: 'Xóa câu',
        tone: 'danger',
      }))
    )
      return
    setSaveError('')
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
    <section className="study-page ai-generate-page">
      {confirmation}
      <form
        className="ai-generate-builder"
        onSubmit={handleGenerate}
        onChange={() => setError('')}
      >
        <section
          className="ui-card ai-generate-source-card"
          aria-labelledby="source-title"
        >
          <div className="study-card-heading">
            <h2 id="source-title">
              <FileText size={20} aria-hidden="true" />
              Tài liệu học tập
            </h2>
            {(text || pdf) && (
              <button
                type="button"
                className="ui-button ui-button-ghost"
                disabled={busy}
                onClick={clearDocument}
              >
                <Trash2 size={16} aria-hidden="true" />
                Xóa tài liệu
              </button>
            )}
          </div>
          <PdfTextInput
            key={documentKey}
            variant="document"
            onExtract={handlePdfExtract}
            maxCharacters={MAX_TEXT}
            disabled={submitting}
            onReadingChange={setReadingPdf}
          />

          <div className="ai-source-label">
            <label htmlFor="ai-document-text">
              {pdf ? 'Nội dung trích xuất' : 'Hoặc dán văn bản'}
            </label>
            {pdf && (
              <button
                className="ui-button ui-button-secondary"
                type="button"
                aria-haspopup="dialog"
                disabled={busy}
                onClick={() => setPreviewOpen(true)}
              >
                <Eye size={16} aria-hidden="true" />
                Xem PDF gốc
              </button>
            )}
          </div>
          <textarea
            id="ai-document-text"
            ref={textInput}
            className="ui-input"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Dán nội dung bài học, giáo trình hoặc ghi chú tại đây…"
            rows={6}
            disabled={busy}
            required
            aria-invalid={text.length > 0 && !validText}
            aria-describedby="ai-document-text-help ai-document-counter"
          />
          <div className="ai-input-meta">
            <span
              id="ai-document-text-help"
              role="status"
              className={validText ? 'ai-valid' : text ? 'field-error' : ''}
            >
              {text.length > MAX_TEXT ? (
                'Rút gọn ' +
                (text.length - MAX_TEXT).toLocaleString('vi-VN') +
                ' ký tự.'
              ) : validText ? (
                <>
                  <CircleCheck size={16} aria-hidden="true" />
                  Đủ ký tự
                </>
              ) : text ? (
                'Cần thêm ' + (MIN_TEXT - textLength) + ' ký tự'
              ) : (
                'Tối thiểu 100 ký tự'
              )}
            </span>
            <span id="ai-document-counter">
              {text.length.toLocaleString('vi-VN')} / 20.000 ký tự
            </span>
          </div>
        </section>

        <section
          className="ui-card ai-generate-settings-card"
          aria-labelledby="settings-title"
        >
          <h2 id="settings-title">
            <SlidersHorizontal size={19} aria-hidden="true" />
            Thiết lập câu hỏi
          </h2>
          <div className="ai-generate-field">
            <label htmlFor="ai-document-subject">
              Môn học <span aria-hidden="true">*</span>
            </label>
            <select
              className="ui-input"
              id="ai-document-subject"
              value={validSubject ? subjectId : ''}
              disabled={submitting || !subjects.data?.length}
              onChange={(event) => setSubjectId(Number(event.target.value))}
              required
            >
              <option value="">
                {subjects.loading ? 'Đang tải môn học…' : 'Chọn môn học'}
              </option>
              {subjects.data?.map((subject) => (
                <option key={subject.id} value={subject.id}>
                  {subject.name}
                </option>
              ))}
            </select>
            {subjects.error && (
              <p className="status-error" role="alert">
                Không thể tải danh sách môn học.
              </p>
            )}
            {subjects.data?.length === 0 && (
              <div role="status">
                Bạn chưa có môn học.{' '}
                <Link
                  className="study-link"
                  to="/subjects"
                  target="_blank"
                  rel="noopener"
                >
                  Thêm môn học ở thẻ mới
                </Link>
              </div>
            )}
            {(subjects.error || subjects.data?.length === 0) && (
              <button
                className="ui-button ui-button-secondary"
                type="button"
                onClick={subjects.reload}
              >
                Tải lại danh sách
              </button>
            )}
          </div>

          <div className="ai-generate-field">
            <label htmlFor="ai-document-count">
              Số câu hỏi <span>(1–20)</span>
            </label>
            <div
              className="ai-count-presets"
              role="group"
              aria-label="Chọn nhanh số câu hỏi"
            >
              <input
                className="ui-input"
                id="ai-document-count"
                type="number"
                min={1}
                max={20}
                step={1}
                value={Number.isNaN(count) ? '' : count}
                onChange={(event) => setCount(event.target.valueAsNumber)}
                aria-invalid={!validCount}
                aria-describedby={!validCount ? 'ai-count-error' : undefined}
                disabled={submitting}
                required
              />
              {COUNT_PRESETS.map((preset) => (
                <button
                  key={preset}
                  className="ui-button ui-button-secondary"
                  type="button"
                  aria-pressed={count === preset}
                  disabled={submitting}
                  onClick={() => {
                    setCount(preset)
                    setError('')
                  }}
                >
                  {preset}
                </button>
              ))}
            </div>
            {!validCount && (
              <p id="ai-count-error" className="field-error" role="alert">
                Nhập số nguyên từ 1 đến 20.
              </p>
            )}
          </div>

          <div className="ai-generate-field">
            <label htmlFor="ai-document-difficulty">Độ khó</label>
            <select
              className="ui-input"
              id="ai-document-difficulty"
              value={difficulty}
              onChange={(event) =>
                setDifficulty(event.target.value as Difficulty | '')
              }
              disabled={submitting}
            >
              <option value="">AI tự chọn</option>
              <option value="easy">Dễ</option>
              <option value="medium">Trung bình</option>
              <option value="hard">Khó</option>
            </select>
          </div>
          <div className="ai-generate-field">
            <label htmlFor="ai-document-topic">
              Chủ đề <span>(tùy chọn)</span>
            </label>
            <input
              className="ui-input"
              id="ai-document-topic"
              value={topic}
              maxLength={100}
              onChange={(event) => setTopic(event.target.value)}
              placeholder="Ví dụ như chu trình nước"
              disabled={submitting}
            />
          </div>
          <div className="ai-generate-submit-area">
            <div id="ai-cost" className="ai-quota-summary" role="status">
              <Sparkles size={17} aria-hidden="true" />
              {failed ? (
                <>
                  <span>Chưa cập nhật được lượt AI.</span>
                  <button
                    className="ui-button ui-button-secondary"
                    type="button"
                    onClick={() => void refresh()}
                  >
                    Thử lại
                  </button>
                </>
              ) : quota?.remaining === 0 ? (
                'Đã hết lượt AI. Bạn có thể tạo tiếp từ ' +
                new Date(quota.resetsAt).toLocaleString('vi-VN', {
                  hour: '2-digit',
                  minute: '2-digit',
                  day: '2-digit',
                  month: '2-digit',
                }) +
                '.'
              ) : (
                <>
                  <span>Dùng 1 lượt AI</span>
                  <strong>
                    {quota
                      ? 'Còn ' + quota.remaining + '/' + quota.limit + ' lượt'
                      : 'Đang tải…'}
                  </strong>
                </>
              )}
            </div>
            {error && (
              <p className="status-error" role="alert">
                {error}
              </p>
            )}
            {generating && (
              <p role="status">AI đang tạo câu hỏi. Có thể mất đến 60 giây.</p>
            )}
            {editingIndex !== null && (
              <p role="status">Hoàn tất chỉnh sửa câu hỏi trước khi tạo lại.</p>
            )}
            <button
              type="submit"
              className="ui-button ui-button-primary ai-generate-submit"
              aria-describedby="ai-cost"
              disabled={!canGenerate}
            >
              {generating ? (
                <LoaderCircle
                  className="is-spinning"
                  size={18}
                  aria-hidden="true"
                />
              ) : (
                <Sparkles size={18} aria-hidden="true" />
              )}
              {generating
                ? 'Đang tạo câu hỏi…'
                : drafts.length
                  ? 'Tạo lại câu hỏi'
                  : 'Tạo câu hỏi bằng AI'}
            </button>
          </div>
        </section>
      </form>

      {pdf && previewOpen && (
        <PdfPageCompareDialog
          source={pdf.source}
          initialPage={1}
          pages={pdf.pages}
          onClose={() => setPreviewOpen(false)}
        />
      )}

      {drafts.length > 0 && generationResult && (
        <section className="ui-card ai-generate-preview-card">
          <h2 ref={resultHeading} tabIndex={-1}>
            Duyệt câu hỏi ({drafts.length})
          </h2>
          <p className="ai-generate-result-note" role="status">
            AI đã tạo {generationResult.received}/{generationResult.requested}{' '}
            câu hỏi hợp lệ.
            {generationResult.received < generationResult.requested &&
              ' Hãy bổ sung tài liệu nếu cần thêm câu hỏi.'}
            {generationResult.text !== text &&
              ' Tài liệu đã thay đổi. Bản nháp này vẫn dựa trên nội dung trước đó.'}
          </p>

          <div className="ai-generate-draft-list">
            {drafts.map((question, index) => (
              <article key={index} className="question-import-item">
                <div className="ai-draft-number">Câu {index + 1}</div>
                <h3>{question.content}</h3>

                <ul>
                  {question.options.map((option, optionIndex) => (
                    <li
                      key={optionIndex}
                      className={option.isCorrect ? 'ai-correct' : undefined}
                    >
                      <span>{String.fromCharCode(65 + optionIndex)}</span>
                      {option.content}
                      {option.isCorrect && (
                        <CircleCheck
                          role="img"
                          size={18}
                          aria-label="Đáp án đúng"
                        />
                      )}
                    </li>
                  ))}
                </ul>

                {question.explanation && (
                  <p>
                    <strong>Giải thích</strong> {question.explanation}
                  </p>
                )}

                {question.sourceExcerpt && (
                  <blockquote className="ai-generate-excerpt">
                    <strong>Trích dẫn từ tài liệu</strong>
                    <span>{question.sourceExcerpt}</span>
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
                    className="ui-button ui-button-secondary"
                    disabled={
                      busy || (editingIndex !== null && editingIndex !== index)
                    }
                    onClick={() =>
                      setEditingIndex(editingIndex === index ? null : index)
                    }
                  >
                    {editingIndex === index ? 'Đóng chỉnh sửa' : 'Chỉnh sửa'}
                  </button>
                  <button
                    type="button"
                    className="ui-button ui-button-ghost question-import-delete-button"
                    disabled={busy || editingIndex !== null}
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
          </div>

          {saveError && (
            <p role="alert" className="status-error">
              {saveError}
            </p>
          )}
          <div className="ai-generate-save-area">
            <strong>
              {subjects.data?.find((s) => s.id === subjectId)?.name ??
                'Chọn môn học để lưu'}
            </strong>
            <button
              type="button"
              className="ui-button ui-button-primary"
              disabled={!canSave}
              onClick={() => void handleBulkSave()}
            >
              {saving
                ? 'Đang lưu…'
                : 'Lưu ' + drafts.length + ' câu vào ngân hàng'}
            </button>
          </div>
        </section>
      )}
    </section>
  )
}
