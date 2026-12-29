import { FileText, RotateCcw } from 'lucide-react'
import { useSearchParams } from 'react-router'
import AiGenerateQuestionsPage from './AiGenerateQuestionsPage'
import AiReviewSetPage from './AiReviewSetPage'

type AiMode = 'document' | 'review'

export default function AiExamPage() {
  const [searchParams, setSearchParams] = useSearchParams()

  const mode: AiMode =
    searchParams.get('mode') === 'review' ? 'review' : 'document'

  function changeMode(nextMode: AiMode) {
    if (nextMode === mode) return
    setSearchParams((current) => {
      const next = new URLSearchParams(current)
      next.set('mode', nextMode)
      return next
    })
  }

  return (
    <div className="ai-exam-page">
      <header className="ai-exam-heading">
        {mode === 'document' && (
          <div>
            <h1>Tạo câu hỏi bằng AI</h1>
            <p>Kiểm tra và chỉnh sửa câu hỏi trước khi lưu vào ngân hàng.</p>
          </div>
        )}
        {mode === 'review' && (
          <div>
            <h1>Ôn tập câu sai</h1>
            <p>Chọn câu cần ôn và thêm câu tương tự bằng AI.</p>
          </div>
        )}
        <nav className="ai-mode-switch" aria-label="Chế độ tạo đề tự động">
          <button
            type="button"
            className="ui-button"
            aria-current={mode === 'document' ? 'page' : undefined}
            onClick={() => changeMode('document')}
          >
            <FileText size={17} aria-hidden="true" />
            Tạo từ tài liệu
          </button>

          <button
            type="button"
            className="ui-button"
            aria-current={mode === 'review' ? 'page' : undefined}
            onClick={() => changeMode('review')}
          >
            <RotateCcw size={17} aria-hidden="true" />
            Ôn tập câu sai
          </button>
        </nav>
      </header>

      {mode === 'document' ? <AiGenerateQuestionsPage /> : <AiReviewSetPage />}
    </div>
  )
}
