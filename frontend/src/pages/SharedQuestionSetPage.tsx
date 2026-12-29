import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useParams } from 'react-router'

import { questionSetsApi } from '../api/questionSets'
import { subjectsApi } from '../api/subjects'
import type {
  QuestionSet,
  SharedQuestionSetPreview,
  Subject,
} from '../api/types'

type DestinationMode = 'existing' | 'new'

export default function SharedQuestionSetPage() {
  const { code = '' } = useParams<{ code: string }>()
  const trimmedCode = code.trim()

  if (!trimmedCode) {
    return (
      <section className="subjects-page shared-set-page">
        <Link to="/subjects">← Về danh sách môn học</Link>
        <div className="shared-set-error-card" role="alert">
          <h1>Không mở được đề chia sẻ</h1>
          <p>Mã chia sẻ không hợp lệ.</p>
        </div>
      </section>
    )
  }

  return <SharedQuestionSetContent key={trimmedCode} code={trimmedCode} />
}

function SharedQuestionSetContent({ code }: { code: string }) {
  const [preview, setPreview] = useState<SharedQuestionSetPreview | null>(null)
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [destinationMode, setDestinationMode] =
    useState<DestinationMode>('existing')
  const [selectedSubjectId, setSelectedSubjectId] = useState('')
  const [newSubjectName, setNewSubjectName] = useState('')
  const [customTitle, setCustomTitle] = useState('')

  const [cloning, setCloning] = useState(false)
  const [cloneError, setCloneError] = useState('')
  const [clonedSet, setClonedSet] = useState<QuestionSet | null>(null)

  useEffect(() => {
    let active = true

    Promise.all([
      questionSetsApi.getShared(code),
      subjectsApi.getAll({ page: 1, pageSize: 100 }),
    ])
      .then(([sharedRes, subjectsRes]) => {
        if (!active) return

        const sharedData = sharedRes.data
        const subjectList = subjectsRes.data

        setPreview(sharedData)
        setSubjects(subjectList)
        setCustomTitle(sharedData.title)
        setNewSubjectName(sharedData.subjectName)

        if (subjectList.length > 0) {
          setDestinationMode('existing')
          setSelectedSubjectId(String(subjectList[0].id))
        } else {
          setDestinationMode('new')
          setSelectedSubjectId('')
        }

        setLoading(false)
      })
      .catch((err: unknown) => {
        if (!active) return

        setError(
          err instanceof Error
            ? err.message
            : 'Không thể tải thông tin đề chia sẻ.',
        )
        setLoading(false)
      })

    return () => {
      active = false
    }
  }, [code])

  async function handleClone(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!preview || cloning) return

    const trimmedTitle = customTitle.trim()
    if (!trimmedTitle) {
      setCloneError('Vui lòng nhập tên đề muốn lưu.')
      return
    }

    const payload: {
      subjectId?: number
      newSubjectName?: string
      title: string
    } = {
      title: trimmedTitle,
    }

    if (destinationMode === 'existing') {
      const parsedSubjectId = Number(selectedSubjectId)
      if (!Number.isSafeInteger(parsedSubjectId) || parsedSubjectId <= 0) {
        setCloneError('Vui lòng chọn môn học để lưu đề.')
        return
      }
      payload.subjectId = parsedSubjectId
    } else {
      const trimmedSubject = newSubjectName.trim()
      if (!trimmedSubject) {
        setCloneError('Vui lòng nhập tên môn học mới.')
        return
      }
      payload.newSubjectName = trimmedSubject
    }

    setCloning(true)
    setCloneError('')

    try {
      const response = await questionSetsApi.cloneShared(
        preview.shareCode,
        payload,
      )
      setClonedSet(response.data)
    } catch (err) {
      setCloneError(
        err instanceof Error
          ? err.message
          : 'Không thể lưu bản sao đề. Vui lòng thử lại.',
      )
    } finally {
      setCloning(false)
    }
  }

  if (loading) {
    return <p role="status">Đang tải thông tin đề được chia sẻ...</p>
  }

  if (error || !preview) {
    return (
      <section className="subjects-page shared-set-page">
        <Link to="/subjects">← Về danh sách môn học</Link>
        <div className="shared-set-error-card" role="alert">
          <h1>Không mở được đề chia sẻ</h1>
          <p>{error || 'Đề chia sẻ không tồn tại hoặc đã ngừng chia sẻ.'}</p>
        </div>
      </section>
    )
  }

  return (
    <section className="subjects-page shared-set-page">
      <Link to="/subjects">← Về danh sách môn học</Link>

      <header className="question-set-detail-heading">
        <span className="question-set-shared-badge">Đề được chia sẻ</span>
        <h1>{preview.title}</h1>
        <p>
          Môn học gốc: <strong>{preview.subjectName}</strong> · Chia sẻ bởi:{' '}
          <strong>{preview.authorName}</strong>
        </p>
        <p>
          Loại đề:{' '}
          {preview.type === 'manual'
            ? 'Thủ công'
            : preview.type === 'ai'
              ? 'AI'
              : 'Ôn tập'}{' '}
          · Số câu hỏi: <strong>{preview.questionCount}</strong>
          {preview.imageCount > 0 && (
            <>
              {' '}
              · Hình minh họa: <strong>{preview.imageCount}</strong>
            </>
          )}
        </p>
      </header>

      {preview.isOwner && preview.ownerSetId && (
        <div className="shared-set-owner-banner">
          <p>Đây là đề do chính bạn tạo và chia sẻ.</p>
          <Link
            className="question-set-detail-link"
            to={`/question-sets/${preview.ownerSetId}`}
          >
            Mở đề gốc của bạn
          </Link>
        </div>
      )}

      {clonedSet ? (
        <section className="shared-set-success-card" role="status">
          <h2>Đã lưu bản sao đề thành công!</h2>
          <p>
            Đề <strong>{clonedSet.title}</strong> ({clonedSet.questionCount} câu
            hỏi) đã được sao chép vào tài khoản của bạn. Bạn có thể ôn tập, thi
            thử hoặc dùng AI giải thích độc lập hoàn toàn với đề gốc.
          </p>

          <div className="shared-set-success-actions">
            <Link
              className="question-set-create-button shared-set-primary-link"
              to={`/exams/start?subjectId=${clonedSet.subjectId}&setId=${clonedSet.id}`}
            >
              Bắt đầu làm bài ngay
            </Link>

            <Link
              className="question-set-detail-link"
              to={`/question-sets/${clonedSet.id}`}
            >
              Xem chi tiết đề vừa lưu
            </Link>
          </div>
        </section>
      ) : (
        <form
          className="question-set-form shared-set-clone-form"
          onSubmit={handleClone}
        >
          <h2>Lưu đề về tài khoản của bạn</h2>

          <div className="shared-set-mode-tabs">
            {subjects.length > 0 && (
              <label className="shared-set-mode-option">
                <input
                  type="radio"
                  name="destinationMode"
                  checked={destinationMode === 'existing'}
                  onChange={() => setDestinationMode('existing')}
                  disabled={cloning}
                />
                <span>Lưu vào môn có sẵn</span>
              </label>
            )}

            <label className="shared-set-mode-option">
              <input
                type="radio"
                name="destinationMode"
                checked={destinationMode === 'new'}
                onChange={() => setDestinationMode('new')}
                disabled={cloning}
              />
              <span>Tạo môn học mới</span>
            </label>
          </div>

          {destinationMode === 'existing' && subjects.length > 0 ? (
            <div>
              <label htmlFor="clone-subject-select">Chọn môn học</label>
              <select
                id="clone-subject-select"
                value={selectedSubjectId}
                onChange={(event) => setSelectedSubjectId(event.target.value)}
                disabled={cloning}
              >
                {subjects.map((subject) => (
                  <option key={subject.id} value={subject.id}>
                    {subject.name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label htmlFor="clone-new-subject">Tên môn học mới</label>
              <input
                id="clone-new-subject"
                type="text"
                maxLength={150}
                value={newSubjectName}
                onChange={(event) => setNewSubjectName(event.target.value)}
                placeholder="Ví dụ: Mạng máy tính"
                disabled={cloning}
                required
              />
            </div>
          )}

          <div>
            <label htmlFor="clone-set-title">Tên đề sau khi lưu</label>
            <input
              id="clone-set-title"
              type="text"
              maxLength={200}
              value={customTitle}
              onChange={(event) => setCustomTitle(event.target.value)}
              placeholder="Nhập tên đề"
              disabled={cloning}
              required
            />
          </div>

          {cloneError && (
            <p className="status-error" role="alert">
              {cloneError}
            </p>
          )}

          <div className="shared-set-clone-submit">
            <button
              type="submit"
              className="question-set-create-button"
              disabled={cloning}
            >
              {cloning ? 'Đang lưu bản sao...' : 'Lưu đề về tài khoản'}
            </button>
          </div>
        </form>
      )}

      <section className="shared-set-preview-section">
        <h2>
          Xem trước nội dung đề ({preview.previewQuestions.length}/
          {preview.questionCount} câu)
        </h2>
        <p className="shared-set-preview-note">
          Đáp án đúng và giải thích được ẩn ở chế độ xem trước. Lưu đề về tài
          khoản để làm bài và xem đầy đủ đáp án.
        </p>

        <div className="question-set-detail-list">
          {preview.previewQuestions.map((question) => (
            <article
              className="question-set-detail-card"
              key={question.position}
            >
              <h3>
                Câu {question.position}: {question.content}
              </h3>

              <p>
                Độ khó:{' '}
                {question.difficulty === 'easy'
                  ? 'Dễ'
                  : question.difficulty === 'medium'
                    ? 'Trung bình'
                    : 'Khó'}
                {question.topic && <> · Chủ đề: {question.topic}</>}
                {question.imageCount > 0 && (
                  <> · Có {question.imageCount} hình minh họa</>
                )}
              </p>

              <ul>
                {question.options.map((option, optionIndex) => (
                  <li key={option.position}>
                    {String.fromCharCode(65 + optionIndex)}. {option.content}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>
    </section>
  )
}
