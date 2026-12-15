import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  Heart, ListPlus, ListMusic, ListEnd, Play, Disc3, UserRound, Trash2, Plus, X, Check,
} from 'lucide-react';
import { useI18n } from '../i18n/index.js';
import { usePlayer } from '../context/PlayerContext.jsx';
import { useLibrary } from '../context/LibraryContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Modal, Spinner } from './ui.jsx';

/**
 * Context menu for a song: favorite, add to queue / play next, add to playlist,
 * view artist/album, optional custom remove action. Rendered in a portal and
 * closes on outside click, Escape, scroll or resize.
 */
export default function SongMenu({ song, anchor, list = null, listIndex = 0, onClose, onRemove = null, removeLabel = null }) {
  const { t } = useI18n();
  const player = usePlayer();
  const library = useLibrary();
  const toast = useToast();
  const menuRef = useRef(null);
  const [pos, setPos] = useState({ top: anchor?.top || 0, left: anchor?.left || 0 });
  const [pickerOpen, setPickerOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [creating, setCreating] = useState(false);

  const favorite = library.isFavorite(song.id);

  // keep the menu inside the viewport
  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    let top = anchor?.top || 0;
    let left = anchor?.left || 0;
    if (top + rect.height > window.innerHeight - 12) top = Math.max(12, (anchor?.top || 0) - rect.height - 44);
    if (left + rect.width > window.innerWidth - 12) left = Math.max(12, window.innerWidth - rect.width - 12);
    setPos({ top, left });
  }, [anchor]);

  useEffect(() => {
    const onDown = (e) => { if (menuRef.current && !menuRef.current.contains(e.target)) onClose?.(); };
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose?.(); } };
    const onScroll = () => onClose?.();
    document.addEventListener('mousedown', onDown, true);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', onScroll);
    const scroller = document.querySelector('.main-scroll');
    scroller?.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      document.removeEventListener('mousedown', onDown, true);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', onScroll);
      scroller?.removeEventListener('scroll', onScroll);
    };
  }, [onClose]);

  useEffect(() => {
    menuRef.current?.querySelector('[role="menuitem"]')?.focus?.();
  }, []);

  const run = (fn) => async (e) => {
    e?.stopPropagation?.();
    try { await fn(); } finally { onClose?.(); }
  };

  const handleFavorite = run(async () => {
    try {
      const nowFav = await library.toggleFavorite(song);
      toast.success(nowFav ? t('notifications.addedToFavorites') : t('notifications.removedFromFavorites'));
    } catch { /* handled in context */ }
  });

  const handleAddToPlaylist = async (playlistId, playlistName) => {
    setBusyId(playlistId);
    try {
      await library.addSongToPlaylist(playlistId, song);
      toast.success(t('playlists.songAdded', { name: playlistName }));
      setPickerOpen(false);
      onClose?.();
    } catch (err) {
      if (err?.code === 'SONG_ALREADY_IN_PLAYLIST' || err?.status === 409) toast.info(t('playlists.alreadyIn'));
      else toast.apiError(err);
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateAndAdd = async (e) => {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    setCreating(true);
    try {
      const p = await library.createPlaylist({ name });
      await library.addSongToPlaylist(p.id, song);
      toast.success(t('playlists.songAdded', { name }));
      setNewName('');
      setPickerOpen(false);
      onClose?.();
    } catch (err) {
      toast.apiError(err);
    } finally {
      setCreating(false);
    }
  };

  const menu = (
    <div
      ref={menuRef}
      className="song-menu"
      role="menu"
      aria-label={t('common.more')}
      style={{ position: 'fixed', top: pos.top, left: pos.left }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="song-menu-head">
        <img src={song.coverUrl} alt="" className="song-menu-cover" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />
        <div className="grow">
          <div className="song-menu-title truncate">{song.title}</div>
          <div className="song-menu-artist truncate">{song.artist?.name}</div>
        </div>
      </div>
      <div className="song-menu-list">
        <button
          type="button"
          role="menuitem"
          className="song-menu-item"
          onClick={run(() => { if (list && list.length) player.playQueue(list, listIndex); else player.playSong(song); })}
        >
          <Play size={16} /> {t('common.play')}
        </button>
        <button type="button" role="menuitem" className="song-menu-item" onClick={run(() => player.playNextInQueue(song))}>
          <ListEnd size={16} /> {t('common.playNext')}
        </button>
        <button type="button" role="menuitem" className="song-menu-item" onClick={run(() => player.addToQueue(song))}>
          <ListPlus size={16} /> {t('common.addToQueue')}
        </button>
        <button type="button" role="menuitem" className="song-menu-item" onClick={handleFavorite}>
          <Heart size={16} fill={favorite ? 'currentColor' : 'none'} />
          <span className={favorite ? 'text-pink' : ''}>{favorite ? t('common.unfavorite') : t('common.favorite')}</span>
        </button>
        <button
          type="button"
          role="menuitem"
          className="song-menu-item"
          onClick={(e) => { e.stopPropagation(); setPickerOpen((v) => !v); }}
          aria-expanded={pickerOpen}
        >
          <ListMusic size={16} /> {t('common.addToPlaylist')}
        </button>
        {song.artist?.slug ? (
          <Link to={`/artists/${song.artist.slug}`} role="menuitem" className="song-menu-item" onClick={() => onClose?.()}>
            <UserRound size={16} /> {t('common.viewArtist')}
          </Link>
        ) : null}
        {song.album?.slug ? (
          <Link to={`/albums/${song.album.slug}`} role="menuitem" className="song-menu-item" onClick={() => onClose?.()}>
            <Disc3 size={16} /> {t('common.viewAlbum')}
          </Link>
        ) : null}
        {onRemove ? (
          <>
            <div className="song-menu-sep" />
            <button type="button" role="menuitem" className="song-menu-item is-danger" onClick={run(onRemove)}>
              <Trash2 size={16} /> {removeLabel || t('common.delete')}
            </button>
          </>
        ) : null}
      </div>
    </div>
  );

  const picker = (
    <Modal open={pickerOpen} onClose={() => setPickerOpen(false)} title={t('playlists.pickPlaylist')} size="modal-sm">
      {library.playlists.length === 0 ? (
        <p className="state-desc">{t('playlists.pickPlaylistEmpty')}</p>
      ) : (
        <div className="playlist-picker">
          {library.playlists.map((p) => (
            <button
              key={p.id}
              type="button"
              className="playlist-picker-item"
              onClick={() => handleAddToPlaylist(p.id, p.name)}
              disabled={busyId === p.id}
            >
              <span className="playlist-picker-icon"><ListMusic size={16} /></span>
              <span className="grow truncate">{p.name}</span>
              <span className="muted small">{p.songCount ?? 0}</span>
              {busyId === p.id ? <Spinner size={15} /> : <Plus size={16} />}
            </button>
          ))}
        </div>
      )}
      <form className="playlist-picker-create" onSubmit={handleCreateAndAdd}>
        <input
          className="input"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder={t('playlists.namePlaceholder')}
          aria-label={t('playlists.name')}
          maxLength={160}
        />
        <button type="submit" className="btn btn-primary btn-sm" disabled={!newName.trim() || creating}>
          {creating ? <Spinner size={15} /> : <Check size={15} />} {t('playlists.pickPlaylistCreate')}
        </button>
      </form>
      <button type="button" className="sr-only" onClick={() => setPickerOpen(false)} aria-label={t('common.close')}><X size={14} /></button>
    </Modal>
  );

  return createPortal(
    <>
      {menu}
      {picker}
    </>,
    document.body,
  );
}
