import { useEffect, useState, useRef } from 'react'
import type { FormEvent } from 'react'
import {
  CircleCheck,
  Files,
  FolderPlus,
  PlayCircle,
  Share2,
} from 'lucide-react'
import { LibraryBack, SetKind } from '../components/Library'
import BlockStatus from '../components/BlockStatus'
import LibraryQuestion from '../components/LibraryQuestion'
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

  if (!/^[A-Za-z0-9_-]{6,32}$/.test(trimmedCode))
    return (
      <section className="study-page library">
        <LibraryBack to="/subjects">Danh sách môn học</LibraryBack>
        <p role="alert">Mã chia sẻ không hợp lệ.</p>
      </section>
    )
  return <SharedQuestionSetContent key={trimmedCode} code={trimmedCode} />
}

function SharedQuestionSetContent({ code }: { code: string }) {
  const [retry, setRetry] = useState(0)
  const [invalid, setInvalid] = useState<'subject' | 'title' | null>(null)
  const saved = useRef<HTMLHeadingElement>(null)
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
  }, [code, retry])

  async function handleClone(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!preview || cloning) return

    setInvalid(null)
    const trimmedTitle = customTitle.trim()
    if (!trimmedTitle) {
      event.currentTarget
        .querySelector<HTMLInputElement>('#clone-set-title')
        ?.focus()
      setInvalid('title')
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
        event.currentTarget
          .querySelector<HTMLInputElement>('#clone-new-subject')
          ?.focus()
        setInvalid('subject')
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
      requestAnimationFrame(() => saved.current?.focus())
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

  if (loading || error || !preview)
    return (
      <section className="study-page library">
        <LibraryBack to="/subjects">Danh sách môn học</LibraryBack>
        <h1>{loading ? 'Đề chia sẻ' : 'Không mở được đề chia sẻ'}</h1>
        <BlockStatus
          loading={loading}
          error={error || 'Đề này không tồn tại hoặc đã ngừng chia sẻ.'}
          onRetry={() => {
            setLoading(true)
            setError('')
            setRetry((v) => v + 1)
          }}
        />
      </section>
    )
  return (
    <section className="study-page library">
      <LibraryBack to="/subjects">Danh sách môn học</LibraryBack>
      <header className="study-title library-set-heading">
        <div>
          <span className="library-tag">
            <Share2 size={15} aria-hidden="true" />
            Đề được chia sẻ
          </span>
          <h1>{preview.title}</h1>
          <div className="library-meta">
            <SetKind type={preview.type} />
            <span>{preview.subjectName}</span>
            <span>· {preview.questionCount} câu hỏi</span>
            {preview.imageCount > 0 && <span>· {preview.imageCount} ảnh</span>}
            <span>· Chia sẻ bởi {preview.authorName}</span>
          </div>
        </div>
        {preview.isOwner && preview.ownerSetId && (
          <Link
            className="ui-button ui-button-secondary"
            to={`/question-sets/${preview.ownerSetId}`}
          >
            Mở đề gốc của bạn
          </Link>
        )}
      </header>
      <div className="library-shared">
        {clonedSet ? (
          <section className="ui-card library-form library-saved" role="status">
            <h2 tabIndex={-1} ref={saved}>
              <CircleCheck size={21} aria-hidden="true" />
              Đã lưu bản sao
            </h2>
            <p>
              Đề <strong>{clonedSet.title}</strong> có {clonedSet.questionCount}{' '}
              câu hỏi. Bạn có thể chỉnh sửa bản sao độc lập với đề gốc.
            </p>
            <Link
              className="ui-button ui-button-primary"
              to={`/exams/start?subjectId=${clonedSet.subjectId}&setId=${clonedSet.id}`}
            >
              <PlayCircle size={18} aria-hidden="true" />
              Bắt đầu làm bài
            </Link>
            <Link
              className="ui-button ui-button-secondary"
              to={`/question-sets/${clonedSet.id}`}
            >
              Xem đề vừa lưu
            </Link>
          </section>
        ) : (
          <form
            className="ui-card library-form"
            noValidate
            onSubmit={handleClone}
            aria-busy={cloning}
            onChange={() => {
              setCloneError('')
              setInvalid(null)
            }}
          >
            <h2>
              <Files size={20} aria-hidden="true" />
              Lưu bản sao
            </h2>
            {subjects.length > 0 && (
              <fieldset className="library-choice" disabled={cloning}>
                <legend>Nơi lưu đề</legend>
                <div>
                  <label>
                    <input
                      type="radio"
                      name="destinationMode"
                      checked={destinationMode === 'existing'}
                      onChange={() => setDestinationMode('existing')}
                    />
                    Môn có sẵn
                  </label>
                  <label>
                    <input
                      type="radio"
                      name="destinationMode"
                      checked={destinationMode === 'new'}
                      onChange={() => setDestinationMode('new')}
                    />
                    Môn mới
                  </label>
                </div>
              </fieldset>
            )}
            {destinationMode === 'existing' && subjects.length > 0 ? (
              <div>
                <label htmlFor="clone-subject-select">Chọn môn học</label>
                <select
                  className="ui-input"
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
                  className="ui-input"
                  id="clone-new-subject"
                  aria-invalid={invalid === 'subject'}
                  aria-describedby={
                    invalid === 'subject' ? 'clone-error' : undefined
                  }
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
                className="ui-input"
                id="clone-set-title"
                aria-invalid={invalid === 'title'}
                aria-describedby={
                  invalid === 'title' ? 'clone-error' : undefined
                }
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
              <p id="clone-error" className="status-error" role="alert">
                {cloneError}
              </p>
            )}

            <button
              className="ui-button ui-button-primary"
              type="submit"
              disabled={cloning}
            >
              <FolderPlus size={18} aria-hidden="true" />
              {cloning ? 'Đang lưu…' : 'Lưu đề về tài khoản'}
            </button>
          </form>
        )}
        <section className="library-preview">
          <h2>
            Xem trước {preview.previewQuestions.length}/{preview.questionCount}{' '}
            câu hỏi
          </h2>
          <p className="library-note">
            Đáp án và lời giải sẽ hiển thị sau khi bạn lưu đề.
          </p>
          <div className="library-questions">
            {preview.previewQuestions.map((question) => (
              <article
                className="ui-card library-question"
                key={question.position}
              >
                <LibraryQuestion
                  preview={question}
                  number={question.position}
                />
              </article>
            ))}
          </div>
        </section>
      </div>
    </section>
  )
}
