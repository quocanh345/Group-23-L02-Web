import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { subjectsApi } from '../api/subjects'
import type { Subject } from '../api/types'

export default function SubjectDetailPage() {
  const { id } = useParams<{ id: string }>()
  const [subject, setSubject] = useState<Subject | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true

    if (!id || !/^[1-9]\d*$/.test(id)) {
      return
    }

    subjectsApi
      .getById(Number(id))
      .then((response) => {
        if (!active) return
        setSubject(response.data)
        setLoading(false)
      })
      .catch((err: unknown) => {
        if (!active) return
        setError(err instanceof Error ? err.message : 'Không thể tải môn học')
        setLoading(false)
      })

    return () => {
      active = false
    }
  }, [id])

  if (!id || !/^[1-9]\d*$/.test(id)) {
    return <p role="alert">Mã môn học không hợp lệ.</p>
  }

  if (loading) return <p role="status">Đang tải chi tiết môn học...</p>

  if (error) return <p role="alert">{error}</p>

  if (!subject) return <p>Không tìm thấy môn học.</p>

  return (
    <section className="subjects-page">
      <Link className="subject-back-link" to="/subjects">
        ← Quay lại danh sách
      </Link>
      <div className="subject-card">
        <h1>{subject.name}</h1>
        <p>{subject.description || 'Chưa có mô tả.'}</p>
        <p>Số câu hỏi: {subject.questionCount}</p>
        <p>Số đề thi: {subject.questionSetCount}</p>
      </div>

      <div className="subject-detail-actions">
        <Link
          className="question-bank-link"
          to={`/subjects/${subject.id}/questions`}
        >
          Ngân hàng câu hỏi
        </Link>

        <Link
          className="question-bank-link"
          to={`/subjects/${subject.id}/question-sets`}
        >
          Ngân hàng đề
        </Link>
      </div>
    </section>
  )
}
