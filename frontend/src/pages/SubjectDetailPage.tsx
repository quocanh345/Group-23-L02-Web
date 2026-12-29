import { useCallback } from 'react'
import { Link, useParams } from 'react-router'
import { ArrowRight, BookOpen, CircleHelp, Files } from 'lucide-react'
import { subjectsApi } from '../api/subjects'
import { useBlockData } from '../hooks/useBlockData'
import BlockStatus from '../components/BlockStatus'
import { LibraryBack } from '../components/Library'
import studyOwl from '../assets/study-owl.svg'

export default function SubjectDetailPage() {
  const { id } = useParams()
  if (!id || !/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id)))
    return <p role="alert">Mã môn học không hợp lệ.</p>
  return <SubjectDetail key={id} id={Number(id)} />
}

function SubjectDetail({ id }: { id: number }) {
  const load = useCallback(
    async () => (await subjectsApi.getById(id)).data,
    [id],
  )
  const { data: subject, loading, error, reload } = useBlockData(load)
  return (
    <section className="study-page library">
      <LibraryBack to="/subjects">Danh sách môn học</LibraryBack>
      <BlockStatus loading={loading} error={error} onRetry={reload} />
      {subject && (
        <>
          <header className="library-hero">
            <div>
              <span>
                <BookOpen size={18} aria-hidden="true" />
                Môn học
              </span>
              <h1>{subject.name}</h1>
              {subject.description && <p>{subject.description}</p>}
            </div>
            <img src={studyOwl} width="560" height="420" alt="" />
          </header>
          <div className="library-destinations">
            <Link className="ui-card" to={`/subjects/${id}/questions`}>
              <span className="study-icon">
                <CircleHelp size={24} aria-hidden="true" />
              </span>
              <h2>Ngân hàng câu hỏi</h2>
              <p>Thêm từng câu hoặc nhập nhiều câu từ PDF và văn bản.</p>
              <strong>
                {subject.questionCount} câu hỏi{' '}
                <ArrowRight size={20} aria-hidden="true" />
              </strong>
            </Link>
            <Link className="ui-card" to={`/subjects/${id}/question-sets`}>
              <span className="study-icon cyan">
                <Files size={24} aria-hidden="true" />
              </span>
              <h2>Danh sách đề kiểm tra</h2>
              <p>Tạo đề, chọn bài để luyện tập hoặc chia sẻ với bạn bè.</p>
              <strong>
                {subject.questionSetCount} đề{' '}
                <ArrowRight size={20} aria-hidden="true" />
              </strong>
            </Link>
          </div>
        </>
      )}
    </section>
  )
}
