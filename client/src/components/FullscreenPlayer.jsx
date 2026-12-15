import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  Heart, Minimize2, Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward,
  Volume1, Volume2, VolumeX, MicVocal, ListMusic, LoaderCircle, Sparkles, AudioLines, ChevronDown,
} from 'lucide-react';
import { useI18n } from '../i18n/index.js';
import { formatTime } from '../lib/format.js';
import { usePlayer } from '../context/PlayerContext.jsx';
import { useLibrary } from '../context/LibraryContext.jsx';
import { useSettings } from '../context/SettingsContext.jsx';
import VisualizerCanvas from './VisualizerCanvas.jsx';
import LyricsPanel from './LyricsPanel.jsx';
import { RangeSlider } from './PlayerBar.jsx';
import PlayerQueue from './PlayerQueue.jsx';

const STYLES = [
  { key: 'flow', labelKey: 'player.styleFlow', descKey: 'player.styleFlowDesc' },
  { key: 'pulse', labelKey: 'player.stylePulse', descKey: 'player.stylePulseDesc' },
  { key: 'react', labelKey: 'player.styleReact', descKey: 'player.styleReactDesc' },
];

/**
 * Immersive fullscreen player: large album art, beat-reactive visualizer,
 * synced lyrics, background derived from the album cover, full transport.
 * Opens as a portal overlay with a smooth enter/exit transition.
 */
