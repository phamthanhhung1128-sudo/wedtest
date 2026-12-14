import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, LoaderCircle, Music2, RefreshCw, X } from 'lucide-react';
import { useI18n } from '../i18n/index.js';

export function Spinner({ size = 22, className = '' }) {
  return <LoaderCircle size={size} className={`spin ${className}`} aria-hidden="true" />;
}

/** Full-block loading state with optional label. */
export function LoadingState({ label, compact = false }) {
  const { t } = useI18n();
  return (
    <div className="state" style={compact ? { padding: '28px 16px' } : undefined} role="status" aria-live="polite">
      <Spinner size={30} />
      <span className="text-2" style={{ fontSize: 14 }}>{label || t('common.loading')}</span>
    </div>
  );
}

/** Empty state with icon, title, description and optional action node. */
export function EmptyState({ icon: Icon = Music2, title, description, action, children }) {
  return (
    <div className="state">
      <div className="state-icon"><Icon size={28} aria-hidden="true" /></div>
      {title ? <h3 className="state-title">{title}</h3> : null}
      {description ? <p className="state-desc">{description}</p> : null}
      {children}
      {action}
    </div>
  );
}

export function ErrorState({ title, description, onRetry, retryLabel }) {
  const { t } = useI18n();
  return (
    <div className="state error-state" role="alert">
      <div className="state-icon"><AlertTriangle size={28} aria-hidden="true" /></div>
      <h3 className="state-title">{title || t('notifications.error')}</h3>
      {description ? <p className="state-desc">{description}</p> : null}
      {onRetry ? (
        <button type="button" className="btn btn-ghost btn-sm" onClick={onRetry}>
          <RefreshCw size={15} aria-hidden="true" /> {retryLabel || t('common.retry')}
        </button>
      ) : null}
    </div>
  );
}

/** Accessible modal dialog rendered in a portal; closes on Escape / backdrop click. */
export function Modal({ open, onClose, title, children, footer, size = '', labelledBy, initialFocusRef }) {
  const { t } = useI18n();
  const dialogRef = useRef(null);
  const lastFocusRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    lastFocusRef.current = document.activeElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose?.(); }
      if (e.key === 'Tab') {
        // simple focus trap
        const root = dialogRef.current;
        if (!root) return;
        const focusables = root.querySelectorAll('a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])');
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey, true);
    // initial focus
    const tmr = setTimeout(() => {
      const el = initialFocusRef?.current || dialogRef.current?.querySelector('input, textarea, select, button');
      el?.focus?.();
    }, 30);
    return () => {
      clearTimeout(tmr);
      document.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = prevOverflow;
      lastFocusRef.current?.focus?.();
    };
  }, [open, onClose, initialFocusRef]);

  if (!open) return null;
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div ref={dialogRef} className={`modal ${size}`} role="dialog" aria-modal="true" aria-labelledby={labelledBy || 'modal-title'}>
        <div className="modal-head">
          <h2 className="modal-title" id={labelledBy || 'modal-title'}>{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}><X size={19} /></button>
        </div>
        <div className="modal-body">{children}</div>
        {footer ? <div className="modal-foot">{footer}</div> : null}
      </div>
    </div>,
    document.body,
  );
}

/** Confirm dialog built on Modal. */
export function ConfirmDialog({ open, title, description, confirmLabel, cancelLabel, danger = false, loading = false, onConfirm, onCancel }) {
  const { t } = useI18n();
  return (
    <Modal
      open={open}
      onClose={loading ? () => {} : onCancel}
      title={title}
      size="modal-sm"
      footer={(
        <>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onCancel} disabled={loading}>{cancelLabel || t('common.cancel')}</button>
          <button type="button" className={`btn btn-sm ${danger ? 'btn-danger' : 'btn-primary'}`} onClick={onConfirm} disabled={loading}>
            {loading ? <Spinner size={15} /> : null} {confirmLabel || t('common.confirm')}
          </button>
        </>
      )}
    >
      <p className="confirm-text">{description}</p>
    </Modal>
  );
}

/** Small inline toggle used across Settings. */
export function Switch({ checked, onChange, label, id }) {
  return (
    <button
      type="button"
      id={id}
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className="switch"
      onClick={() => onChange?.(!checked)}
    />
  );
}

/** Avatar with graceful fallback to initials. */
export function Avatar({ src, name, size = 40, className = '', rounded = true }) {
  const initial = (name || '?').trim().charAt(0).toUpperCase();
  const style = { width: size, height: size, fontSize: Math.max(12, size * 0.42), borderRadius: rounded ? '50%' : '12px' };
  if (src) {
    return (
      <img
        src={src}
        alt={name || ''}
        width={size}
        height={size}
        loading="lazy"
        className={`avatar-img ${className}`}
        style={{ ...style, objectFit: 'cover', flexShrink: 0 }}
        onError={(e) => { e.currentTarget.style.display = 'none'; e.currentTarget.nextSibling && (e.currentTarget.nextSibling.style.display = 'grid'); }}
      />
    );
  }
  return (
    <span className={`avatar-fallback ${className}`} style={{ ...style, display: 'grid', placeItems: 'center', fontWeight: 700, color: '#fff', background: 'var(--mv-gradient)', flexShrink: 0 }} aria-hidden="true">
      {initial}
    </span>
  );
}
