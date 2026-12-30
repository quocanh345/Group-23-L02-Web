import type { ReactNode } from 'react'
import { CheckCircle2, Circle } from 'lucide-react'
export default function Rule({
  valid,
  children,
}: {
  valid: boolean
  children: ReactNode
}) {
  return (
    <div className={`rule${valid ? ' ok' : ''}`}>
      <span className="mark" aria-hidden="true">
        {valid ? <CheckCircle2 size={15} /> : <Circle size={15} />}
      </span>
      <span>{children}</span>
    </div>
  )
}
