import { useEffect, useRef, useState } from 'react'
import ConfirmDialog from '../components/ConfirmDialog'

interface Confirmation {
  title: string
  description: string
  confirmLabel: string
  tone?: 'danger' | 'primary'
}

// Giữ luồng đọc PDF và phân tích bản nháp chờ người dùng xác nhận.
export function useConfirmation() {
  const [prompt, setPrompt] = useState<Confirmation | null>(null)
  const pending = useRef<((accepted: boolean) => void) | null>(null)
  useEffect(
    () => () => {
      pending.current?.(false)
    },
    [],
  )
  function ask(options: Confirmation) {
    if (pending.current) return Promise.resolve(false)
    return new Promise<boolean>((resolve) => {
      pending.current = resolve
      setPrompt(options)
    })
  }
  function finish(accepted: boolean) {
    const resolve = pending.current
    pending.current = null
    setPrompt(null)
    resolve?.(accepted)
  }
  const confirmation = (
    <ConfirmDialog
      open={!!prompt}
      title={prompt?.title ?? ''}
      description={prompt?.description}
      confirmLabel={prompt?.confirmLabel}
      tone={prompt?.tone}
      onConfirm={() => finish(true)}
      onCancel={() => finish(false)}
    />
  )
  return { ask, confirmation }
}
