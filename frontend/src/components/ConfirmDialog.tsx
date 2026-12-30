import { useLayoutEffect, useRef, useId, type ReactNode } from 'react'
import { X } from 'lucide-react'

interface ConfirmDialogProps {
  open: boolean
  role?: 'dialog' | 'alertdialog'
  title: string
  description?: string
  children?: ReactNode
  confirmLabel?: string
  cancelLabel?: string
  tone?: 'primary' | 'danger'
  loading?: boolean
  onConfirm: () => void
  onCancel: () => void
}

export default function ConfirmDialog({
  open,
  role,
  title,
  description,
  children,
  confirmLabel = 'Xác nhận',
  cancelLabel = 'Hủy',
  tone = 'primary',
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const initialFocus = useRef<HTMLButtonElement>(null)
  const confirmButton = useRef<HTMLButtonElement>(null)
  const previousFocus = useRef<HTMLElement | null>(null)
  const titleId = useId()
  const descriptionId = useId()

  useLayoutEffect(() => {
    const element = dialog.current
    if (!element) return

    if (open && !element.open) {
      const activeElement = document.activeElement
      previousFocus.current =
        activeElement instanceof HTMLElement ? activeElement : null
      element.showModal()
      initialFocus.current?.focus()
      return
    }

    if (!open && element.open) {
      element.close()
      const focusTarget = previousFocus.current
      previousFocus.current = null
      if (focusTarget && document.contains(focusTarget)) {
        focusTarget.focus()
      }
    }
  }, [open])

  useLayoutEffect(
    () => () => {
      const element = dialog.current
      if (element?.open) element.close()

      const focusTarget = previousFocus.current
      previousFocus.current = null
      if (focusTarget && document.contains(focusTarget)) {
        focusTarget.focus()
      }
    },
    [],
  )

  return (
    <dialog
      ref={dialog}
      role={role}
      className="ux-modal-overlay"
      aria-labelledby={open ? titleId : undefined}
      aria-describedby={open && description ? descriptionId : undefined}
      onKeyDown={(event) => {
        event.stopPropagation()
        if (event.key !== 'Tab' || loading) return

        // Giữ Tab trong hộp thoại khi tới nút đầu hoặc cuối.
        const from = event.shiftKey ? closeButton : confirmButton
        const to = event.shiftKey ? confirmButton : closeButton
        if (event.target === from.current) {
          event.preventDefault()
          to.current?.focus()
        }
      }}
      onCancel={(event) => {
        event.preventDefault()
        if (!loading) onCancel()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && !loading) onCancel()
      }}
    >
      {open && (
        <div className="ux-modal-card">
          <div className="ux-modal-header">
            <div>
              <h2 id={titleId}>{title}</h2>
              {description && (
                <p className="ux-modal-desc" id={descriptionId}>
                  {description}
                </p>
              )}
            </div>

            <button
              type="button"
              ref={closeButton}
              className="ux-modal-close"
              aria-label="Đóng hộp thoại"
              disabled={loading}
              onClick={onCancel}
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>

          {children && <div className="ux-modal-body">{children}</div>}

          <div className="ux-modal-actions">
            <button
              type="button"
              className="ux-btn-secondary"
              ref={initialFocus}
              disabled={loading}
              onClick={onCancel}
            >
              {cancelLabel}
            </button>

            <button
              type="button"
              ref={confirmButton}
              className={tone === 'danger' ? 'ux-btn-danger' : 'ux-btn-primary'}
              disabled={loading}
              onClick={onConfirm}
            >
              {loading ? 'Đang xử lý...' : confirmLabel}
            </button>
          </div>
        </div>
      )}
    </dialog>
  )
}
