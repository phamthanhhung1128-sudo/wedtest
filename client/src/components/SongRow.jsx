import { memo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, MoreHorizontal, Play, Pause, Clock3, Activity } from 'lucide-react';
import { useI18n, localized } from '../i18n/index.js';
import { formatTime, formatCompact } from '../lib/format.js';
import { usePlayer } from '../context/PlayerContext.jsx';
import { useLibrary } from '../context/LibraryContext.jsx';
import SongMenu from './SongMenu.jsx';

/** Equalizer bars shown on the currently playing row. */
function NowPlayingBars() {
  return (
    <span className="np-bars" aria-hidden="true">
      <i /><i /><i /><i />
    </span>
  );
}

function SongRow({
  song,
  index = null,
  list = null,
  listIndex = 0,
  showIndex = true,
  showCover = true,
  showAlbum = true,
  showPlays = false,
  showFavorite = true,
  showMore = true,
  showActions = true,
  onRemove = null,
  removeLabel = null,
  moveControls = null,
  compact = false,
}) {
  const { t, lang } = useI18n();
  const player = usePlayer();
  const library = useLibrary();
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuAnchor, setMenuAnchor] = useState(null);

  const isCurrent = player.currentSong?.id === song.id;
  const isPlayingThis = isCurrent && player.isPlaying;
  const favorite = library.isFavorite(song.id);
  const lyricsData = isCurrent ? player.lyrics?.data : null;
  const hasLyrics = Boolean(lyricsData && ((lyricsData.vi?.lines?.length) || (lyricsData.en?.lines?.length)));

  const handlePlay = () => {
    if (isCurrent) {
      player.togglePlay();
      return;
    }
    if (list && list.length) player.playQueue(list, listIndex);
    else player.playSong(song);
  };

  const handleFavorite = async (e) => {
    e.stopPropagation();
    try {
      await library.toggleFavorite(song);
    } catch { /* toast already shown by context */ }
  };

  const openMenu = (e) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    setMenuAnchor({ top: rect.bottom + 6, left: Math.min(rect.left, window.innerWidth - 240) });
    setMenuOpen((o) => !o);
  };

  const genreName = song.genre ? localized(song.genre, 'name', lang) : '';

  return (
    <div
      className={`song-row ${isCurrent ? 'is-current' : ''} ${compact ? 'is-compact' : ''}`}
      onDoubleClick={handlePlay}
      data-song-id={song.id}
    >
      {showIndex ? (
        <div className="song-row-index">
          {isCurrent ? (
            <button type="button" className="song-row-index-btn" onClick={handlePlay} aria-label={isPlayingThis ? t('common.pause') : t('common.play')}>
              {isPlayingThis ? <NowPlayingBars /> : <Play size={15} fill="currentColor" />}
            </button>
          ) : (
            <span className="song-row-num">{index !== null ? index + 1 : ''}</span>
          )}
        </div>
      ) : null}

      <button type="button" className="song-row-main" onClick={handlePlay} aria-label={`${isPlayingThis ? t('common.pause') : t('common.play')}: ${song.title}`}>
        {showCover ? (
          <span className="song-row-cover-wrap">
            <img
              src={song.coverUrl}
              alt=""
              className="song-row-cover"
              loading="lazy"
              width={48}
              height={48}
              onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }}
            />
            <span className="song-row-cover-overlay" aria-hidden="true">
              {isPlayingThis ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
            </span>
          </span>
        ) : null}
        <span className="song-row-text">
          <span className="song-row-title truncate">
            {song.title}
            {song.isFeatured ? <span className="song-row-dot" title={t('common.featured')} aria-hidden="true" /> : null}
          </span>
          <span className="song-row-artist truncate">
            {song.artist?.slug ? (
              <Link to={`/artists/${song.artist.slug}`} className="song-row-link" onClick={(e) => e.stopPropagation()}>{song.artist.name}</Link>
            ) : song.artist?.name}
            {showAlbum && song.album?.title ? <span className="song-row-sep"> · </span> : null}
            {showAlbum && song.album?.title ? <span className="song-row-album">{song.album.title}</span> : null}
          </span>
        </span>
      </button>

      {showAlbum && genreName ? (
        <div className="song-row-genre">
          <span className="chip chip-xs" style={{ borderColor: song.genre.colorFrom ? `${song.genre.colorFrom}66` : undefined, color: song.genre.colorFrom || undefined }}>{genreName}</span>
        </div>
      ) : <div className="song-row-genre" />}

      {showPlays ? (
        <div className="song-row-plays" title={t('common.plays')}>
          <Activity size={13} aria-hidden="true" />
          <span>{formatCompact(song.plays, lang === 'vi' ? 'vi-VN' : 'en-US')}</span>
        </div>
      ) : null}

      {hasLyrics ? (
        <span className="song-row-lyric-badge" title={t('lyrics.synced')}>
          <span className="sr-only">{t('lyrics.title')}</span>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M4 11h10M4 16h7" /></svg>
        </span>
      ) : null}

      <div className="song-row-duration" aria-label={t('common.duration')}>
        <Clock3 size={13} aria-hidden="true" />
        <span>{formatTime(song.durationSec)}</span>
      </div>

      {showActions ? (
        <div className="song-row-actions">
          {showFavorite ? (
            <button
              type="button"
              className={`icon-btn sm ${favorite ? 'is-active' : ''}`}
              onClick={handleFavorite}
              aria-label={favorite ? t('common.unfavorite') : t('common.favorite')}
              aria-pressed={favorite}
              title={favorite ? t('common.unfavorite') : t('common.favorite')}
            >
              <Heart size={17} fill={favorite ? 'currentColor' : 'none'} />
            </button>
          ) : null}
          {moveControls}
          {showMore ? (
            <button
              type="button"
              className="icon-btn sm"
              onClick={openMenu}
              aria-label={t('common.more')}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              title={t('common.more')}
            >
              <MoreHorizontal size={18} />
            </button>
          ) : null}
        </div>
      ) : null}

      {menuOpen ? (
        <SongMenu
          song={song}
          anchor={menuAnchor}
          list={list}
          listIndex={listIndex}
          onClose={() => setMenuOpen(false)}
          onRemove={onRemove}
          removeLabel={removeLabel}
        />
      ) : null}
    </div>
  );
}

export default memo(SongRow);
