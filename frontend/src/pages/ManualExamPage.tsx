import { useEffect, useState } from 'react'
import { Link, useSearchParams, useNavigate } from 'react-router'
import { subjectsApi } from '../api/subjects'
import type { Subject } from '../api/types'
import QuestionSetForm from '../components/QuestionSetForm'

function parseSubjectId(value: string | null): number | null {
  if (!value || !/^[1-9]\d*$/.test(value)) return null

  const id = Number(value)
  return Number.isSafeInteger(id) ? id : null
}

export default function ManualExamPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()

  const initialSubjectId = parseSubjectId(searchParams.get('subjectId'))

  const [title, setTitle] = useState('')
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [subjectId, setSubjectId] = useState<number | null>(initialSubjectId)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [retryKey, setRetryKey] = useState(0)

  useEffect(() => {
    let active = true

    async function loadSubjects() {
      try {
        const response = await subjectsApi.getAll({
          page: 1,
          pageSize: 100,
          sort: 'name',
        })

        if (!active) return

        setSubjects(response.data)
      } catch (err) {
        if (!active) return

        setError(
          err instanceof Error
            ? err.message
            : 'Không thể tải danh sách môn học.',
        )
      } finally {
        if (active) setLoading(false)
      }
    }

    void loadSubjects()

    return () => {
      active = false
    }
  }, [retryKey])

  function handleSuccess() {
    if (subjectId === null) return

    navigate(`/subjects/${subjectId}/question-sets`)
  }

  function handleCancel() {
    if (subjectId !== null) {
      navigate(`/subjects/${subjectId}/question-sets`)
    } else {
      navigate('/subjects')
    }
  }

  const selectedSubject = subjects.find((subject) => subject.id === subjectId)

  return (
    <section className="subjects-page exam-page">
      <Link className="subject-back-link" to="/subjects">
        ← Quay lại danh sách môn học
      </Link>

      <header className="question-sets-heading">
        <div>
          <h1>Tạo đề thủ công</h1>
          <p>
            Chọn môn học, lọc câu hỏi theo chương hoặc chủ đề, sau đó tạo đề
            kiểm tra.
          </p>
        </div>
      </header>

      <QuestionSetForm
        key={selectedSubject?.id ?? 'empty'}
        subjectId={selectedSubject?.id ?? null}
        manual={{
          title,
          setTitle,
          subjectField: (
            <div>
              <label htmlFor="manual-exam-subject">Môn học *</label>

              {loading ? (
                <p role="status">Đang tải danh sách môn học...</p>
              ) : error ? (
                <div>
                  <p className="status-error" role="alert">
                    {error}
                  </p>

                  <button
                    type="button"
                    onClick={() => {
                      setLoading(true)
                      setError('')
                      setRetryKey((value) => value + 1)
                    }}
                  >
                    Thử lại
                  </button>
                </div>
              ) : (
                <select
                  id="manual-exam-subject"
                  className="manual-exam-polished-select"
                  value={selectedSubject ? subjectId! : ''}
                  onChange={(event) => {
                    const nextId = Number(event.target.value)

                    setSubjectId(
                      Number.isSafeInteger(nextId) && nextId > 0
                        ? nextId
                        : null,
                    )
                  }}
                >
                  <option value="">-- Chọn môn học --</option>

                  {subjects.map((subject) => (
                    <option key={subject.id} value={subject.id}>
                      {subject.name}
                    </option>
                  ))}
                </select>
              )}
              {!loading && !error && subjects.length === 0 && (
                <p>Chưa có môn học nào để tạo đề kiểm tra.</p>
              )}
            </div>
          ),
        }}
        onSuccess={handleSuccess}
        onCancel={handleCancel}
      />
    </section>
  )
}
