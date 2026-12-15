import { useState } from 'react';
import { Link } from 'react-router-dom';
import { History as HistoryIcon, Play, Trash2, LogIn, Clock3, Music2 } from 'lucide-react';
import { useI18n } from '../i18n/index.js';
import { formatDate } from '../lib/format.js';
import { useLibrary } from '../context/LibraryContext.jsx';
import { usePlayer } from '../context/PlayerContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import TrackList from '../components/TrackList.jsx';
import { ConfirmDialog, LoadingState } from '../components/ui.jsx';

/** Recently played (listening history) — server-synced or device-local for guests. */
export default function History() {
  const { t, lang } = useI18n();
  const locale = lang === 'vi' ? 'vi-VN' : 'en-US';
  const library = useLibrary();
  const player = usePlayer();
  const toast = useToast();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const history = library.history || [];
  const isGuest = !library.isSignedIn;

  // group by day for a timeline feel
  const groups = [];
  for (const item of history) {
    const date = item.playedAt ? new Date(item.playedAt) : null;
    const key = date ? date.toDateString() : 'unknown';
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push(item);
    else groups.push({ key, date, items: [item] });
  }

  const clearAll = async () => {
    setBusy(true);
    try {
      await library.clearHistory();
      toast.success(t('history.cleared'));
      setConfirmOpen(false);
    } catch (err) {
      toast.apiError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page history-page">
      <header className="page-hero compact">
        <div>
          <span className="hero-eyebrow"><HistoryIcon size={14} aria-hidden="true" /> {t('nav.recentlyPlayed')}</span>
          <h1 className="page-title">{t('history.title')}</h1>
          <p className="page-subtitle">{t('history.subtitle')}</p>
        </div>
        {history.length > 0 ? (
          <div className="page-hero-actions">
            <button type="button" className="btn btn-primary" onClick={() => player.playQueue(history, 0)}>
              <Play size={17} fill="currentColor" aria-hidden="true" /> {t('history.continueListening')}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setConfirmOpen(true)}>
              <Trash2 size={16} aria-hidden="true" /> {t('history.clear')}
            </button>
          </div>
        ) : null}
      </header>

      {isGuest ? (
        <div className="notice glass">
          <LogIn size={18} aria-hidden="true" />
          <span className="grow">{t('history.guestHint')}</span>
          <Link to="/login" className="btn btn-primary btn-sm">{t('common.login')}</Link>
        </div>
      ) : null}

      {library.loading?.history && !history.length ? (
        <LoadingState />
      ) : history.length === 0 ? (
        <TrackList
          songs={[]}
          emptyIcon={Clock3}
          emptyTitle={t('history.emptyTitle')}
          emptyDescription={t('history.emptyHint')}
          emptyAction={<Link to="/discover" className="btn btn-primary btn-sm"><Music2 size={15} aria-hidden="true" /> {t('discover.browseAll')}</Link>}
        />
      ) : (
        groups.map((group) => (
          <section key={group.key} className="history-group">
            <h2 className="history-day">
              {group.date ? formatDate(group.date, locale, { weekday: 'long', day: 'numeric', month: 'long' }) : t('history.playedAt')}
              <span className="history-day-count">{group.items.length}</span>
            </h2>
            <TrackList songs={group.items} showAlbum showPlays />
          </section>
        ))
      )}

      <ConfirmDialog
        open={confirmOpen}
        title={t('history.clearConfirm')}
        description={t('history.clearConfirmDesc')}
        confirmLabel={t('history.clear')}
        cancelLabel={t('common.cancel')}
        danger
        loading={busy}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={clearAll}
      />
    </div>
  );
}
