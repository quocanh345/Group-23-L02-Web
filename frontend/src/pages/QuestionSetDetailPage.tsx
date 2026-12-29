import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { questionSetsApi } from '../api/questionSets'
import type { QuestionSet } from '../api/types'
import LibraryQuestion from '../components/LibraryQuestion'
import { LibraryBack, LibraryEmpty, SetKind } from '../components/Library'
import BlockStatus from '../components/BlockStatus'
import ConfirmDialog from '../components/ConfirmDialog'
import {
  ChevronDown,
  Copy,
  Link2,
  PlayCircle,
  RefreshCw,
  Share2,
  Sparkles,
  Unlink,
} from 'lucide-react'
import AiSolveBatchPanel from '../components/AiSolveBatchPanel'

export default function QuestionSetDetailPage() {
  const { setId } = useParams<{ setId: string }>()
  const id = Number(setId)

  if (!Number.isSafeInteger(id) || id <= 0)
    return <p role="alert">Mã đề kiểm tra không hợp lệ.</p>
  return <SetDetail id={id} key={id} />
}
function SetDetail({ id }: { id: number }) {
  const [retry, setRetry] = useState(0)
  const [confirm, setConfirm] = useState<'regenerate' | 'disable' | null>(null)
  const [set, setSet] = useState<QuestionSet | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [shareBusy, setShareBusy] = useState(false)
  const [shareError, setShareError] = useState('')
  const [shareNotice, setShareNotice] = useState('')

  useEffect(() => {
    let active = true

    questionSetsApi
      .getById(id)
      .then((response) => {
        if (!active) return

        setSet(response.data)
        setError('')
        setLoading(false)
      })
      .catch((err: unknown) => {
        if (!active) return

        setError(
          err instanceof Error
            ? err.message
            : 'Không thể tải chi tiết đề kiểm tra.',
        )
        setLoading(false)
      })

    return () => {
      active = false
    }
  }, [id, retry])

  async function handleEnableShare(regenerate = false) {
    if (!set || shareBusy) return

    setShareBusy(true)
    setShareError('')
    setShareNotice('')

    try {
      const response = await questionSetsApi.share(set.id, { regenerate })
      setSet((prev) =>
        prev
          ? {
              ...prev,
              shareCode: response.data.shareCode,
              sharedAt: response.data.sharedAt,
            }
          : prev,
      )
      setShareNotice(
        regenerate
          ? 'Đã tạo mã chia sẻ mới. Liên kết cũ không còn hiệu lực.'
          : 'Đã bật chia sẻ đề! Hãy gửi liên kết hoặc mã cho bạn bè.',
      )
    } catch (err) {
      setShareError(
        err instanceof Error
          ? err.message
          : 'Không thể bật chia sẻ đề. Vui lòng thử lại.',
      )
    } finally {
      setShareBusy(false)
      setConfirm(null)
    }
  }

  async function handleDisableShare() {
    if (!set || shareBusy) return

    setShareBusy(true)
    setShareError('')
    setShareNotice('')

    try {
      await questionSetsApi.unshare(set.id)
      setSet((prev) =>
        prev
          ? {
              ...prev,
              shareCode: null,
              sharedAt: null,
            }
          : prev,
      )
      setShareNotice('Đã tắt chia sẻ cho đề này.')
    } catch (err) {
      setShareError(
        err instanceof Error
          ? err.message
          : 'Không thể tắt chia sẻ. Vui lòng thử lại.',
      )
    } finally {
      setShareBusy(false)
      setConfirm(null)
    }
  }

  async function handleCopyText(text: string, label: string) {
    setShareNotice('')
    setShareError('')

    try {
      await navigator.clipboard.writeText(text)
      setShareNotice(`Đã sao chép ${label}!`)
    } catch {
      setShareError(
        'Trình duyệt không cho phép sao chép tự động. Hãy chọn và sao chép thủ công.',
      )
    }
  }

  if (!set)
    return (
      <section className="study-page library">
        <LibraryBack to="/subjects">Danh sách môn học</LibraryBack>
        <BlockStatus
          loading={loading}
          error={error}
          onRetry={() => {
            setError('')
            setLoading(true)
            setRetry((v) => v + 1)
          }}
        />
      </section>
    )
  const questions = [...set.questions].sort((a, b) => a.position - b.position)
  const url = `${window.location.origin}/shared/${set.shareCode}`
  const regenerate = confirm === 'regenerate'
  return (
    <section className="study-page library">
      <LibraryBack to={`/subjects/${set.subjectId}/question-sets`}>
        Danh sách đề kiểm tra
      </LibraryBack>
      <header className="study-title library-set-heading">
        <div>
          <h1>{set.title}</h1>
          <div className="library-meta">
            <SetKind type={set.type} />
            <span>{set.questionCount} câu hỏi</span>
          </div>
        </div>
        {set.questionCount > 0 && (
          <Link
            className="ui-button ui-button-primary"
            to={`/exams/start?subjectId=${set.subjectId}&setId=${set.id}`}
          >
            <PlayCircle size={19} aria-hidden="true" />
            Bắt đầu làm bài
          </Link>
        )}
      </header>
      <section className="ui-card library-share" aria-label="Chia sẻ đề">
        <div className="study-card-heading">
          <div>
            <h2>
              <Share2 size={19} aria-hidden="true" />
              {set.shareCode ? 'Đang chia sẻ đề' : 'Chia sẻ đề'}
            </h2>
            <p className="library-note">
              {!set.questionCount
                ? 'Thêm câu hỏi vào đề để có thể chia sẻ.'
                : 'Người nhận có thể xem trước và lưu một bản sao độc lập.'}
            </p>
          </div>
          {!set.shareCode && (
            <button
              type="button"
              className="ui-button ui-button-secondary"
              disabled={shareBusy || !set.questionCount}
              onClick={() => void handleEnableShare()}
            >
              <Link2 size={18} aria-hidden="true" />
              {shareBusy ? 'Đang tạo…' : 'Tạo liên kết'}
            </button>
          )}
          {set.shareCode && (
            <div className="library-actions">
              <button
                type="button"
                className="ui-button ui-button-ghost"
                disabled={shareBusy}
                onClick={() => setConfirm('regenerate')}
              >
                <RefreshCw size={16} aria-hidden="true" />
                Đổi mã
              </button>
              <button
                type="button"
                className="ui-button ui-button-ghost library-delete"
                disabled={shareBusy}
                onClick={() => setConfirm('disable')}
              >
                <Unlink size={16} aria-hidden="true" />
                Tắt chia sẻ
              </button>
            </div>
          )}
        </div>
        {set.shareCode && (
          <div className="library-copy">
            <div>
              <input
                className="ui-input"
                readOnly
                aria-label="Liên kết chia sẻ đề"
                value={url}
                onFocus={(e) => e.currentTarget.select()}
              />
              <button
                className="ui-button ui-button-secondary"
                type="button"
                disabled={shareBusy}
                onClick={() => void handleCopyText(url, 'liên kết')}
              >
                <Copy size={16} aria-hidden="true" />
                Sao chép liên kết
              </button>
            </div>
            <div>
              <input
                className="ui-input"
                readOnly
                aria-label="Mã chia sẻ"
                value={set.shareCode}
                onFocus={(e) => e.currentTarget.select()}
              />
              <button
                className="ui-button ui-button-secondary"
                type="button"
                disabled={shareBusy}
                onClick={() =>
                  void handleCopyText(set.shareCode ?? '', 'mã chia sẻ')
                }
              >
                <Copy size={16} aria-hidden="true" />
                Sao chép mã
              </button>
            </div>
          </div>
        )}
        {shareNotice && <p role="status">{shareNotice}</p>}
        {shareError && (
          <p role="alert" className="status-error">
            {shareError}
          </p>
        )}
      </section>
      <ConfirmDialog
        open={!!confirm}
        title={regenerate ? 'Đổi mã chia sẻ?' : 'Tắt chia sẻ đề?'}
        description="Mã và liên kết hiện tại sẽ ngừng hoạt động. Người đã lưu đề vẫn giữ được bản sao của họ."
        confirmLabel={regenerate ? 'Đổi mã' : 'Tắt chia sẻ'}
        tone="danger"
        loading={shareBusy}
        onCancel={() => setConfirm(null)}
        onConfirm={() =>
          void (regenerate ? handleEnableShare(true) : handleDisableShare())
        }
      />
      {questions.length ? (
        <>
          <details className="ui-card library-solver">
            <summary>
              <Sparkles size={20} aria-hidden="true" />
              Giải đề bằng AI
              <ChevronDown size={18} aria-hidden="true" />
            </summary>
            <AiSolveBatchPanel
              key={set.id}
              setId={set.id}
              questions={questions}
              onExplanationSaved={(questionId, explanation) => {
                setSet((current) => {
                  if (!current) return current

                  return {
                    ...current,
                    questions: current.questions.map((question) =>
                      question.id === questionId
                        ? { ...question, explanation }
                        : question,
                    ),
                  }
                })
              }}
              onQuestionUpdated={(updatedQuestion) => {
                setSet((current) => {
                  if (!current) return current

                  return {
                    ...current,
                    questions: current.questions.map((question) =>
                      question.id === updatedQuestion.id
                        ? {
                            ...updatedQuestion,
                            position: question.position,
                          }
                        : question,
                    ),
                  }
                })
              }}
            />
          </details>
          <div className="library-questions">
            {questions.map((question, index) => (
              <article className="ui-card library-question" key={question.id}>
                <LibraryQuestion question={question} number={index + 1} />
              </article>
            ))}
          </div>
        </>
      ) : (
        <LibraryEmpty
          title="Đề chưa có câu hỏi"
          description="Quay lại danh sách đề và chọn Sửa đề để thêm câu hỏi."
        />
      )}
    </section>
  )
}
