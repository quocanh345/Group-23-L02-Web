import { useState } from 'react'
import { questionsApi } from '../api/questions'
import type { ParseQuestionWarning } from '../api/questions'
import type { QuestionInput } from '../api/types'
import QuestionForm from './QuestionForm'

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
  const [drafts, setDrafts] = useState<QuestionInput[]>([])
  const [warnings, setWarnings] = useState<ParseQuestionWarning[]>([])
  const [parsing, setParsing] = useState(false)
  const [foundNothing, setFoundNothing] = useState(false)
  const [error, setError] = useState('')
  const [editingIndex, setEditingIndex] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')

  async function handleParse() {
    if (!text.trim()) {
      setError('Vui lòng dán nội dung câu hỏi.')
      return
    }

    if (text.length > 50000) {
      setError('Văn bản không được vượt quá 50.000 ký tự.')
      return
    }

    setParsing(true)
    setError('')
    setFoundNothing(false)

    try {
      const response = await questionsApi.parse(text)

      setDrafts(response.data.questions)
      setWarnings(response.data.warnings)
      setFoundNothing(response.data.questions.length === 0)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Không thể phân tích văn bản.',
      )
    } finally {
      setParsing(false)
    }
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

  const canSave =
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
    if (!canSave || saving || editingIndex !== null) return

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

  return (
    <section className="question-import-form">
      <h2>Nhập nhiều câu hỏi từ văn bản</h2>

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
        onChange={(event) => {
          setText(event.target.value)
          setFoundNothing(false)
        }}
        placeholder="Dán các câu hỏi của bạn vào đây..."
        rows={10}
        maxLength={50000}
      />

      <p>{text.length.toLocaleString('vi-VN')} / 50.000 ký tự</p>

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
          disabled={parsing || !text.trim()}
          onClick={() => void handleParse()}
        >
          {parsing ? 'Đang phân tích...' : 'Phân tích văn bản'}
        </button>
      </div>

      {foundNothing && (
        <div className="question-import-warnings" role="alert">
          <h3>Không tìm thấy câu hỏi nào</h3>

          <p>Kiểm tra lại văn bản theo đúng định dạng:</p>

          <ul>
            <li>
              Mỗi câu bắt đầu bằng <code>Câu 1:</code> hoặc <code>1.</code> ở
              đầu dòng.
            </li>
            <li>
              Mỗi lựa chọn nằm trên một dòng, bắt đầu bằng <code>A.</code> đến{' '}
              <code>F.</code> (hoặc <code>A)</code> đến <code>F)</code>).
            </li>
            <li>
              Đáp án đúng ghi ở dòng <code>Đáp án: B</code>.
            </li>
          </ul>
        </div>
      )}

      {warnings.length > 0 && (
        <div className="question-import-warnings">
          <h3>Cảnh báo ({warnings.length})</h3>

          <ul>
            {warnings.map((warning, index) => (
              <li key={index}>
                Câu {warning.index + 1}: {warning.message}
              </li>
            ))}
          </ul>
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
                    onClick={() =>
                      setEditingIndex(editingIndex === index ? null : index)
                    }
                  >
                    {editingIndex === index ? 'Đóng chỉnh sửa' : 'Chỉnh sửa'}
                  </button>

                  <button
                    type="button"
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
          {!canSave && drafts.length <= 100 && (
            <p className="status-error" role="alert">
              Vui lòng kiểm tra nội dung và chọn chính xác một đáp án đúng cho
              mỗi câu trước khi lưu.
            </p>
          )}
          <div className="question-import-save-actions">
            <button
              type="button"
              disabled={!canSave || saving || editingIndex !== null}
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
