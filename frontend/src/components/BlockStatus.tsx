export default function BlockStatus({
  loading,
  error,
  onRetry,
}: {
  loading: boolean
  error: string | null
  onRetry: () => void
}) {
  if (loading) {
    return (
      <div className="ux-skeleton-lines" role="status" aria-label="Đang tải">
        <div className="ux-skeleton-line w-75" />
        <div className="ux-skeleton-line w-100" />
        <div className="ux-skeleton-line w-60" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="study-block-error">
        <p className="status-error" role="alert">
          {error}
        </p>
        <button
          type="button"
          className="ui-button ui-button-secondary"
          onClick={onRetry}
        >
          Thử lại
        </button>
      </div>
    )
  }

  return null
}
