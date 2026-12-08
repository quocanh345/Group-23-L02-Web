import { Link, useParams } from 'react-router'

export default function AttemptPendingPage() {
  const { id } = useParams<{ id: string }>()

  return (
    <section className="subjects-page">
      <header>
        <h1>Đã bắt đầu lượt làm bài</h1>
        <p>Lượt làm bài #{id} đã được tạo thành công.</p>
      </header>

      <div className="start-attempt-form">
        <p>
          Hệ thống đã ghi nhận lượt làm bài của bạn. Màn hình làm bài sẽ được
          tích hợp ở bước tiếp theo.
        </p>

        <Link to="/exams/start">← Quay lại chọn đề</Link>
      </div>
    </section>
  )
}
