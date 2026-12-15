import { createContext, useCallback, useContext, useMemo, useRef, useState, useEffect } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { useI18n, translate, getLang } from '../i18n/index.js';

const ToastContext = createContext(null);

const ICONS = {
  success: CheckCircle2,
  error: AlertCircle,
  info: Info,
};

export function ToastProvider({ children }) {
  const { t } = useI18n();
  const [toasts, setToasts] = useState([]);
  const idRef = useRef(0);
  const timers = useRef(new Map());

  const dismiss = useCallback((id) => {
    setToasts((list) => list.filter((x) => x.id !== id));
    const tm = timers.current.get(id);
    if (tm) { clearTimeout(tm); timers.current.delete(id); }
  }, []);

  const push = useCallback((type, message, { duration = 3600, detail } = {}) => {
    const id = ++idRef.current;
    setToasts((list) => [...list.slice(-3), { id, type, message, detail }]);
    const tm = setTimeout(() => {
      setToasts((list) => list.filter((x) => x.id !== id));
      timers.current.delete(id);
    }, duration);
    timers.current.set(id, tm);
    return id;
  }, []);

  // toast helpers that accept either a literal message or an i18n key
  const toast = useMemo(() => ({
    success: (msg, opts) => push('success', msg, opts),
    error: (msg, opts) => push('error', msg, { duration: 5000, ...opts }),
    info: (msg, opts) => push('info', msg, opts),
    /** Translate an error code (from ApiError.code) into a friendly message. */
    apiError: (err, fallbackKey = 'errors.generic') => {
      const code = err?.code;
      const lang = getLang();
      const key = code ? `errors.${code}` : null;
      let message = key ? translate(lang, key) : null;
      if (!message || message === key) {
        if (code === 'NETWORK_ERROR' || code === 'TIMEOUT' || !err?.status) message = translate(lang, 'errors.network');
        else message = translate(lang, fallbackKey);
      }
      return push('error', message, { duration: 5000 });
    },
  }), [push]);

  useEffect(() => () => { for (const tm of timers.current.values()) clearTimeout(tm); }, []);

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className="toast-viewport" role="region" aria-live="polite" aria-label={t('topbar.notifications')}>
        {toasts.map((item) => {
          const Icon = ICONS[item.type] || Info;
          return (
            <div key={item.id} className={`toast toast-${item.type}`} role={item.type === 'error' ? 'alert' : 'status'}>
              <Icon size={18} className="toast-icon" aria-hidden="true" />
              <div className="toast-body">
                <span className="toast-message">{item.message}</span>
                {item.detail ? <span className="toast-detail">{item.detail}</span> : null}
              </div>
              <button type="button" className="toast-close" onClick={() => dismiss(item.id)} aria-label={t('common.close')}>
                <X size={15} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
