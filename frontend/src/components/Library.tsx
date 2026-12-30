import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import {
  ArrowLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  FileText,
  ListChecks,
  Search,
  SearchX,
  Sparkles,
  X,
} from 'lucide-react'
import type { PaginationMeta, QuestionSetType } from '../api/types'
import ConfirmDialog from './ConfirmDialog'
import './Library.css'

export function LibraryBack({
  to,
  children,
}: {
  to: string
  children: ReactNode
}) {
  return (
    <Link className="study-link library-back" to={to}>
      <ArrowLeft size={17} aria-hidden="true" />
      {children}
    </Link>
  )
}

export function LibrarySearch({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (value: string) => void
}) {
  return (
    <label className="library-search">
      <Search size={19} aria-hidden="true" />
      <input
        className="ui-input"
        type="search"
        value={value}
        placeholder={label}
        aria-label={label}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  )
}

export function LibraryEmpty({
  title,
  description,
  onClear,
}: {
  title: string
  description: string
  onClear?: () => void
}) {
  const Icon = onClear ? SearchX : BookOpen
  return (
    <section className="ui-card library-empty" role="status">
      <span className="study-icon">
        <Icon size={23} aria-hidden="true" />
      </span>
      <h2>{title}</h2>
      <p>{description}</p>
      {onClear && (
        <button
          type="button"
          className="ui-button ui-button-secondary"
          onClick={onClear}
        >
          Xóa bộ lọc
        </button>
      )}
    </section>
  )
}

export function LibraryPagination({
  meta,
  onChange,
}: {
  meta: PaginationMeta
  onChange: (page: number) => void
}) {
  const { page, total, pageSize } = meta
  const pages = Math.ceil(total / pageSize)
  if (pages <= 1) return null
  function change(next: number) {
    onChange(next)
    document.querySelector<HTMLElement>('.library-toolbar')?.focus()
  }
  return (
    <nav aria-label="Phân trang" className="library-pages">
      <button
        type="button"
        className="ui-button ui-button-secondary"
        aria-label="Trang trước"
        disabled={page <= 1}
        onClick={() => change(page - 1)}
      >
        <ChevronLeft size={18} aria-hidden="true" />
        <span>Trước</span>
      </button>
      <span>
        Trang {page} / {pages}
      </span>
      <button
        type="button"
        className="ui-button ui-button-secondary"
        aria-label="Trang sau"
        disabled={page >= pages}
        onClick={() => change(page + 1)}
      >
        <span>Sau</span>
        <ChevronRight size={18} aria-hidden="true" />
      </button>
    </nav>
  )
}

export function LibraryDialog({
  title,
  children,
  onClose,
  wide = false,
}: {
  title: string
  children: ReactNode
  onClose: () => void
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    dialog
      .querySelector<HTMLElement>('input:not([type=hidden]), textarea')
      ?.focus()
    return () => dialog.close()
  }, [])
  function dismiss() {
    if (!ref.current?.querySelector('[aria-busy="true"]')) onClose()
  }
  return (
    <dialog
      ref={ref}
      className={wide ? 'library-dialog is-wide' : 'library-dialog'}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault()
        dismiss()
      }}
    >
      <header>
        <h2 id={id}>{title}</h2>
        <button
          type="button"
          aria-label="Đóng"
          className="app-icon-btn"
          onClick={dismiss}
        >
          <X size={20} aria-hidden="true" />
        </button>
      </header>
      {children}
    </dialog>
  )
}

export function DeleteDialog({
  title,
  description,
  preview,
  action,
  onCancel,
  onRemove,
  onSuccess,
}: {
  title: string
  description: string
  preview?: string
  action: string
  onCancel: () => void
  onRemove: () => Promise<void>
  onSuccess: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function remove() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await onRemove()
      onSuccess()
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Không thể xóa. Vui lòng thử lại.',
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <ConfirmDialog
      open={preview !== undefined}
      title={title}
      description={description}
      tone="danger"
      loading={busy}
      confirmLabel={action}
      cancelLabel="Giữ lại"
      onConfirm={() => void remove()}
      onCancel={() => {
        setError('')
        onCancel()
      }}
    >
      <p className="ux-confirm-preview">{preview}</p>
      {error && (
        <p role="alert" className="status-error">
          {error}
        </p>
      )}
    </ConfirmDialog>
  )
}

const types = {
  manual: { name: 'Thủ công', icon: FileText, tone: '' },
  ai: { name: 'AI', icon: Sparkles, tone: 'cyan' },
  review: { name: 'Ôn tập', icon: ListChecks, tone: 'green' },
}

export function SetKind({
  type,
  iconOnly = false,
}: {
  type: QuestionSetType
  iconOnly?: boolean
}) {
  const { name, icon: Icon, tone } = types[type]
  return iconOnly ? (
    <span className={`study-icon ${tone}`} aria-hidden="true">
      <Icon size={22} />
    </span>
  ) : (
    <span className={`library-tag ${tone}`}>{name}</span>
  )
}
