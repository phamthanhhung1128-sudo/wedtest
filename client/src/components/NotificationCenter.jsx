import { useEffect, useRef } from 'react';
import { Bell, BellOff, CheckCheck, Trash2, X, Sparkles, ShieldCheck, Info } from 'lucide-react';
import { useI18n } from '../i18n/index.js';
import { useNotifications } from '../context/NotificationContext.jsx';
import { relativeTimeDescriptor } from '../lib/format.js';
import { EmptyState } from './ui.jsx';

const TYPE_ICON = { success: Sparkles, admin: ShieldCheck, info: Info };

export default function NotificationCenter() {
  const { t, lang } = useI18n();
  const { items, unread, open, setOpen, markAllRead, clear } = useNotifications();
  const panelRef = useRef(null);
  const locale = lang === 'vi' ? 'vi-VN' : 'en-US';

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (panelRef.current && !panelRef.current.contains(e.target) && !e.target.closest?.('.topbar-bell')) setOpen(false);
    };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown, true);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, setOpen]);

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next && unread > 0) {
      setTimeout(() => markAllRead(), 900);
    }
  };

  return (
    <div className="notif-wrap" ref={panelRef}>
      <button
        type="button"
        className={`icon-btn topbar-bell ${open ? 'is-accent' : ''}`}
        onClick={toggle}
        aria-label={t('topbar.notifications')}
        aria-expanded={open}
        aria-haspopup="true"
        title={t('topbar.notifications')}
      >
        <Bell size={19} />
        {unread > 0 ? <span className="bell-dot" aria-hidden="true" /> : null}
      </button>

      {open ? (
        <div className="notif-panel glass" role="region" aria-label={t('topbar.notifications')}>
          <header className="notif-head">
            <span className="notif-title">{t('topbar.notifications')}</span>
            <div className="row">
              {items.length > 0 ? (
                <>
                  <button type="button" className="icon-btn sm" onClick={markAllRead} aria-label={t('common.saved')} title={t('topbar.notifications')}>
                    <CheckCheck size={16} />
                  </button>
                  <button type="button" className="icon-btn sm" onClick={clear} aria-label={t('topbar.clearNotifications')} title={t('topbar.clearNotifications')}>
                    <Trash2 size={15} />
                  </button>
                </>
              ) : null}
              <button type="button" className="icon-btn sm" onClick={() => setOpen(false)} aria-label={t('common.close')}>
                <X size={16} />
              </button>
            </div>
          </header>
          <div className="notif-body">
            {items.length === 0 ? (
              <EmptyState icon={BellOff} title={t('topbar.noNotifications')} />
            ) : (
              <ul className="notif-list">
                {items.map((n) => {
                  const Icon = TYPE_ICON[n.type] || Info;
                  const rel = relativeTimeDescriptor(n.createdAt);
                  return (
                    <li key={n.id} className={`notif-item ${n.read ? '' : 'is-unread'}`}>
                      <span className={`notif-ic notif-ic-${n.type || 'info'}`}><Icon size={16} aria-hidden="true" /></span>
                      <div className="grow">
                        <div className="notif-text">{n.title}</div>
                        {n.body ? <div className="notif-sub">{n.body}</div> : null}
                        <div className="notif-time">{t(rel.key, rel.vars)} · {new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(new Date(n.createdAt))}</div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
