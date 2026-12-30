import type { Difficulty, QuestionSet } from '../api/types'
import {
  MAX_SET_QUESTIONS,
  useQuestionSetForm,
} from '../hooks/useQuestionSetForm'

interface QuestionSetFormProps {
  subjectId: number
  question: QuestionSet
  onSuccess: () => void
  onCancel: () => void
}

export default function QuestionSetForm({
  subjectId,
  question,
  onSuccess,
  onCancel,
}: QuestionSetFormProps) {
  const {
    title,
    changeTitle,
    availableQuestions,
    selected,
    selectedIds,
    toggleQuestion,
    moveQuestion,
    page,
    pageSize,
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
  } = useQuestionSetForm({ subjectId, question, onSuccess })
  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  return (
    <form
      className="question-set-form"
      aria-busy={loading}
      onSubmit={handleSubmit}
      noValidate
    >
      <div className="exam-fields">
        <div>
          <label htmlFor="question-set-title">Tên đề kiểm tra *</label>
          <input
            id="question-set-title"
            required
            disabled={loading}
            aria-invalid={!!error && !title.trim()}
            aria-describedby={error ? 'set-form-error' : undefined}
            type="text"
            value={title}
            onChange={(event) => changeTitle(event.target.value)}
            maxLength={200}
            placeholder="Ví dụ: Đề ôn tập chương 1"
          />
        </div>
      </div>

      <div>
        <h3>Chọn câu hỏi từ ngân hàng</h3>
        <p>
          Đã chọn {selectedIds.length}/{MAX_SET_QUESTIONS} câu hỏi.
        </p>

        <div className="question-sets-filters">
          <div className="question-sets-filter-field">
            <label htmlFor="manual-exam-topic">Chủ đề / Chương</label>

            <input
              id="manual-exam-topic"
              className="manual-exam-polished-input"
              type="search"
              value={topic}
              onChange={(event) => {
                filter(event.target.value, difficulty)
              }}
              placeholder="Ví dụ: Chương 1, HTML, CSS..."
            />
          </div>

          <div className="question-sets-filter-field">
            <label htmlFor="manual-exam-difficulty">Độ khó</label>

            <select
              id="manual-exam-difficulty"
              className="manual-exam-polished-select"
              value={difficulty}
              onChange={(event) => {
                filter(topic, event.target.value as Difficulty | '')
              }}
            >
              <option value="">Tất cả độ khó</option>
              <option value="easy">Dễ</option>
              <option value="medium">Trung bình</option>
              <option value="hard">Khó</option>
            </select>
          </div>
        </div>

        {loadingQuestions ? (
          <p role="status">Đang tải ngân hàng câu hỏi...</p>
        ) : loadError ? (
          <div role="alert">
            <p>{loadError}</p>
            <button type="button" onClick={reload}>
              Thử lại
            </button>
          </div>
        ) : (
          <div className="question-set-available-list">
            {availableQuestions.length === 0 ? (
              <p>
                {topic || difficulty
                  ? 'Không tìm thấy câu hỏi phù hợp với bộ lọc.'
                  : 'Ngân hàng chưa có câu hỏi nào. Vui lòng thêm câu hỏi trước khi tạo đề kiểm tra.'}
              </p>
            ) : (
              availableQuestions.map((item) => (
                <label key={item.id} className="question-set-choice">
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(item.id)}
                    onChange={() => toggleQuestion(item)}
                    disabled={
                      loading ||
                      (!selectedIds.includes(item.id) &&
                        selectedIds.length >= MAX_SET_QUESTIONS)
                    }
                  />

                  <span>{item.content}</span>
                </label>
              ))
            )}
          </div>
        )}

        {totalPages > 1 && (
          <div className="subjects-pagination">
            <button
              type="button"
              disabled={page <= 1 || loadingQuestions}
              onClick={() => changePage(page - 1)}
            >
              Trang trước
            </button>

            <span>
              Trang {page} / {totalPages}
            </span>

            <button
              type="button"
              disabled={page >= totalPages || loadingQuestions}
              onClick={() => changePage(page + 1)}
            >
              Trang sau
            </button>
          </div>
        )}
      </div>
      <div>
        <h3>Thứ tự câu hỏi trong đề</h3>

        {selectedIds.length === 0 ? (
          <p>Chưa chọn câu hỏi nào.</p>
        ) : (
          <ol className="question-set-selected-list">
            {selected.map((item, index) => (
              <li key={item.id}>
                <span>{item.content}</span>

                <div>
                  <button
                    type="button"
                    aria-label={`Chuyển câu ${index + 1} lên`}
                    disabled={loading || index === 0}
                    onClick={() => moveQuestion(index, -1)}
                  >
                    ↑
                  </button>

                  <button
                    type="button"
                    aria-label={`Chuyển câu ${index + 1} xuống`}
                    disabled={loading || index === selectedIds.length - 1}
                    onClick={() => moveQuestion(index, 1)}
                  >
                    ↓
                  </button>

                  <button
                    type="button"
                    aria-label={`Bỏ chọn câu ${index + 1}`}
                    disabled={loading}
                    onClick={() => toggleQuestion(item)}
                  >
                    Bỏ chọn
                  </button>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>

      {error && (
        <p id="set-form-error" className="field-error" role="alert">
          {error}
        </p>
      )}

      <div className="question-set-form-actions">
        <button type="button" onClick={onCancel} disabled={loading}>
          Hủy
        </button>

        <button type="submit" disabled={loading || loadingQuestions}>
          {loading ? 'Đang lưu...' : 'Lưu thay đổi'}
        </button>
      </div>
    </form>
  )
}
