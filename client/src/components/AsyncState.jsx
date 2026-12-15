/** Consistent loading and recoverable error states for data-driven pages. */
export function PageSkeleton({ label = 'Đang tải nội dung…' }) {
  return <div className="skeleton-list" role="status" aria-label={label}><span className="sr-only">{label}</span><div className="skeleton-block" /><div className="skeleton-block" /><div className="skeleton-block" /></div>;
}
export function RetryState({ message, onRetry, label = 'Thử lại' }) {
  return <div className="retry-panel" role="alert"><p>{message}</p><button type="button" className="solid-button" onClick={onRetry}>{label}</button></div>;
}
