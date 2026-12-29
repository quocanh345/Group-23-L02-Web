import { useEffect, type ReactNode } from 'react'
import { X } from 'lucide-react'

interface ConfirmDialogProps {
  open: boolean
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
  useEffect(() => {
    if (!open) return

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !loading) {
        onCancel()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, loading, onCancel])

  if (!open) return null

  return (
    <div
      className="ux-modal-overlay"
      onClick={() => {
        if (!loading) onCancel()
      }}
    >
      <div
        className="ux-modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ux-confirm-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="ux-modal-header">
          <div>
            <h2 id="ux-confirm-title">{title}</h2>
            {description && <p className="ux-modal-desc">{description}</p>}
          </div>

          <button
            type="button"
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
            disabled={loading}
            onClick={onCancel}
          >
            {cancelLabel}
          </button>

          <button
            type="button"
            className={tone === 'danger' ? 'ux-btn-danger' : 'ux-btn-primary'}
            disabled={loading}
            onClick={onConfirm}
          >
            {loading ? 'Đang xử lý...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
