import { memo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, MoreHorizontal, Play, Pause, Activity } from 'lucide-react';
import { useI18n, localized } from '../i18n/index.js';
import { formatCompact } from '../lib/format.js';
import { usePlayer } from '../context/PlayerContext.jsx';
import { useLibrary } from '../context/LibraryContext.jsx';
import SongMenu from './SongMenu.jsx';

/**
 * Cover-forward song card used in horizontal carousels and grids.
 * Shows: album art, title, artist, play overlay, favorite and more-options
 * buttons, plus duration and plays for context.
 */
function SongCard({ song, list = null, listIndex = 0, badge = null, rank = null }) {
  const { t, lang } = useI18n();
  const player = usePlayer();
  const library = useLibrary();
  const [menuOpen, setMenuOpen] = useState(false);
  const [anchor, setAnchor] = useState(null);

  const isCurrent = player.currentSong?.id === song.id;
  const isPlayingThis = isCurrent && player.isPlaying;
  const favorite = library.isFavorite(song.id);

  const handlePlay = (e) => {
    e.stopPropagation();
    if (isCurrent) { player.togglePlay(); return; }
    if (list && list.length) player.playQueue(list, listIndex);
    else player.playSong(song);
  };

  const handleFav = async (e) => {
    e.stopPropagation();
    try { await library.toggleFavorite(song); } catch { /* toast handled */ }
  };

  const openMenu = (e) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    setAnchor({ top: rect.bottom + 6, left: Math.min(rect.left, window.innerWidth - 250) });
    setMenuOpen((o) => !o);
  };

  return (
    <article className={`song-card ${isCurrent ? 'is-current' : ''}`}>
      <div className="song-card-art">
        <img
          src={song.coverUrl}
          alt={`${song.title} – ${song.artist?.name || ''}`}
          loading="lazy"
          width={320}
          height={320}
          className="song-card-img"
          onError={(e) => { e.currentTarget.classList.add('is-broken'); }}
        />
        <span className="song-card-shade" aria-hidden="true" />
        {rank !== null ? <span className="song-card-rank" aria-hidden="true">#{rank}</span> : null}
        {badge ? <span className="song-card-badge badge">{badge}</span> : null}
        <span className="song-card-now" aria-hidden="true">
          {isPlayingThis ? (
            <span className="np-bars np-bars-lg"><i /><i /><i /><i /></span>
          ) : (
            <span className="song-card-now-eq"><i /><i /><i /></span>
          )}
        </span>
        <button
          type="button"
          className="song-card-play"
          onClick={handlePlay}
          aria-label={`${isPlayingThis ? t('common.pause') : t('common.play')}: ${song.title}`}
        >
          {isPlayingThis ? <Pause size={22} fill="currentColor" /> : <Play size={22} fill="currentColor" style={{ marginLeft: 2 }} />}
        </button>
        <div className="song-card-top-actions">
          <button
            type="button"
            className={`icon-btn song-card-icon ${favorite ? 'is-active' : ''}`}
            onClick={handleFav}
            aria-label={favorite ? t('common.unfavorite') : t('common.favorite')}
            aria-pressed={favorite}
          >
            <Heart size={17} fill={favorite ? 'currentColor' : 'none'} />
          </button>
          <button type="button" className="icon-btn song-card-icon" onClick={openMenu} aria-label={t('common.more')} aria-haspopup="menu" aria-expanded={menuOpen}>
            <MoreHorizontal size={18} />
          </button>
        </div>
      </div>
      <div className="song-card-meta">
        <Link to={`/songs/${song.slug}`} className="song-card-title truncate" title={song.title}>{song.title}</Link>
        <Link to={song.artist?.slug ? `/artists/${song.artist.slug}` : '#'} className="song-card-artist truncate">{song.artist?.name}</Link>
        <div className="song-card-foot">
          {song.genre ? (
            <span className="song-card-genre truncate" style={{ color: song.genre.colorFrom || undefined }}>{localized(song.genre, 'name', lang)}</span>
          ) : <span />}
          <span className="song-card-plays"><Activity size={12} aria-hidden="true" /> {formatCompact(song.plays, lang === 'vi' ? 'vi-VN' : 'en-US')}</span>
        </div>
      </div>
      {menuOpen ? (
        <SongMenu song={song} anchor={anchor} list={list} listIndex={listIndex} onClose={() => setMenuOpen(false)} />
      ) : null}
    </article>
  );
}

export default memo(SongCard);
