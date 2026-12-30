import { GraduationCap } from 'lucide-react'
import studyOwl from '../assets/study-owl.svg'

export default function Hero() {
  return (
    <aside className="auth-hero" aria-label="EduQuiz">
      <div className="auth-brand">
        <span aria-hidden="true">
          <GraduationCap size={26} strokeWidth={2.1} />
        </span>
        EduQuiz
      </div>
      <div className="auth-intro">
        <img src={studyOwl} width="560" height="420" alt="" />
        <p className="auth-tagline">
          Học theo cách <span>của bạn</span>
        </p>
        <p className="auth-description">
          Tạo đề từ tài liệu với AI, luyện lại câu sai và theo dõi tiến bộ qua
          từng bài làm.
        </p>
      </div>
    </aside>
  )
}
