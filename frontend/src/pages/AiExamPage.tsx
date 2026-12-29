import {
  Link,
  Navigate,
  NavLink,
  useLocation,
  useSearchParams,
} from 'react-router'
import AiGenerateQuestionsPage from './AiGenerateQuestionsPage'
import AiReviewSetPage from './AiReviewSetPage'

export function LegacyAiExamRedirect() {
  const [params] = useSearchParams()
  const mode = params.get('mode') === 'review' ? 'review' : 'document'
  const query = new URLSearchParams(params)
  query.delete('mode')
  return (
    <Navigate
      replace
      to={{ pathname: '/exam/auto/' + mode, search: query.toString() }}
    />
  )
}

export default function AiExamPage({ mode }: { mode: 'document' | 'review' }) {
  const { search } = useLocation()
  return (
    <div className="subjects-page exam-page">
      <Link className="subject-back-link" to="/subjects">
        ← Quay lại danh sách môn học
      </Link>
      <header className="question-sets-heading">
        <div>
          <h1>Tạo đề tự động</h1>
          <p>
            {mode === 'document'
              ? 'Sinh câu hỏi trắc nghiệm từ nội dung tài liệu học tập.'
              : 'Ôn tập từ những câu hỏi bạn thường làm sai.'}
          </p>
        </div>
      </header>
      <nav className="ai-exam-tabs" aria-label="Chế độ tạo đề tự động">
        <NavLink to={{ pathname: '/exam/auto/document', search }}>
          Tạo từ tài liệu
        </NavLink>
        <NavLink to={{ pathname: '/exam/auto/review', search }}>
          Ôn tập câu sai
        </NavLink>
      </nav>
      {mode === 'document' ? <AiGenerateQuestionsPage /> : <AiReviewSetPage />}
    </div>
  )
}
