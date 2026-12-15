import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Heart, ListMusic, Maximize2, Mic2, Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward,
  Volume1, Volume2, VolumeX, LoaderCircle, AlertTriangle, AudioLines,
} from 'lucide-react';
import { useI18n } from '../i18n/index.js';
import { formatTime } from '../lib/format.js';
import { usePlayer } from '../context/PlayerContext.jsx';
import { useLibrary } from '../context/LibraryContext.jsx';
import { useSettings } from '../context/SettingsContext.jsx';
import PlayerQueue from './PlayerQueue.jsx';

/** Custom range slider with a filled progress track. */
export function RangeSlider({ value, max, onChange, onCommit, label, className = '', step = 0.1, disabled = false, format = formatTime, accent = false }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <input
      type="range"
      className={`range ${accent ? 'range-accent' : ''} ${className}`}
      min={0}
      max={max || 1}
      step={step}
      value={Math.min(value, max || 1)}
      onChange={(e) => onChange?.(Number(e.target.value))}
      onPointerUp={(e) => onCommit?.(Number(e.currentTarget.value))}
      onKeyUp={(e) => onCommit?.(Number(e.currentTarget.value))}
      aria-label={label}
      aria-valuetext={format ? format(value) : undefined}
      disabled={disabled}
      style={{ '--pct': `${pct}%` }}
    />
  );
}

