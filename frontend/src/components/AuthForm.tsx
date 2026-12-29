import {
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type SubmitEvent,
} from 'react'
import { ArrowRight, LoaderCircle } from 'lucide-react'

type AuthFormProps = {
  children: ReactNode
  onSubmit: (event: SubmitEvent<HTMLFormElement>) => void
  loading: boolean
  disabled?: boolean
  label: string
  busyLabel: string
}

export default function AuthForm({
  children,
  onSubmit,
  loading,
  disabled,
  label,
  busyLabel,
}: AuthFormProps) {
  const form = useRef<HTMLFormElement>(null)
  const [submitCount, setSubmitCount] = useState(0)

  // Chuyển focus cả khi gửi lại cùng một lỗi, không ngắt lúc người dùng đang gõ.
  useLayoutEffect(() => {
    if (!submitCount || loading) return
    form.current
      ?.querySelector<HTMLInputElement>('input[aria-invalid="true"]')
      ?.focus()
  }, [submitCount, loading])

  return (
    <form
      ref={form}
      noValidate
      aria-busy={loading}
      onSubmit={(event) => {
        setSubmitCount((count) => count + 1)
        onSubmit(event)
      }}
    >
      {children}
      <button
        type="submit"
        className="ui-button ui-button-primary"
        disabled={loading || disabled}
      >
        {loading ? (
          <>
            <LoaderCircle className="ux-spin" size={18} aria-hidden="true" />
            {busyLabel}
          </>
        ) : (
          <>
            {label}
            {!disabled && <ArrowRight size={18} aria-hidden="true" />}
          </>
        )}
      </button>
    </form>
  )
}
