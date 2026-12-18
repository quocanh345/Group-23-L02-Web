
import { useEffect } from 'react'
import { useBlocker } from 'react-router'

type AttemptLeaveGuardProps = {
    active: boolean
}

export default function AttemptLeaveGuard({
    active,
}: AttemptLeaveGuardProps) {
    const blocker = useBlocker(
        ({ currentLocation, nextLocation }) =>
            active &&
            currentLocation.pathname !== nextLocation.pathname,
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
            window.removeEventListener(
                'beforeunload',
                handleBeforeUnload,
            )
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
                <h2 id="attempt-leave-title">
                    Bạn muốn rời bài làm?
                </h2>

                <p id="attempt-leave-description">
                    Bạn đang trong quá trình làm bài.
                    Nếu rời khỏi trang, bài làm hiện tại
                    có thể chưa được hoàn thành.
                </p>

                <div className="attempt-leave-actions">
                    <button
                        type="button"
                        onClick={() => blocker.reset()}
                    >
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
