import { useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { questionsApi } from '../api/questions'
import type { QuestionInput } from '../api/types'
import { questionSetsApi } from '../api/questionSets'
import PdfTextInput from './PdfTextInput'
import QuestionDraftReview from './QuestionDraftReview'
import type { PdfTextResult, PdfSourceLine } from '../lib/pdf/pdf.types'
import type { QuestionDraft } from '../lib/questionDraft'
import {
  createQuestionDrafts,
  getDraftErrors,
  removeQuestionDraft,
  toImportQuestion,
  updateDraftQuestion,
} from '../lib/questionDraft'

interface QuestionImportFormProps {
  subjectId: number
  onSuccess: () => void
  onCancel: () => void
}

export default function QuestionImportForm({
  subjectId,
  onSuccess,
  onCancel,
}: QuestionImportFormProps) {
  const [text, setText] = useState('')
  const [importMode, setImportMode] = useState<'pdf' | 'text'>('pdf')
  const [parsedMode, setParsedMode] = useState<'pdf' | 'text' | null>(null)
  const [parsedText, setParsedText] = useState<string | null>(null)
  const [drafts, setDrafts] = useState<QuestionDraft[]>([])
  const [parsing, setParsing] = useState(false)
  const [foundNothing, setFoundNothing] = useState(false)
  const [error, setError] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [title, setTitle] = useState('')
  const [readingPdf, setReadingPdf] = useState(false)
  const [sourceLines, setSourceLines] = useState<PdfSourceLine[]>([])

  const [skippedLines, setSkippedLines] = useState<
    { line: number; text: string }[]
  >([])

  const savingRef = useRef(false)

  const navigate = useNavigate()

  async function parseSource(
    input: string,
    pdf?: {
      result: PdfTextResult
      fileName: string
      signal: AbortSignal
    },
  ): Promise<boolean> {
    if (parsing || savingRef.current || editingId !== null) {
      return false
    }

    if (!input.trim()) {
      setError('Vui lòng nhập nội dung câu hỏi.')
      return false
    }

    if (input.length > 50000) {
      setError('Văn bản không được vượt quá 50.000 ký tự.')
      return false
    }

    if (
      !pdf &&
      parsedMode === 'text' &&
      input === parsedText &&
      drafts.length > 0
    ) {
      return true
    }

    if (
      drafts.length > 0 &&
      !window.confirm(
        'Phân tích thành công sẽ thay thế bản nháp hiện tại. Bạn có muốn tiếp tục?',
      )
    ) {
      return false
    }

    setParsing(true)
    setError('')
    setSaveError('')

    try {
      pdf?.signal.throwIfAborted()

      const response = await questionsApi.parse(input)

      pdf?.signal.throwIfAborted()

      const result = response.data

      if (result.questions.length === 0) {
        setError(
          'Không tìm thấy câu hỏi. Vui lòng kiểm tra định dạng hoặc chỉnh bố cục trong phần nâng cao.',
        )

        if (drafts.length === 0 && (!pdf || !text.trim())) {
          setFoundNothing(true)
          setSkippedLines(result.skippedLines ?? [])
          setSourceLines(pdf?.result.sourceLines ?? [])
          if (!pdf) setText(input)
        }

        return false
      }

      const lines = pdf?.result.sourceLines ?? []

      const nextDrafts = createQuestionDrafts(result, lines)

      if (!pdf) setText(input)
      setParsedText(input)
      setParsedMode(pdf ? 'pdf' : 'text')
      setDrafts(nextDrafts)
      setSkippedLines(result.skippedLines ?? [])
      setSourceLines(lines)
      setFoundNothing(false)
      setEditingId(null)

      if (pdf) {
        setTitle(
          pdf.fileName
            .replace(/\.pdf$/i, '')
            .trim()
            .slice(0, 200),
        )
      }

      return true
    } catch (err) {
      if (pdf?.signal.aborted) {
        return false
      }

      setError(
        err instanceof Error ? err.message : 'Không thể phân tích văn bản.',
      )

      return false
    } finally {
      setParsing(false)
    }
  }

  async function handlePdfExtract(
    result: PdfTextResult,
    fileName: string,
    signal: AbortSignal,
  ): Promise<boolean> {
    return parseSource(result.text, {
      result,
      fileName,
      signal,
    })
  }

  async function handleParse() {
    if (readingPdf) return

    await parseSource(text)
  }

  function handleSaveDraft(id: string, updated: QuestionInput) {
    setDrafts((current) => updateDraftQuestion(current, id, updated))

    setEditingId(null)
    setSaveError('')
  }

  function handleDeleteDraft(id: string) {
    setDrafts((current) => removeQuestionDraft(current, id))

    setEditingId(null)
    setSaveError('')
  }

  const sourceChanged =
    parsedText !== null &&
    (importMode !== parsedMode ||
      (importMode === 'text' && text !== parsedText))

  const hasImages = drafts.some((draft) => draft.images.length > 0)
  const busy = readingPdf || parsing || saving

  const canSave =
    !foundNothing &&
    !sourceChanged &&
    drafts.length >= 1 &&
    drafts.length <= 100 &&
    drafts.every((draft) => getDraftErrors(draft).length === 0)

  async function handleBulkSave() {
    if (!canSave || busy || savingRef.current || editingId !== null) {
      return
    }

    if (hasImages) {
      setSaveError(
        'Đề có hình minh họa. Vui lòng chọn Lưu và tạo đề để giữ ảnh.',
      )
      return
    }

    savingRef.current = true
    setSaving(true)
    setSaveError('')

    try {
      const questions = drafts.map((draft) => draft.question)

      await questionsApi.bulkCreate(subjectId, questions)

      onSuccess()
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : 'Không thể lưu các câu hỏi. Vui lòng thử lại.',
      )
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  async function handleCreateQuestionSet() {
    if (!canSave || busy || savingRef.current || editingId !== null) {
      return
    }

    const normalizedTitle = title.trim()

    if (!normalizedTitle) {
      setSaveError('Vui lòng nhập tên đề kiểm tra.')
      return
    }

    if (normalizedTitle.length > 200) {
      setSaveError('Tên đề không được vượt quá 200 ký tự.')
      return
    }

    savingRef.current = true
    setSaving(true)
    setSaveError('')

    try {
      const response = await questionSetsApi.importQuestions(subjectId, {
        title: normalizedTitle,
        questions: drafts.map(toImportQuestion),
      })

      const createdSet = response.data

      navigate(`/exams/start?subjectId=${subjectId}&setId=${createdSet.id}`, {
        replace: true,
      })
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Không thể tạo đề kiểm tra.',
      )
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  return (
    <section className="question-import-form">
      <h2>Nhập nhiều câu hỏi</h2>

      <div
        className="question-import-mode-tabs"
        role="tablist"
        aria-label="Phương thức nhập câu hỏi"
      >
        <button
          type="button"
          role="tab"
          aria-selected={importMode === 'pdf'}
          className={importMode === 'pdf' ? 'active' : ''}
          disabled={busy || editingId !== null}
          onClick={() => setImportMode('pdf')}
        >
          Tải PDF
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={importMode === 'text'}
          className={importMode === 'text' ? 'active' : ''}
          disabled={busy || editingId !== null}
          onClick={() => setImportMode('text')}
        >
          Nhập văn bản
        </button>
      </div>

      {importMode === 'pdf' ? (
        <div className="question-import-pdf-panel">
          <PdfTextInput
            onExtract={handlePdfExtract}
            maxCharacters={50000}
            disabled={parsing || saving || editingId !== null}
            onReadingChange={setReadingPdf}
          />
        </div>
      ) : (
        <>
          <p>Dán nội dung câu hỏi trắc nghiệm để hệ thống tự động phân tích.</p>

          <details className="question-import-guide">
            <summary>Xem định dạng văn bản được hỗ trợ</summary>

            <pre>{`Câu 1: TCP là giao thức thuộc loại nào?
A. Không kết nối
B. Hướng kết nối
C. Quảng bá
D. Mã hóa
Đáp án: B`}</pre>
          </details>

          <label htmlFor="question-import-text">Nội dung văn bản *</label>

          <textarea
            id="question-import-text"
            value={text}
            disabled={busy || editingId !== null}
            onChange={(event) => {
              setText(event.target.value)
              setError('')
              setSaveError('')
            }}
            placeholder="Dán các câu hỏi của bạn vào đây..."
            rows={10}
            maxLength={50000}
          />

          <p className="question-import-counter">
            {text.length.toLocaleString('vi-VN')} / 50.000 ký tự
          </p>
        </>
      )}

      {sourceChanged && drafts.length > 0 && (
        <p className="status-error" role="status">
          Bạn đang xem nguồn nhập khác với bản nháp đã tạo. Hãy quay lại chế độ
          trước hoặc phân tích lại nội dung mới.
        </p>
      )}

      {error && (
        <p className="status-error" role="alert">
          {error}
        </p>
      )}

      <div className="question-form-actions">
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            if (
              (drafts.length > 0 || text.trim()) &&
              !window.confirm('Bạn muốn hủy và bỏ nội dung đang nhập?')
            ) {
              return
            }

            onCancel()
          }}
        >
          Hủy
        </button>

        {importMode === 'text' && (
          <button
            type="button"
            disabled={
              busy ||
              editingId !== null ||
              !text.trim() ||
              (parsedMode === 'text' &&
                text === parsedText &&
                drafts.length > 0)
            }
            onClick={() => void handleParse()}
          >
            {parsing ? 'Đang phân tích...' : 'Phân tích câu hỏi'}
          </button>
        )}
      </div>

      {!sourceChanged && skippedLines.length > 0 && (
        <div className="question-import-warnings" role="alert">
          <h3>Có {skippedLines.length} dòng chưa được nhận dạng</h3>

          <p>Vui lòng kiểm tra để tránh bỏ sót nội dung câu hỏi.</p>

          <details>
            <summary>Xem các dòng bị bỏ qua</summary>

            <ul>
              {skippedLines.map((item, index) => {
                const source = sourceLines[item.line - 1]

                return (
                  <li key={`${item.line}-${index}`}>
                    <strong>
                      Dòng {item.line}
                      {source &&
                        ` · Trang ${source.page} · Cột ${source.column}`}
                      {': '}
                    </strong>

                    {item.text}
                  </li>
                )
              })}
            </ul>
          </details>
        </div>
      )}

      {drafts.length > 0 && (
        <div className="question-import-preview">
          <QuestionDraftReview
            key={drafts[0].id}
            subjectId={subjectId}
            drafts={drafts}
            editingId={editingId}
            disabled={busy}
            onEdit={setEditingId}
            onUpdate={handleSaveDraft}
            onDelete={handleDeleteDraft}
          />

          {sourceChanged && (
            <p className="status-error" role="alert">
              Văn bản gốc đã thay đổi. Vui lòng phân tích lại trước khi lưu.
            </p>
          )}

          {editingId !== null && (
            <p role="status">
              Hãy hoàn thành hoặc hủy chỉnh sửa câu hỏi trước khi lưu đề.
            </p>
          )}

          {saveError && (
            <p className="status-error" role="alert">
              {saveError}
            </p>
          )}

          <div className="question-import-create-set">
            <label htmlFor="import-set-title">Tên đề kiểm tra</label>

            <input
              id="import-set-title"
              type="text"
              value={title}
              maxLength={200}
              disabled={busy}
              placeholder="Ví dụ: Đề thi thử Mạng máy tính số 1"
              onChange={(event) => {
                setTitle(event.target.value)
                setSaveError('')
              }}
            />

            <p>{title.length} / 200 ký tự</p>

            {hasImages && (
              <p role="status">
                Đề có hình minh họa. Chọn Lưu và tạo đề để giữ nguyên ảnh.
              </p>
            )}

            <div className="question-import-save-actions">
              <button
                type="button"
                disabled={!canSave || busy || editingId !== null || hasImages}
                onClick={() => void handleBulkSave()}
              >
                Chỉ lưu vào ngân hàng
              </button>

              <button
                type="button"
                disabled={
                  !canSave || busy || editingId !== null || !title.trim()
                }
                onClick={() => void handleCreateQuestionSet()}
              >
                {saving
                  ? 'Đang lưu...'
                  : `Lưu và tạo đề (${drafts.length} câu)`}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
