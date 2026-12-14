import { useCallback, useEffect, useMemo, useRef } from 'react';
import { MicVocal, Music2, Languages, Clock3 } from 'lucide-react';
import { useI18n } from '../i18n/index.js';
import { usePlayer } from '../context/PlayerContext.jsx';

/**
 * Lyrics panel with time-synced highlighting + auto-scroll.
 *
 * Data comes from PlayerContext.lyrics = { data: { vi: {synced, lines}, en: {...} } }.
 * We show the lyrics in the current UI language, and fall back to the other
 * language with a notice when the chosen one is missing.
 */
export default function LyricsPanel({ compact = false, className = '' }) {
  const { t, lang } = useI18n();
  const { currentSong, currentTime, lyrics, seek, isPlaying } = usePlayer();
  const scrollerRef = useRef(null);
  const activeRef = useRef(null);
  const userScrollingRef = useRef(false);
  const resumeTimerRef = useRef(null);

  const other = lang === 'vi' ? 'en' : 'vi';
  const otherLabel = other === 'vi' ? 'Tiếng Việt' : 'English';
  const langLabel = lang === 'vi' ? 'Tiếng Việt' : 'English';

  const { lines, synced, fallback, langUsed } = useMemo(() => {
    const data = lyrics?.data;
    if (!data) return { lines: [], synced: false, fallback: false, langUsed: null };
    const primary = data[lang];
    if (primary?.lines?.length) return { lines: primary.lines, synced: Boolean(primary.synced), fallback: false, langUsed: lang };
    const secondary = data[other];
    if (secondary?.lines?.length) return { lines: secondary.lines, synced: Boolean(secondary.synced), fallback: true, langUsed: other };
    return { lines: [], synced: false, fallback: false, langUsed: null };
  }, [lyrics, lang, other]);

  // index of the active line for synced lyrics
  const activeIndex = useMemo(() => {
    if (!synced || !lines.length) return -1;
    let idx = -1;
    for (let i = 0; i < lines.length; i += 1) {
      if (lines[i].time !== null && currentTime >= lines[i].time - 0.15) idx = i;
      else if (lines[i].time !== null && currentTime < lines[i].time) break;
    }
    return idx;
  }, [lines, synced, currentTime]);

  const scrollToActive = useCallback((smooth = true) => {
    const scroller = scrollerRef.current;
    const el = activeRef.current;
    if (!scroller || !el) return;
    const top = el.offsetTop - scroller.clientHeight / 2 + el.clientHeight / 2;
    scroller.scrollTo({ top: Math.max(0, top), behavior: smooth ? 'smooth' : 'auto' });
  }, []);

  useEffect(() => {
    if (userScrollingRef.current) return;
    scrollToActive(true);
  }, [activeIndex, scrollToActive]);

  // reset scroll on song/language change
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (scroller) scroller.scrollTo({ top: 0, behavior: 'auto' });
    const tmr = setTimeout(() => { if (activeIndex >= 0) scrollToActive(false); }, 120);
    return () => clearTimeout(tmr);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentSong?.id, langUsed, synced]);

  const onUserScroll = () => {
    userScrollingRef.current = true;
    clearTimeout(resumeTimerRef.current);
    resumeTimerRef.current = setTimeout(() => { userScrollingRef.current = false; }, 3500);
  };

  useEffect(() => () => clearTimeout(resumeTimerRef.current), []);

  const loading = lyrics?.loading && lyrics.slug === currentSong?.slug;

  if (!currentSong) {
    return (
      <div className={`lyrics-panel ${compact ? 'is-compact' : ''} ${className}`}>
        <div className="lyrics-empty">
          <Music2 size={26} aria-hidden="true" />
          <div className="lyrics-empty-title">{t('player.nothingPlaying')}</div>
          <div className="muted small">{t('player.nothingPlayingHint')}</div>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className={`lyrics-panel ${compact ? 'is-compact' : ''} ${className}`} aria-busy="true">
        <div className="lyrics-skeleton">
          {[62, 84, 48, 76, 56, 70].map((w, i) => <div key={i} className="skeleton lyrics-skeleton-line" style={{ width: `${w}%`, animationDelay: `${i * 0.08}s` }} />)}
        </div>
      </div>
    );
  }

  if (!lines.length) {
    return (
      <div className={`lyrics-panel ${compact ? 'is-compact' : ''} ${className}`}>
        <div className="lyrics-empty">
          <MicVocal size={26} aria-hidden="true" />
          <div className="lyrics-empty-title">{t('lyrics.unavailableTitle')}</div>
          <div className="muted small">{t('lyrics.unavailableHintBoth')}</div>
        </div>
      </div>
    );
  }

  return (
    <div className={`lyrics-panel ${compact ? 'is-compact' : ''} ${className}`}>
      <div className="lyrics-head">
        <span className={`badge ${synced ? '' : 'badge-muted'}`}>
          {synced ? <><Clock3 size={12} aria-hidden="true" /> {t('lyrics.synced')}</> : t('lyrics.unsynced')}
        </span>
        {fallback ? (
          <span className="lyrics-fallback-note">
            <Languages size={13} aria-hidden="true" /> {t('lyrics.fallbackNotice', { lang: langLabel, fallback: otherLabel })}
          </span>
        ) : null}
      </div>
      {synced ? (
        <div
          ref={scrollerRef}
          className="lyrics-scroll lyrics-synced"
          onWheel={onUserScroll}
          onTouchMove={onUserScroll}
          tabIndex={0}
          aria-label={t('lyrics.title')}
        >
          <div className="lyrics-spacer" aria-hidden="true" />
          {lines.map((line, i) => {
            const isActive = i === activeIndex;
            const isPast = i < activeIndex;
            return (
              <button
                key={`${i}-${line.time}`}
                type="button"
                ref={isActive ? activeRef : null}
                className={`lyric-line ${isActive ? 'is-active' : ''} ${isPast ? 'is-past' : ''}`}
                onClick={() => line.time !== null && seek(line.time)}
                aria-current={isActive ? 'true' : undefined}
                title={line.time !== null ? `${t('common.play')} ${Math.floor(line.time / 60)}:${String(Math.floor(line.time % 60)).padStart(2, '0')}` : undefined}
              >
                <span className={`lyric-marker ${isActive && isPlaying ? 'is-pulsing' : ''}`} aria-hidden="true" />
                <span className="lyric-text">{line.text || '♪'}</span>
              </button>
            );
          })}
          <div className="lyrics-spacer" aria-hidden="true" />
        </div>
      ) : (
        <div className="lyrics-scroll lyrics-plain" tabIndex={0} aria-label={t('lyrics.title')}>
          {lines.map((line, i) => <p key={i} className="lyric-plain-line">{line.text}</p>)}
        </div>
      )}
    </div>
  );
}
