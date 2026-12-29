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
  return (
    <button
      type="button"
      className="ai-quota-ring"
      onClick={() => void refresh()}
      aria-label={label + ' Bấm để cập nhật.'}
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
  )
}