export default function PlayerBar() {
  const { t } = useI18n();
  const player = usePlayer();
  const library = useLibrary();
  const { visualizerEnabled } = useSettings();
  const {
    currentSong, isPlaying, isLoading, currentTime, duration, buffered, volume, muted,
    shuffle, repeat, needsGesture, error, queue, queueOpen, setQueueOpen,
  } = player;

  const [dragTime, setDragTime] = useState(null);
  const [hoverPct, setHoverPct] = useState(null);
  const progressRef = useRef(null);

  const favorite = currentSong ? library.isFavorite(currentSong.id) : false;
  const displayedTime = dragTime !== null ? dragTime : currentTime;
  const shownDuration = duration || currentSong?.durationSec || 0;

  const onToggleFav = async (e) => {
    e.stopPropagation();
    if (!currentSong) return;
    try { await library.toggleFavorite(currentSong); } catch { /* handled */ }
  };

  // Space bar when the player bar has focus should toggle playback
  const handleProgressKey = useCallback((e) => {
    if (!currentSong) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); player.seekBy(5); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); player.seekBy(-5); }
  }, [currentSong, player]);

  // reset drag state when the track changes
  useEffect(() => { setDragTime(null); }, [currentSong?.id]);

  const repeatLabel = repeat === 'one' ? t('common.repeatOne') : repeat === 'all' ? t('common.repeatAll') : t('common.repeat');
  const VolumeIcon = muted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;

  const hoverPercent = (e) => {
    const el = progressRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    setHoverPct(pct);
  };

  return (
    <footer className={`player-bar ${currentSong ? 'has-track' : ''}`} data-player-area aria-label={t('player.nowPlaying')}>
      {/* ---- Left: track info ---- */}
      <div className="player-info">
        {currentSong ? (
          <>
            <Link to="/fullscreen" className="player-cover-link" onClick={(e) => { e.preventDefault(); player.openFullscreen(); }} aria-label={t('player.fullscreen')}>
              <img src={currentSong.coverUrl} alt="" className="player-cover" width={56} height={56} onError={(e) => { e.currentTarget.classList.add('is-broken'); }} />
              <span className="player-cover-glow" aria-hidden="true" />
            </Link>
            <div className="player-meta">
              <Link to={`/songs/${currentSong.slug}`} className="player-title truncate" title={currentSong.title}>{currentSong.title}</Link>
              <Link to={currentSong.artist?.slug ? `/artists/${currentSong.artist.slug}` : '#'} className="player-artist truncate">{currentSong.artist?.name}</Link>
            </div>
            <button
              type="button"
              className={`icon-btn player-fav ${favorite ? 'is-active' : ''}`}
              onClick={onToggleFav}
              aria-label={favorite ? t('common.unfavorite') : t('common.favorite')}
              aria-pressed={favorite}
              title={favorite ? t('common.unfavorite') : t('common.favorite')}
            >
              <Heart size={18} fill={favorite ? 'currentColor' : 'none'} />
            </button>
          </>
        ) : (
          <div className="player-empty">
            <span className="player-empty-icon"><AudioLines size={20} /></span>
            <div>
              <div className="player-title">{t('player.nothingPlaying')}</div>
              <div className="player-artist">{t('player.nothingPlayingHint')}</div>
            </div>
          </div>
        )}
      </div>

      {/* ---- Center: transport + progress ---- */}
      <div className="player-center">
        <div className="player-controls">
          <button
            type="button"
            className={`icon-btn ${shuffle ? 'is-accent' : ''}`}
            onClick={player.toggleShuffle}
            aria-label={t('common.shuffle')}
            aria-pressed={shuffle}
            title={t('common.shuffle')}
            disabled={!currentSong}
          >
            <Shuffle size={17} />
          </button>
          <button type="button" className="icon-btn" onClick={player.prev} aria-label={t('common.prev')} title={`${t('common.prev')} (P)`} disabled={!currentSong}>
            <SkipBack size={20} fill="currentColor" />
          </button>
          <button
            type="button"
            className={`player-play-btn ${isPlaying ? 'is-playing' : ''} ${needsGesture ? 'needs-gesture' : ''}`}
            onClick={player.togglePlay}
            aria-label={isPlaying ? t('common.pause') : t('common.play')}
            title={`${isPlaying ? t('common.pause') : t('common.play')} (Space)`}
            disabled={!currentSong}
          >
            {isLoading ? (
              <LoaderCircle size={22} className="spin" />
            ) : isPlaying ? (
              <Pause size={22} fill="currentColor" />
            ) : (
              <Play size={22} fill="currentColor" style={{ marginLeft: 2 }} />
            )}
          </button>
          <button type="button" className="icon-btn" onClick={player.next} aria-label={t('common.next')} title={`${t('common.next')} (N)`} disabled={!currentSong}>
            <SkipForward size={20} fill="currentColor" />
          </button>
          <button
            type="button"
            className={`icon-btn ${repeat !== 'off' ? 'is-accent' : ''}`}
            onClick={player.cycleRepeat}
            aria-label={repeatLabel}
            title={`${repeatLabel} (R)`}
            disabled={!currentSong}
          >
            {repeat === 'one' ? <Repeat1 size={17} /> : <Repeat size={17} />}
          </button>
        </div>

        <div className="player-progress-row">
          <span className="player-time" aria-hidden="true">{formatTime(displayedTime)}</span>
          <div
            className="player-progress"
            ref={progressRef}
            onMouseMove={hoverPercent}
            onMouseLeave={() => setHoverPct(null)}
          >
            <div className="player-progress-rail">
              <div className="player-progress-buffer" style={{ width: `${shownDuration ? Math.min(100, (buffered / shownDuration) * 100) : 0}%` }} />
              <div className="player-progress-fill" style={{ width: `${shownDuration ? Math.min(100, (displayedTime / shownDuration) * 100) : 0}%` }} />
              {hoverPct !== null && shownDuration > 0 ? (
                <>
                  <div className="player-progress-hover" style={{ width: `${hoverPct * 100}%` }} />
                  <span className="player-progress-tip" style={{ left: `${hoverPct * 100}%` }}>{formatTime(hoverPct * shownDuration)}</span>
                </>
              ) : null}
            </div>
            <RangeSlider
              value={displayedTime}
              max={shownDuration}
              step={0.1}
              disabled={!currentSong}
              label={t('player.progress')}
              className="player-range"
              onChange={(v) => setDragTime(v)}
              onCommit={(v) => { player.seek(v); setDragTime(null); }}
            />
            <button type="button" className="sr-only" onKeyDown={handleProgressKey} aria-label={t('player.progress')} />
          </div>
          <span className="player-time" aria-hidden="true">{formatTime(shownDuration)}</span>
        </div>
      </div>

      {/* ---- Right: extras ---- */}
      <div className="player-extra">
        {error ? (
          <span className="player-error" title={t('player.playbackErrorHint')}><AlertTriangle size={16} /></span>
        ) : null}
        {!visualizerEnabled ? (
          <span className="player-viz-off" title={t('player.visualizerOff')}><AudioLines size={16} /></span>
        ) : null}
        <button
          type="button"
          className={`icon-btn ${queueOpen ? 'is-accent' : ''}`}
          onClick={() => setQueueOpen(!queueOpen)}
          aria-label={t('player.queue')}
          aria-expanded={queueOpen}
          title={t('player.queue')}
        >
          <ListMusic size={19} />
          {queue.length > 0 ? <span className="icon-badge">{queue.length > 99 ? '99+' : queue.length}</span> : null}
        </button>
        <button className="icon-btn player-lyrics-btn" type="button" onClick={() => player.openFullscreen()} aria-label={t('player.lyrics')} title={t('player.lyrics')} disabled={!currentSong}>
          <Mic2 size={18} />
        </button>
        <div className="player-volume">
          <button type="button" className="icon-btn" onClick={player.toggleMute} aria-label={muted ? t('player.unmute') : t('player.mute')} title={`${muted ? t('player.unmute') : t('player.mute')} (M)`}>
            <VolumeIcon size={19} />
          </button>
          <RangeSlider
            value={muted ? 0 : volume}
            max={1}
            step={0.01}
            onChange={(v) => { player.setVolume(v); }}
            label={t('player.volume')}
            className="volume-range"
            format={(v) => `${Math.round(v * 100)}%`}
          />
        </div>
        <button
          type="button"
          className="icon-btn player-fullscreen-btn"
          onClick={player.openFullscreen}
          aria-label={t('player.fullscreen')}
          title={`${t('player.fullscreen')} (F)`}
          disabled={!currentSong}
        >
          <Maximize2 size={18} />
        </button>
      </div>

      {queueOpen ? <PlayerQueue onClose={() => setQueueOpen(false)} /> : null}
    </footer>
  );
}
