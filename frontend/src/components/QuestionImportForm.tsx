import { useState } from 'react'
import { questionsApi } from '../api/questions'
import type { ParseQuestionWarning } from '../api/questions'
import type { QuestionInput } from '../api/types'
import QuestionForm from './QuestionForm'
import { useNavigate } from 'react-router'
import PdfTextInput from './PdfTextInput'
import { questionSetsApi } from '../api/questionSets'
import type { PdfTextResult, PdfSourceLine } from '../lib/pdf/pdf.types'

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
  const [parsedText, setParsedText] = useState<string | null>(null)
  const [drafts, setDrafts] = useState<QuestionInput[]>([])
  const [warnings, setWarnings] = useState<ParseQuestionWarning[]>([])
  const [parsing, setParsing] = useState(false)
  const [foundNothing, setFoundNothing] = useState(false)
  const [error, setError] = useState('')
  const [editingIndex, setEditingIndex] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const navigate = useNavigate()

  const [title, setTitle] = useState('')

  const [readingPdf, setReadingPdf] = useState(false)
  const [sourceLines, setSourceLines] = useState<PdfSourceLine[]>([])
  const [skippedLines, setSkippedLines] = useState<
    { line: number; text: string }[]
  >([])

  async function parseSource(
    input: string,
    pdf?: {
      result: PdfTextResult
      fileName: string
      signal: AbortSignal
    },
  ): Promise<boolean> {
    if (parsing || saving || editingIndex !== null) {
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

    if (!pdf && input === parsedText && drafts.length > 0) {
      return true
    }

    if (
      (drafts.length > 0 || (pdf && text.trim())) &&
      !window.confirm(
        'Phân tích thành công sẽ thay thế nội dung và bản nháp hiện tại. Bạn có muốn tiếp tục?',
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

      const {
        questions,
        warnings: parseWarnings,
        skippedLines: ignoredLines,
      } = response.data

      if (questions.length === 0) {
        setError(
          'Không tìm thấy câu hỏi. Vui lòng kiểm tra định dạng hoặc chỉnh bố cục trong phần nâng cao.',
        )

        if (drafts.length === 0 && (!pdf || !text.trim())) {
          setFoundNothing(true)
          setWarnings(parseWarnings)
          setSkippedLines(ignoredLines ?? [])

          if (pdf) {
            setText(input)
            setSourceLines(pdf.result.sourceLines)
          } else {
            setSourceLines([])
          }
        }

        return false
      }

      // Chỉ thay thế bản nháp sau khi phân tích thành công.
      setText(input)
      setParsedText(input)
      setDrafts(questions)
      setWarnings(parseWarnings)
      setSkippedLines(ignoredLines ?? [])
      setFoundNothing(false)
      setEditingIndex(null)

      if (pdf) {
        setSourceLines(pdf.result.sourceLines)

        setTitle(
          pdf.fileName
            .replace(/\.pdf$/i, '')
            .trim()
            .slice(0, 200),
        )
      } else {
        setSourceLines([])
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

  function handleSaveDraft(index: number, updated: QuestionInput) {
    setDrafts((current) =>
      current.map((question, i) => (i === index ? updated : question)),
    )

    // Cảnh báo cũ của câu đã được người dùng chỉnh sửa
    setWarnings((current) =>
      current.filter((warning) => warning.index !== index),
    )

    setEditingIndex(null)
  }

  function handleDeleteDraft(index: number) {
    setDrafts((current) => current.filter((_, i) => i !== index))

    // Cập nhật lại vị trí cảnh báo của các câu còn lại
    setWarnings((current) =>
      current
        .filter((warning) => warning.index !== index)
        .map((warning) => ({
          ...warning,
          index: warning.index > index ? warning.index - 1 : warning.index,
        })),
    )

    setEditingIndex(null)
  }

  const hasParseIssue = foundNothing
  const sourceChanged = parsedText !== null && text !== parsedText
  const canSave =
    !hasParseIssue &&
    !sourceChanged &&
    drafts.length >= 1 &&
    drafts.length <= 100 &&
    drafts.every((question) => {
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
    })

  async function handleBulkSave() {
    if (!canSave || saving || readingPdf || parsing || editingIndex !== null) {
      return
    }

    setSaving(true)
    setSaveError('')

    try {
      await questionsApi.bulkCreate(subjectId, drafts)
      onSuccess()
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : 'Không thể lưu các câu hỏi. Vui lòng thử lại.',
      )
    } finally {
      setSaving(false)
    }
  }

  async function handleCreateQuestionSet() {
    if (!canSave || saving || readingPdf || parsing || editingIndex !== null) {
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

    setSaving(true)
    setSaveError('')

    try {
      const response = await questionSetsApi.importQuestions(subjectId, {
        title: normalizedTitle,
        questions: drafts,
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
      setSaving(false)
    }
  }

  return (
    <section className="question-import-form">
      <h2>Nhập câu hỏi từ PDF hoặc văn bản</h2>

      <PdfTextInput
        onExtract={handlePdfExtract}
        maxCharacters={50000}
        disabled={parsing || saving || editingIndex !== null}
        onReadingChange={setReadingPdf}
      />

      <p>
        Bạn cũng có thể dán trực tiếp nội dung đề thi vào ô văn bản bên dưới.
      </p>

      <p>
        Dán các câu hỏi trắc nghiệm theo định dạng bên dưới. Bạn có thể xem
        trước và chỉnh sửa trước khi lưu.
      </p>

      <div className="question-import-guide">
        <h3>Định dạng được hỗ trợ</h3>

        <pre>{`Câu 1: TCP là giao thức thuộc loại nào?
A. Không kết nối
B. Hướng kết nối
C. Quảng bá
D. Mã hóa
Đáp án: B`}</pre>
      </div>

      <label htmlFor="question-import-text">Nội dung văn bản *</label>

      <textarea
        id="question-import-text"
        value={text}
        disabled={readingPdf || parsing || saving}

        onChange={(event) => {
          setText(event.target.value)
          setError('')
        }}
        placeholder="Dán các câu hỏi của bạn vào đây..."
        rows={10}
        maxLength={50000}
      />

      <p>{text.length.toLocaleString('vi-VN')} / 50.000 ký tự</p>

      {sourceChanged && (
        <p role="status">
          Văn bản đã thay đổi. Hãy bấm "Phân tích văn bản" để cập nhật bản xem
          trước.
        </p>
      )}

      {error && (
        <p className="status-error" role="alert">
          {error}
        </p>
      )}

      <div className="question-form-actions">
        <button type="button" onClick={onCancel}>
          Hủy
        </button>

        <button
          type="button"
          disabled={
            readingPdf ||
            parsing ||
            saving ||
            editingIndex !== null ||
            !text.trim() ||
            (text === parsedText && drafts.length > 0)
          }
          onClick={() => void handleParse()}
        >
          {parsing ? 'Đang phân tích...' : 'Phân tích câu hỏi'}
        </button>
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
      {(foundNothing || warnings.length > 0) && (
        <div className="question-import-warnings" role="alert">
          <h3>
            {foundNothing
              ? 'Chưa nhận dạng được câu hỏi'
              : `Có ${warnings.length} cảnh báo khi phân tích`}
          </h3>

          {foundNothing && warnings.length === 0 && (
            <p>
              Không tìm thấy câu hỏi hợp lệ. Vui lòng kiểm tra định dạng văn bản
              và thử phân tích lại.
            </p>
          )}

          {warnings.length > 0 && (
            <>
              <p>Vui lòng kiểm tra những câu hỏi sau:</p>

              <ul>
                {warnings.map((warning, index) => (
                  <li key={`${warning.index}-${index}`}>
                    <strong>Câu {warning.index + 1}:</strong> {warning.message}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}

      {drafts.length > 0 && (
        <div className="question-import-preview">
          <h3>Câu hỏi đã phân tích ({drafts.length})</h3>
          {drafts.map((question, index) => {
            const correctCount = question.options.filter(
              (option) => option.isCorrect,
            ).length

            return (
              <article key={index} className="question-import-item">
                <h4>
                  Câu {index + 1}: {question.content}
                </h4>

                <ul>
                  {question.options.map((option, optionIndex) => (
                    <li key={optionIndex}>
                      {String.fromCharCode(65 + optionIndex)}. {option.content}
                      {option.isCorrect && ' ✓'}
                    </li>
                  ))}
                </ul>

                {correctCount !== 1 && (
                  <p className="status-error" role="alert">
                    Câu hỏi cần có chính xác một đáp án đúng.
                  </p>
                )}

                <div className="question-import-item-actions">
                  <button
                    type="button"
                    disabled={readingPdf || parsing || saving}
                    onClick={() =>
                      setEditingIndex(editingIndex === index ? null : index)
                    }
                  >
                    {editingIndex === index ? 'Đóng chỉnh sửa' : 'Chỉnh sửa'}
                  </button>

                  <button
                    type="button"
                    disabled={readingPdf || parsing || saving}
                    className="question-import-delete-button"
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
            )
          })}

          {saveError && (
            <p className="status-error" role="alert">
              {saveError}
            </p>
          )}
          {drafts.length > 100 && (
            <p className="status-error" role="alert">
              API chỉ hỗ trợ lưu tối đa 100 câu hỏi mỗi lần.
            </p>
          )}

          {sourceChanged ? (
            <p className="status-error" role="alert">
              Văn bản gốc đã thay đổi. Vui lòng phân tích lại trước khi lưu để
              đảm bảo dữ liệu được cập nhật.
            </p>
          ) : (
            !canSave &&
            drafts.length <= 100 && (
              <p className="status-error" role="alert">
                Vui lòng kiểm tra nội dung câu hỏi và đảm bảo mỗi câu có chính
                xác một đáp án đúng trước khi lưu.
              </p>
            )
          )}

          <div className="question-import-create-set">
            <label htmlFor="import-set-title">Tên đề kiểm tra</label>

            <input
              id="import-set-title"
              type="text"
              value={title}
              maxLength={200}
              disabled={saving || readingPdf || parsing}
              placeholder="Ví dụ: Đề thi thử Mạng máy tính số 1"
              onChange={(event) => {
                setTitle(event.target.value)
                setSaveError('')
              }}
            />

            <p>{title.length} / 200 ký tự</p>

            <div className="question-import-save-actions">
              <button
                type="button"
                disabled={
                  !canSave ||
                  saving ||
                  parsing ||
                  readingPdf ||
                  editingIndex !== null
                }
                onClick={() => void handleBulkSave()}
              >
                Chỉ lưu vào ngân hàng
              </button>

              <button
                type="button"
                disabled={
                  !canSave ||
                  saving ||
                  parsing ||
                  readingPdf ||
                  editingIndex !== null ||
                  !title.trim()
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