export default function FullscreenPlayer() {
  const { t } = useI18n();
  const player = usePlayer();
  const library = useLibrary();
  const { settings, update: updateSettings, visualizerEnabled, motionLevel } = useSettings();
  const {
    isFullscreen, closeFullscreen, currentSong, isPlaying, isLoading, currentTime, duration,
    volume, muted, shuffle, repeat, needsGesture,
  } = player;

  const [showLyrics, setShowLyrics] = useState(true);
  const [showQueue, setShowQueue] = useState(false);
  const [dragTime, setDragTime] = useState(null);
  const [mounted, setMounted] = useState(false);
  const closeRef = useRef(null);

  // mount/unmount transition
  useEffect(() => {
    if (isFullscreen) {
      setMounted(true);
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => { document.body.style.overflow = prevOverflow; };
    }
    const tmr = setTimeout(() => setMounted(false), 260);
    return () => clearTimeout(tmr);
  }, [isFullscreen]);

  useEffect(() => {
    if (isFullscreen) {
      const tmr = setTimeout(() => closeRef.current?.focus?.(), 80);
      return () => clearTimeout(tmr);
    }
    return undefined;
  }, [isFullscreen]);

  useEffect(() => { setDragTime(null); }, [currentSong?.id]);

  const onToggleFav = useCallback(async () => {
    if (!currentSong) return;
    try { await library.toggleFavorite(currentSong); } catch { /* handled */ }
  }, [currentSong, library]);

  if (!mounted || typeof document === 'undefined') return null;
  if (!currentSong) return null;

  const favorite = library.isFavorite(currentSong.id);
  const shownDuration = duration || currentSong.durationSec || 0;
  const displayedTime = dragTime !== null ? dragTime : currentTime;
  const repeatLabel = repeat === 'one' ? t('common.repeatOne') : repeat === 'all' ? t('common.repeatAll') : t('common.repeat');
  const VolumeIcon = muted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;
  const artUrl = currentSong.coverUrl;

  return createPortal(
    <div
      className={`fs-player ${isFullscreen ? 'is-open' : 'is-closing'}`}
      role="dialog"
      aria-modal="true"
      aria-label={t('player.nowPlaying')}
      data-motion={motionLevel}
    >
      {/* backdrop derived from album art */}
      <div className="fs-backdrop" aria-hidden="true">
        <img src={artUrl} alt="" className="fs-backdrop-img" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
        <div className="fs-backdrop-veil" />
        <div className="fs-backdrop-beams" />
        {motionLevel !== 'off' ? <div className="fs-particles" /> : null}
      </div>

      {/* top bar */}
      <header className="fs-top">
        <button ref={closeRef} type="button" className="fs-close" onClick={closeFullscreen} aria-label={t('common.close')} title={`${t('common.close')} (Esc)`}>
          <ChevronDown size={24} />
        </button>
        <div className="fs-top-center">
          <span className="fs-eyebrow"><Sparkles size={13} aria-hidden="true" /> {t('player.nowPlaying')}</span>
          <span className="fs-context truncate">{currentSong.album?.title || currentSong.artist?.name}</span>
        </div>
        <div className="fs-top-actions">
          <button
            type="button"
            className={`icon-btn fs-tool ${showLyrics ? 'is-accent' : ''}`}
            onClick={() => setShowLyrics((v) => !v)}
            aria-label={showLyrics ? t('player.hideLyrics') : t('player.showLyrics')}
            aria-pressed={showLyrics}
            title={showLyrics ? t('player.hideLyrics') : t('player.showLyrics')}
          >
            <MicVocal size={19} />
          </button>
          <button
            type="button"
            className={`icon-btn fs-tool ${showQueue ? 'is-accent' : ''}`}
            onClick={() => setShowQueue((v) => !v)}
            aria-label={t('player.queue')}
            aria-pressed={showQueue}
            title={t('player.queue')}
          >
            <ListMusic size={19} />
          </button>
          <button type="button" className="icon-btn fs-tool" onClick={closeFullscreen} aria-label={t('player.exitFullscreen')} title={t('player.exitFullscreen')}>
            <Minimize2 size={18} />
          </button>
        </div>
      </header>

      {/* main stage */}
      <div className={`fs-stage ${showLyrics ? 'has-lyrics' : 'no-lyrics'} ${showQueue ? 'has-queue' : ''}`}>
        <section className="fs-left">
          <div className="fs-art-wrap">
            <div className={`fs-art-ring ${isPlaying ? 'is-spinning' : ''}`} aria-hidden="true" />
            <div className={`fs-art ${isPlaying ? 'is-playing' : ''}`}>
              <img src={artUrl} alt={`${currentSong.title} – ${currentSong.artist?.name || ''}`} className="fs-art-img" draggable="false" onError={(e) => { e.currentTarget.style.opacity = '0.15'; }} />
              <span className="fs-art-gloss" aria-hidden="true" />
            </div>
            <div className="fs-art-shadow" aria-hidden="true" />
          </div>

          <div className="fs-track">
            <div className="fs-track-text">
              <h1 className="fs-title">{currentSong.title}</h1>
              <div className="fs-artist-row">
                <Link to={currentSong.artist?.slug ? `/artists/${currentSong.artist.slug}` : '#'} className="fs-artist" onClick={closeFullscreen}>{currentSong.artist?.name}</Link>
                {currentSong.album?.title ? <><span className="fs-dot">·</span><Link to={currentSong.album?.slug ? `/albums/${currentSong.album.slug}` : '#'} className="fs-album" onClick={closeFullscreen}>{currentSong.album.title}</Link></> : null}
              </div>
            </div>
            <button
              type="button"
              className={`fs-fav ${favorite ? 'is-active' : ''}`}
              onClick={onToggleFav}
              aria-label={favorite ? t('common.unfavorite') : t('common.favorite')}
              aria-pressed={favorite}
            >
              <Heart size={22} fill={favorite ? 'currentColor' : 'none'} />
            </button>
          </div>

          {visualizerEnabled ? (
            <div className="fs-viz">
              <VisualizerCanvas style={settings.visualizerStyle} playing={isPlaying} height={190} variant="stage" />
              <div className="fs-style-switch" role="radiogroup" aria-label={t('player.visualizerStyle')}>
                {STYLES.map((s) => (
                  <button
                    key={s.key}
                    type="button"
                    role="radio"
                    aria-checked={settings.visualizerStyle === s.key}
                    className={`fs-style-btn ${settings.visualizerStyle === s.key ? 'is-active' : ''}`}
                    onClick={() => updateSettings({ visualizerStyle: s.key })}
                    title={t(s.descKey)}
                  >
                    {t(s.labelKey)}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="fs-viz-off">
              <AudioLines size={18} aria-hidden="true" /> {t('player.visualizerOff')}
            </div>
          )}
        </section>

        {showLyrics ? (
          <section className="fs-lyrics" aria-label={t('lyrics.title')}>
            <LyricsPanel compact={false} className="fs-lyrics-panel" />
          </section>
        ) : null}

        {showQueue ? (
          <aside className="fs-queue">
            <PlayerQueue variant="inline" onClose={() => setShowQueue(false)} />
          </aside>
        ) : null}
      </div>

      {/* transport */}
      <footer className="fs-transport" data-player-area>
        <div className="fs-progress">
          <span className="fs-time">{formatTime(displayedTime)}</span>
          <div className="fs-progress-track">
            <div className="fs-progress-fill" style={{ width: `${shownDuration ? Math.min(100, (displayedTime / shownDuration) * 100) : 0}%` }} />
            <RangeSlider
              value={displayedTime}
              max={shownDuration}
              step={0.1}
              disabled={!currentSong}
              label={t('player.progress')}
              className="fs-range"
              onChange={(v) => setDragTime(v)}
              onCommit={(v) => { player.seek(v); setDragTime(null); }}
            />
          </div>
          <span className="fs-time">{formatTime(shownDuration)}</span>
        </div>

        <div className="fs-controls">
          <div className="fs-controls-side fs-controls-left">
            <button type="button" className={`icon-btn ${shuffle ? 'is-accent' : ''}`} onClick={player.toggleShuffle} aria-label={t('common.shuffle')} aria-pressed={shuffle} title={`${t('common.shuffle')} (S)`}>
              <Shuffle size={20} />
            </button>
            <button type="button" className={`icon-btn ${repeat !== 'off' ? 'is-accent' : ''}`} onClick={player.cycleRepeat} aria-label={repeatLabel} title={`${repeatLabel} (R)`}>
              {repeat === 'one' ? <Repeat1 size={20} /> : <Repeat size={20} />}
            </button>
          </div>

          <div className="fs-controls-main">
            <button type="button" className="fs-ctrl fs-ctrl-side" onClick={player.prev} aria-label={t('common.prev')} title={`${t('common.prev')} (P)`}>
              <SkipBack size={28} fill="currentColor" />
            </button>
            <button
              type="button"
              className={`fs-play ${isPlaying ? 'is-playing' : ''} ${needsGesture ? 'needs-gesture' : ''}`}
              onClick={player.togglePlay}
              aria-label={isPlaying ? t('common.pause') : t('common.play')}
              title={`${isPlaying ? t('common.pause') : t('common.play')} (Space)`}
            >
              {isLoading ? <LoaderCircle size={32} className="spin" /> : isPlaying ? <Pause size={32} fill="currentColor" /> : <Play size={32} fill="currentColor" style={{ marginLeft: 4 }} />}
            </button>
            <button type="button" className="fs-ctrl fs-ctrl-side" onClick={player.next} aria-label={t('common.next')} title={`${t('common.next')} (N)`}>
              <SkipForward size={28} fill="currentColor" />
            </button>
          </div>

          <div className="fs-controls-side fs-controls-right">
            <button type="button" className="icon-btn" onClick={player.toggleMute} aria-label={muted ? t('player.unmute') : t('player.mute')} title={`${muted ? t('player.unmute') : t('player.mute')} (M)`}>
              <VolumeIcon size={20} />
            </button>
            <RangeSlider
              value={muted ? 0 : volume}
              max={1}
              step={0.01}
              onChange={(v) => player.setVolume(v)}
              label={t('player.volume')}
              className="volume-range fs-volume-range"
              format={(v) => `${Math.round(v * 100)}%`}
            />
          </div>
        </div>

      </footer>
    </div>,
    document.body,
  );
}
