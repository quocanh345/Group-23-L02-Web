import { useEffect } from 'react'
import { useBlocker } from 'react-router'

type AttemptLeaveGuardProps = {
  active: boolean
  mode?: 'practice' | 'exam'
}

export default function AttemptLeaveGuard({
  active,
  mode = 'practice',
}: AttemptLeaveGuardProps) {
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      active && currentLocation.pathname !== nextLocation.pathname,
  )

  // Cảnh báo khi tải lại trang hoặc đóng tab
  useEffect(() => {
    if (!active) return

    function handleBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = true
    }

    window.addEventListener('beforeunload', handleBeforeUnload)

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload)
    }
  }, [active])

  if (blocker.state !== 'blocked') {
    return null
  }

  return (
    <div className="attempt-leave-overlay">
      <div
        className="attempt-leave-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="attempt-leave-title"
        aria-describedby="attempt-leave-description"
      >
        <h2 id="attempt-leave-title">Bạn muốn rời bài làm?</h2>

        <p id="attempt-leave-description">
          {mode === 'exam'
            ? 'Bạn đang trong quá trình thi thử. Nếu rời khỏi trang, đồng hồ vẫn tiếp tục tính thời gian trên hệ thống và bài làm có thể tự động nộp khi hết giờ.'
            : 'Bạn đang trong quá trình làm bài. Nếu rời khỏi trang, bài làm hiện tại có thể chưa được hoàn thành.'}
        </p>

        <div className="attempt-leave-actions">
          <button type="button" onClick={() => blocker.reset()}>
            Tiếp tục làm bài
          </button>

          <button
            type="button"
            className="attempt-leave-confirm"
            onClick={() => blocker.proceed()}
          >
            Rời trang
          </button>
        </div>
      </div>
    </div>
  )
}
