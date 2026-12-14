import { useEffect, useRef } from 'react';
import { ListMusic, Play, Trash2, X, GripVertical } from 'lucide-react';
import { useI18n } from '../i18n/index.js';
import { formatTime } from '../lib/format.js';
import { usePlayer } from '../context/PlayerContext.jsx';

/** Slide-up queue panel opened from the player bar. */
export default function PlayerQueue({ onClose, variant = 'popover' }) {
  const { t } = useI18n();
  const player = usePlayer();
  const { queue, index, isPlaying, context } = player;
  const panelRef = useRef(null);
  const currentRef = useRef(null);

  useEffect(() => {
    if (variant !== 'popover') return undefined;
    const onDown = (e) => {
      if (panelRef.current && !panelRef.current.contains(e.target) && !e.target.closest?.('.player-bar .icon-btn')) onClose?.();
    };
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    document.addEventListener('mousedown', onDown, true);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose, variant]);

  useEffect(() => {
    currentRef.current?.scrollIntoView({ block: 'nearest' });
  }, []);

  const upcoming = queue.map((s, i) => ({ song: s, i })).filter((x) => x.i !== index);
  const current = index >= 0 ? queue[index] : null;

  const jumpTo = (i) => {
    if (i === index) { player.togglePlay(); return; }
    player.playQueue(queue, i, context);
  };

  return (
    <section ref={panelRef} className={`queue-panel glass ${variant === 'inline' ? 'queue-inline' : ''}`} aria-label={t('player.queue')}>
      <header className="queue-head">
        <div className="row">
          <ListMusic size={18} aria-hidden="true" />
          <h2 className="queue-title">{t('player.queue')}</h2>
          <span className="badge badge-muted">{queue.length}</span>
        </div>
        <div className="row">
          {queue.length > 1 ? (
            <button type="button" className="btn btn-ghost btn-sm" onClick={player.clearQueue}>
              <Trash2 size={14} /> {t('player.clearQueue')}
            </button>
          ) : null}
          <button type="button" className="icon-btn sm" onClick={onClose} aria-label={t('common.close')}><X size={17} /></button>
        </div>
      </header>

      <div className="queue-body">
        {!queue.length ? (
          <div className="queue-empty">
            <ListMusic size={26} aria-hidden="true" />
            <div className="queue-empty-title">{t('player.queueEmpty')}</div>
            <div className="muted small">{t('player.queueEmptyHint')}</div>
          </div>
        ) : (
          <>
            {current ? (
              <>
                <div className="queue-section-label">{t('player.nowPlaying')}</div>
                <div className="queue-item is-current" ref={currentRef}>
                  <button type="button" className="queue-item-main" onClick={() => jumpTo(index)} aria-label={`${isPlaying ? t('common.pause') : t('common.play')}: ${current.title}`}>
                    <span className="queue-eq" aria-hidden="true"><i /><i /><i /></span>
                    <img src={current.coverUrl} alt="" className="queue-cover" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />
                    <span className="grow">
                      <span className="queue-item-title truncate">{current.title}</span>
                      <span className="queue-item-artist truncate">{current.artist?.name}</span>
                    </span>
                    <span className="queue-dur">{formatTime(current.durationSec)}</span>
                  </button>
                  <button type="button" className="icon-btn sm queue-remove" onClick={() => player.removeFromQueue(index)} aria-label={t('common.removeFromQueue')} title={t('common.removeFromQueue')}>
                    <X size={15} />
                  </button>
                </div>
              </>
            ) : null}

            <div className="queue-section-label">{t('player.upNext')}{upcoming.length ? ` · ${upcoming.length}` : ''}</div>
            {upcoming.length === 0 ? (
              <div className="queue-empty small muted" style={{ padding: '18px 8px' }}>{t('player.queueEmptyHint')}</div>
            ) : (
              <ol className="queue-list">
                {upcoming.map(({ song, i }) => (
                  <li key={`${song.id}-${i}`} className="queue-item">
                    <button type="button" className="queue-item-main" onClick={() => jumpTo(i)} aria-label={`${t('common.play')}: ${song.title}`}>
                      <GripVertical size={14} className="queue-grip" aria-hidden="true" />
                      <img src={song.coverUrl} alt="" className="queue-cover" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />
                      <span className="grow">
                        <span className="queue-item-title truncate">{song.title}</span>
                        <span className="queue-item-artist truncate">{song.artist?.name}</span>
                      </span>
                      <span className="queue-dur">{formatTime(song.durationSec)}</span>
                      <Play size={15} className="queue-play-ic" aria-hidden="true" />
                    </button>
                    <button type="button" className="icon-btn sm queue-remove" onClick={() => player.removeFromQueue(i)} aria-label={t('common.removeFromQueue')} title={t('common.removeFromQueue')}>
                      <X size={15} />
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </>
        )}
      </div>
    </section>
  );
}
