import { useEffect } from 'react'
import { useBlocker } from 'react-router'
import ConfirmDialog from './ConfirmDialog'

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
    <ConfirmDialog
      open
      role="alertdialog"
      title="Bạn muốn rời bài làm?"
      description={
        mode === 'exam'
          ? 'Bạn đang trong quá trình thi thử. Nếu rời khỏi trang, đồng hồ vẫn tiếp tục tính thời gian trên hệ thống và bài làm có thể tự động nộp khi hết giờ.'
          : 'Bạn đang trong quá trình làm bài. Nếu rời khỏi trang, bài làm hiện tại có thể chưa được hoàn thành.'
      }
      cancelLabel="Tiếp tục làm bài"
      confirmLabel="Rời trang"
      tone="danger"
      onCancel={blocker.reset}
      onConfirm={blocker.proceed}
    />
  )
}
