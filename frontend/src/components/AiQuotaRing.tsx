import { useRef } from 'react'
import { X } from 'lucide-react'
import { useAiQuota } from '../context/ai-quota'

export default function AiQuotaRing() {
  const { quota, refresh, failed } = useAiQuota()
  const ratio = quota?.limit ? quota.remaining / quota.limit : 0
  const color = ratio > 0.5 ? '#129465' : ratio > 0.2 ? '#e4a000' : '#dc3545'
  const label = failed
    ? 'Không cập nhật được lượt AI. Bấm để thử lại.'
    : quota
      ? `Còn ${quota.remaining}/${quota.limit} lượt AI. Đặt lại lúc ${new Date(quota.resetsAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}.`
      : 'Đang tải lượt AI…'
  const dialog = useRef<HTMLDialogElement>(null)
  return (
    <>
      <button
        type="button"
        className="ai-quota-ring"
        onClick={() => {
          dialog.current?.showModal()
          void refresh()
        }}
        aria-label={label + ' Xem chi tiết lượt AI.'}
        aria-haspopup="dialog"
      >
        <svg viewBox="0 0 48 48" aria-hidden="true">
          <circle
            cx="24"
            cy="24"
            r="21"
            fill="none"
            stroke={quota?.remaining === 0 ? '#fecaca' : '#e7e8f1'}
            strokeWidth="4"
          />
          <circle
            cx="24"
            cy="24"
            r="21"
            fill="none"
            stroke={color}
            strokeWidth="4"
            pathLength="100"
            strokeDasharray={ratio * 100 + ' 100'}
            transform="rotate(-90 24 24)"
          />
        </svg>
        <strong aria-live="polite">
          {failed ? '!' : (quota?.remaining ?? '…')}
        </strong>
        <small>AI</small>
        <span>{label}</span>
      </button>
      <dialog
        ref={dialog}
        className="ai-quota-dialog"
        aria-labelledby="ai-quota-title"
      >
        <header>
          <h2 id="ai-quota-title">Lượt sử dụng AI</h2>
          <button
            type="button"
            aria-label="Đóng"
            onClick={() => dialog.current?.close()}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        {failed ? (
          <div role="alert">
            <p>Không thể cập nhật lượt AI.</p>
            <button type="button" onClick={() => void refresh()}>
              Thử lại
            </button>
          </div>
        ) : quota ? (
          <dl aria-live="polite">
            <div>
              <dt>Còn lại</dt>
              <dd>{quota.remaining} lượt</dd>
            </div>
            <div>
              <dt>Đã dùng hôm nay</dt>
              <dd>{quota.used} lượt</dd>
            </div>
            <div>
              <dt>Giới hạn mỗi ngày</dt>
              <dd>{quota.limit} lượt</dd>
            </div>
            <div>
              <dt>Đặt lại lúc</dt>
              <dd>
                <time dateTime={quota.resetsAt}>
                  {new Date(quota.resetsAt).toLocaleString('vi-VN', {
                    hour: '2-digit',
                    minute: '2-digit',
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                  })}
                </time>
              </dd>
            </div>
          </dl>
        ) : (
          <p role="status">Đang tải lượt AI…</p>
        )}
      </dialog>
    </>
  )
}
