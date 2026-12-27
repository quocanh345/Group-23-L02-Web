import { useSearchParams } from 'react-router'
import AiGenerateQuestionsPage from './AiGenerateQuestionsPage'
import AiReviewSetPage from './AiReviewSetPage'

type AiMode = 'document' | 'review'

export default function AiExamPage() {
  const [searchParams, setSearchParams] = useSearchParams()

  const mode: AiMode =
    searchParams.get('mode') === 'review' ? 'review' : 'document'

  function changeMode(nextMode: AiMode) {
    setSearchParams((current) => {
      const next = new URLSearchParams(current)
      next.set('mode', nextMode)
      return next
    })
  }

  return (
    <div className="ai-exam-page">
      <nav className="ai-exam-tabs" aria-label="Chế độ tạo đề tự động">
        <button
          type="button"
          className={mode === 'document' ? 'active' : ''}
          aria-current={mode === 'document' ? 'page' : undefined}
          onClick={() => changeMode('document')}
        >
          Tạo từ tài liệu
        </button>

        <button
          type="button"
          className={mode === 'review' ? 'active' : ''}
          aria-current={mode === 'review' ? 'page' : undefined}
          onClick={() => changeMode('review')}
        >
          Ôn tập câu sai
        </button>
      </nav>

      {mode === 'document' ? <AiGenerateQuestionsPage /> : <AiReviewSetPage />}
    </div>
  )
}
