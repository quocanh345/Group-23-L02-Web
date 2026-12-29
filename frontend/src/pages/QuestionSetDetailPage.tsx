import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { questionSetsApi } from '../api/questionSets'
import type { QuestionSet } from '../api/types'
import QuestionImages from '../components/QuestionImages'
import AiSolveBatchPanel from '../components/AiSolveBatchPanel'

export default function QuestionSetDetailPage() {
  const { setId } = useParams<{ setId: string }>()
  const id = Number(setId)

  const [set, setSet] = useState<QuestionSet | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [shareBusy, setShareBusy] = useState(false)
  const [shareError, setShareError] = useState('')
  const [shareNotice, setShareNotice] = useState('')

  useEffect(() => {
    if (!Number.isSafeInteger(id) || id <= 0) return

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
  }, [id])

  async function handleEnableShare(regenerate = false) {
    if (!set || shareBusy) return

    if (
      regenerate &&
      !window.confirm(
        'Đổi mã mới sẽ làm link chia sẻ cũ ngừng hoạt động. Người đã lưu bản sao vẫn giữ nguyên đề của họ. Bạn muốn tiếp tục?',
      )
    ) {
      return
    }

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
          ? 'Đã tạo mã chia sẻ mới. Link cũ không còn hiệu lực.'
          : 'Đã bật chia sẻ đề! Hãy gửi link hoặc mã cho bạn bè.',
      )
    } catch (err) {
      setShareError(
        err instanceof Error
          ? err.message
          : 'Không thể bật chia sẻ đề. Vui lòng thử lại.',
      )
    } finally {
      setShareBusy(false)
    }
  }

  async function handleDisableShare() {
    if (!set || shareBusy) return

    const confirmed = window.confirm(
      'Tắt chia sẻ sẽ vô hiệu hóa link hiện tại. Người đã lưu đề trước đó vẫn giữ nguyên bản sao của họ. Tiếp tục?',
    )
    if (!confirmed) return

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
    }
  }

  async function handleCopyText(text: string, label: string) {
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

  if (!Number.isSafeInteger(id) || id <= 0) {
    return <p role="alert">Mã đề kiểm tra không hợp lệ.</p>
  }

  if (loading) {
    return <p role="status">Đang tải chi tiết đề kiểm tra...</p>
  }

  if (error) {
    return <p role="alert">{error}</p>
  }

  if (!set) {
    return <p>Không tìm thấy đề kiểm tra.</p>
  }

  const questions = [...set.questions].sort((a, b) => a.position - b.position)
  const shareUrl = set.shareCode
    ? `${window.location.origin}/shared/${set.shareCode}`
    : ''

  return (
    <section className="subjects-page question-set-detail-page">
      <Link to={`/subjects/${set.subjectId}/question-sets`}>
        ← Quay lại danh sách đề
      </Link>

      <header className="question-set-detail-heading">
        <h1>{set.title}</h1>

        <p>
          Loại đề:{' '}
          {set.type === 'manual'
            ? 'Thủ công'
            : set.type === 'ai'
              ? 'AI'
              : 'Ôn tập'}
        </p>

        <p>Số câu hỏi: {set.questionCount}</p>
      </header>

      <section className="question-set-share-box" aria-label="Chia sẻ đề">
        <div className="question-set-share-header">
          <div>
            <h2>Chia sẻ đề cho bạn bè</h2>
            <p>
              Người nhận mở link hoặc nhập mã để xem trước và lưu một bản sao
              độc lập về tài khoản của họ.
            </p>
          </div>

          {!set.shareCode && (
            <button
              type="button"
              className="question-set-create-button"
              disabled={shareBusy || set.questionCount === 0}
              onClick={() => void handleEnableShare(false)}
            >
              {shareBusy ? 'Đang tạo...' : 'Tạo link chia sẻ'}
            </button>
          )}
        </div>

        {set.questionCount === 0 && (
          <p className="question-set-share-hint">
            Đề chưa có câu hỏi nào nên chưa thể chia sẻ.
          </p>
        )}

        {set.shareCode && (
          <div className="question-set-share-active">
            <div className="question-set-share-link-row">
              <input
                type="text"
                readOnly
                value={shareUrl}
                aria-label="Liên kết chia sẻ đề"
                onFocus={(event) => event.currentTarget.select()}
              />
              <button
                type="button"
                className="question-set-create-button"
                disabled={shareBusy}
                onClick={() => void handleCopyText(shareUrl, 'link chia sẻ')}
              >
                Sao chép link
              </button>
            </div>

            <div className="question-set-share-meta">
              <span>
                Mã chia sẻ: <strong>{set.shareCode}</strong>
              </span>

              <div className="question-set-share-actions">
                <button
                  type="button"
                  className="question-set-detail-link"
                  disabled={shareBusy}
                  onClick={() =>
                    void handleCopyText(set.shareCode ?? '', 'mã chia sẻ')
                  }
                >
                  Sao chép mã
                </button>

                <button
                  type="button"
                  className="question-set-edit-button"
                  disabled={shareBusy}
                  onClick={() => void handleEnableShare(true)}
                >
                  Đổi mã mới
                </button>

                <button
                  type="button"
                  className="question-set-delete-button"
                  disabled={shareBusy}
                  onClick={() => void handleDisableShare()}
                >
                  Tắt chia sẻ
                </button>
              </div>
            </div>
          </div>
        )}

        {shareNotice && (
          <p className="question-set-share-notice" role="status">
            {shareNotice}
          </p>
        )}

        {shareError && (
          <p className="status-error" role="alert">
            {shareError}
          </p>
        )}
      </section>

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

      <div className="question-set-detail-list">
        {questions.map((question, index) => (
          <article className="question-set-detail-card" key={question.id}>
            <h2>
              Câu {index + 1}: {question.content}
            </h2>

            <p>
              Độ khó:{' '}
              {question.difficulty === 'easy'
                ? 'Dễ'
                : question.difficulty === 'medium'
                  ? 'Trung bình'
                  : 'Khó'}
            </p>

            {question.topic && <p>Chủ đề: {question.topic}</p>}

            <QuestionImages
              images={question.images}
              questionLabel={`câu ${index + 1}`}
            />

            <ul>
              {[...question.options]
                .sort((a, b) => a.position - b.position)
                .map((option, optionIndex) => (
                  <li
                    key={option.id}
                    className={
                      option.isCorrect ? 'question-set-correct-option' : ''
                    }
                  >
                    <span>
                      {String.fromCharCode(65 + optionIndex)}. {option.content}
                    </span>

                    {option.isCorrect && <strong> ✓ Đáp án đúng</strong>}
                  </li>
                ))}
            </ul>

            {question.explanation && (
              <p className="question-set-explanation">
                <strong>Giải thích:</strong> {question.explanation}
              </p>
            )}
          </article>
        ))}
      </div>
    </section>
  )
}
