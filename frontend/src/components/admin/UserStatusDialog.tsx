import { useEffect, useRef } from 'react'
import type { User } from '../../api/types'

type UserStatusDialogProps = {
  // null: hộp đang đóng
  target: User | null
  saving: boolean
  onConfirm: () => void
  onCancel: () => void
}

// Hộp xác nhận khóa hoặc mở khóa một tài khoản.
// Dùng thẻ <dialog> có sẵn của trình duyệt: tự giữ focus bên trong và đóng bằng Esc.
export default function UserStatusDialog({
  target,
  saving,
  onConfirm,
  onCancel,
}: UserStatusDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const initialFocusRef = useRef<HTMLButtonElement>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    const dialog = dialogRef.current

    if (!dialog) return

    if (target && !dialog.open) {
      const activeElement = document.activeElement
      previousFocusRef.current =
        activeElement instanceof HTMLElement ? activeElement : null
      dialog.showModal()
    } else if (!target && dialog.open) {
      dialog.close()
      const focusTarget = previousFocusRef.current
      previousFocusRef.current = null
      if (focusTarget && document.contains(focusTarget)) {
        focusTarget.focus()
      }
    }
  }, [target])

  useEffect(
    () => () => {
      const dialog = dialogRef.current
      if (dialog?.open) dialog.close()

      const focusTarget = previousFocusRef.current
      previousFocusRef.current = null
      if (focusTarget && document.contains(focusTarget)) {
        focusTarget.focus()
      }
    },
    [],
  )

  useEffect(() => {
    if (target) initialFocusRef.current?.focus()
  }, [target])

  const locking = target?.status !== 'locked'

  return (
    <dialog
      ref={dialogRef}
      className="admin-status-dialog"
      aria-labelledby="admin-status-dialog-title"
      aria-describedby="admin-status-dialog-description"
      onCancel={(event) => {
        // Esc: tự xử lý để không đóng hộp khi đang gửi yêu cầu
        event.preventDefault()

        if (!saving) onCancel()
      }}
    >
      {target && (
        <>
          <h2 id="admin-status-dialog-title">
            {locking ? 'Khóa tài khoản?' : 'Mở khóa tài khoản?'}
          </h2>

          <div id="admin-status-dialog-description">
            <p className="admin-status-dialog-user">
              <strong>{target.fullName}</strong>
              <span>{target.email}</span>
            </p>

            {locking ? (
              <>
                <p>Sau khi khóa, người này:</p>
                <ul>
                  <li>Bị đăng xuất ngay trên mọi thiết bị đang đăng nhập.</li>
                  <li>
                    Không đăng nhập lại được, kể cả bằng Google, cho tới khi
                    được mở khóa.
                  </li>
                </ul>
                <p>Môn học, đề và lịch sử làm bài vẫn được giữ nguyên.</p>

                {target.role === 'admin' && (
                  <p className="admin-status-dialog-note">
                    Đây là tài khoản quản trị viên.
                  </p>
                )}
              </>
            ) : (
              <>
                <p>Sau khi mở khóa, người này:</p>
                <ul>
                  <li>Đăng nhập lại được bằng mật khẩu hoặc Google.</li>
                  <li>
                    Phải đăng nhập lại, vì các phiên cũ đã bị thu hồi khi khóa.
                  </li>
                </ul>
              </>
            )}
          </div>

          <div className="admin-status-dialog-actions">
            <button
              ref={initialFocusRef}
              type="button"
              disabled={saving}
              onClick={onCancel}
            >
              Hủy
            </button>

            <button
              type="button"
              className={
                locking
                  ? 'admin-status-dialog-confirm lock'
                  : 'admin-status-dialog-confirm unlock'
              }
              disabled={saving}
              onClick={onConfirm}
            >
              {saving
                ? locking
                  ? 'Đang khóa...'
                  : 'Đang mở khóa...'
                : locking
                  ? 'Khóa tài khoản'
                  : 'Mở khóa'}
            </button>
          </div>
        </>
      )}
    </dialog>
  )
}
