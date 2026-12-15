import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, ArrowUp, ArrowDown, Play, Shuffle, Pencil, Trash2, Music2, Plus, Lock, Globe2, Search, X, Check, Sparkles,
} from 'lucide-react';
import { useI18n, localized } from '../i18n/index.js';
import { api } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useLibrary } from '../context/LibraryContext.jsx';
import { usePlayer } from '../context/PlayerContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { ConfirmDialog, EmptyState, ErrorState, LoadingState, Modal, Spinner } from '../components/ui.jsx';
import TrackList from '../components/TrackList.jsx';
import { PlaylistFormModal } from './Playlists.jsx';

/** Add-songs modal: search the catalog and add tracks to a playlist. */
function AddSongsModal({ open, existingIds, busy, onClose, onAdd }) {
  const { t } = useI18n();
  const [q, setQ] = useState('');
  const [songs, setSongs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState(() => new Set());
  const timerRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setQ(''); setSelected(new Set());
  }, [open]);

  const load = useCallback(async (term) => {
    setLoading(true); setError(null);
    try {
      const res = term.trim()
        ? await api.search(term.trim())
        : await api.songs({ sort: 'trending', limit: 40 });
      setSongs(term.trim() ? (res.songs || []) : (res.items || []));
    } catch (err) {
      setError(err?.code || 'loadFailed');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => load(q), q ? 220 : 0);
    return () => clearTimeout(timerRef.current);
  }, [q, open, load]);

  const toggle = (id) => setSelected((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });

  const submit = async () => {
    const chosen = songs.filter((s) => selected.has(s.id));
    if (!chosen.length) return;
    await onAdd(chosen);
    setSelected(new Set());
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('playlists.addSongsTitle')}
      size="modal-lg"
      footer={(
        <>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} disabled={busy}>{t('common.cancel')}</button>
          <button type="button" className="btn btn-primary btn-sm" onClick={submit} disabled={busy || !selected.size}>
            {busy ? <Spinner size={15} /> : <Plus size={15} aria-hidden="true" />} {t('playlists.addSongs')} ({selected.size})
          </button>
        </>
      )}
    >
      <div className="add-songs-search">
        <Search size={16} aria-hidden="true" />
        <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('playlists.addSongsSearch')} aria-label={t('playlists.addSongsSearch')} maxLength={100} autoFocus />
        {q ? <button type="button" className="icon-btn sm" onClick={() => setQ('')} aria-label={t('common.close')}><X size={15} /></button> : null}
      </div>
      <div className="add-songs-list">
        {loading ? <LoadingState compact /> : error ? <ErrorState description={t(`errors.${error}`, { fallback: t('errors.loadFailed') })} onRetry={() => load(q)} /> : songs.length === 0 ? (
          <EmptyState icon={Music2} title={t('playlists.addSongsEmpty')} />
        ) : songs.map((s) => {
          const inList = existingIds.has(Number(s.id));
          const isSel = selected.has(Number(s.id));
          return (
            <button key={s.id} type="button" className={`add-song-row ${isSel ? 'is-selected' : ''}`} disabled={inList} onClick={() => toggle(Number(s.id))} aria-pressed={isSel}>
              <img src={s.coverUrl} alt="" className="add-song-cover" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />
              <span className="grow">
                <span className="add-song-title truncate">{s.title}</span>
                <span className="add-song-sub truncate">{s.artist?.name}{s.genre ? ` · ${localized(s.genre, 'name', 'vi') === localized(s.genre, 'name', 'en') ? localized(s.genre, 'name', 'en') : ''}` : ''}</span>
              </span>
              {inList ? <span className="badge badge-muted"><Check size={12} aria-hidden="true" /> {t('playlists.alreadyIn')}</span> : null}
              <span className={`add-song-check ${isSel ? 'is-on' : ''}`} aria-hidden="true">{isSel ? <Check size={15} /> : <Plus size={15} />}</span>
            </button>
          );
        })}
      </div>
    </Modal>
  );
}

/** Personal playlist detail: reorder, remove, rename, add songs, play all. */
function MyPlaylistView({ id }) {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const library = useLibrary();
  const player = usePlayer();
  const toast = useToast();
  const [playlist, setPlaylist] = useState(null);
  const [songs, setSongs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [editOpen, setEditOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [removing, setRemoving] = useState(null);
  const [busy, setBusy] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [reordering, setReordering] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const res = await library.getPlaylist(id);
      if (!res) { setError('PLAYLIST_NOT_FOUND'); return; }
      setPlaylist(res);
      setSongs(res.songs || []);
    } catch (err) {
      setError(err?.code || 'loadFailed');
    } finally {
      setLoading(false);
    }
  }, [id, library.getPlaylist]);

  useEffect(() => { load(); }, [load]);

  const existingIds = useMemo(() => new Set(songs.map((s) => Number(s.id))), [songs]);

  const persistOrder = async (nextSongs) => {
    setSongs(nextSongs);
    setReordering(true);
    try {
      await library.reorderPlaylist(id, nextSongs.map((s) => s.id));
      toast.success(t('playlists.orderSaved'));
    } catch (err) {
      toast.apiError(err);
      load();
    } finally {
      setReordering(false);
    }
  };

  const move = (index, dir) => {
    const target = index + dir;
    if (target < 0 || target >= songs.length) return;
    const next = [...songs];
    [next[index], next[target]] = [next[target], next[index]];
    persistOrder(next);
  };

  const handleRemove = async (song) => {
    setRemoving(song.id);
    try {
      await library.removeSongFromPlaylist(id, song.id);
      toast.success(t('playlists.songRemoved'));
      setSongs((list) => list.filter((s) => Number(s.id) !== Number(song.id)));
      setPlaylist((p) => (p ? { ...p, songCount: Math.max(0, (p.songCount ?? songs.length) - 1) } : p));
    } catch (err) {
      toast.apiError(err);
    } finally {
      setRemoving(null);
    }
  };

  const handleAdd = async (chosen) => {
    setBusy(true);
    try {
      const added = await library.addSongsToPlaylist(id, chosen);
      if (added > 0) toast.success(t('playlists.songAdded'));
      setAddOpen(false);
      await load();
    } catch (err) {
      toast.apiError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleEdit = async (payload) => {
    await library.updatePlaylist(id, payload);
    toast.success(t('playlists.renamed'));
    setPlaylist((p) => ({ ...p, ...payload }));
    setEditOpen(false);
  };

  const handleDelete = async () => {
    setDeleteBusy(true);
    try {
      await library.deletePlaylist(id);
      toast.success(t('playlists.deleted'));
      navigate('/playlists');
    } catch (err) {
      toast.apiError(err);
    } finally {
      setDeleteBusy(false);
    }
  };

  if (loading) return <LoadingState />;
  if (error) {
    return error === 'PLAYLIST_NOT_FOUND' || error === 'NOT_FOUND' ? (
      <EmptyState
        icon={Music2}
        title={t('playlists.notFound')}
        description={t('playlists.notFoundHint')}
        action={<Link to="/playlists" className="btn btn-primary btn-sm"><ArrowLeft size={15} aria-hidden="true" /> {t('playlists.backToPlaylists')}</Link>}
      />
    ) : <ErrorState description={t(`errors.${error}`, { fallback: t('errors.loadFailed') })} onRetry={load} />;
  }
  if (!playlist) return null;

  const totalSec = songs.reduce((acc, s) => acc + (s.durationSec || 0), 0);
  const ctx = { type: 'playlist', id: playlist.id, name: playlist.name };

  return (
    <>
      <Link to="/playlists" className="back-link"><ArrowLeft size={16} aria-hidden="true" /> {t('playlists.backToPlaylists')}</Link>

      <header className="pl-hero">
        <div className="pl-hero-cover">
          {(playlist.coverUrl || songs[0]?.coverUrl) ? (
            <img src={playlist.coverUrl || songs[0]?.coverUrl} alt="" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
          ) : (
            <span className="pl-hero-fallback"><Music2 size={44} aria-hidden="true" /></span>
          )}
          <span className="pl-hero-glow" aria-hidden="true" />
        </div>
        <div className="pl-hero-info">
          <span className="hero-eyebrow">{playlist.isPublic ? <><Globe2 size={13} aria-hidden="true" /> {t('playlists.public')}</> : <><Lock size={13} aria-hidden="true" /> {t('playlists.private')}</>}</span>
          <h1 className="page-title">{playlist.name}</h1>
          {playlist.description ? <p className="page-subtitle">{playlist.description}</p> : null}
          <div className="pl-meta muted small">
            <span>{t('playlists.songCount', { count: songs.length })}</span>
            {totalSec > 0 ? <span>· {Math.round(totalSec / 60)} {t('common.minutes')}</span> : null}
            {reordering ? <span className="pl-saving"><Spinner size={13} /> {t('common.saving')}</span> : null}
          </div>
          <div className="detail-hero-actions">
            <button type="button" className="btn btn-primary" disabled={!songs.length} onClick={() => songs.length && player.playQueue(songs, 0, ctx)}>
              <Play size={17} fill="currentColor" aria-hidden="true" /> {t('common.playAll')}
            </button>
            <button type="button" className="btn btn-ghost" disabled={!songs.length} onClick={() => { if (songs.length) { if (!player.shuffle) player.toggleShuffle(); player.playQueue(songs, Math.floor(Math.random() * songs.length), ctx); } }}>
              <Shuffle size={17} aria-hidden="true" /> {t('common.shufflePlay')}
            </button>
            <button type="button" className="btn btn-outline" onClick={() => setAddOpen(true)}><Plus size={16} aria-hidden="true" /> {t('playlists.addSongs')}</button>
            <button type="button" className="icon-btn" onClick={() => setEditOpen(true)} aria-label={t('playlists.rename')} title={t('playlists.rename')}><Pencil size={17} /></button>
            <button type="button" className="icon-btn danger-ghost" onClick={() => setDeleteOpen(true)} aria-label={t('common.delete')} title={t('common.delete')}><Trash2 size={17} /></button>
          </div>
        </div>
      </header>

      <section className="section">
        {songs.length === 0 ? (
          <EmptyState
            icon={Music2}
            title={t('playlists.emptyPlaylistTitle')}
            description={t('playlists.emptyPlaylistHint')}
            action={<button type="button" className="btn btn-primary btn-sm" onClick={() => setAddOpen(true)}><Plus size={15} aria-hidden="true" /> {t('playlists.addSongs')}</button>}
          />
        ) : (
          <>
            <p className="reorder-hint muted small"><Sparkles size={13} aria-hidden="true" /> {t('playlists.reorderHint')}</p>
            <TrackList
              songs={songs}
              showAlbum
              onRemove={removing ? null : handleRemove}
              removeLabel={t('playlists.removeSong')}
              moveControls={(song, i) => (
                <span className="move-controls">
                  <button type="button" className="icon-btn sm" disabled={i === 0 || reordering} onClick={(e) => { e.stopPropagation(); move(i, -1); }} aria-label={t('playlists.moveUp')} title={t('playlists.moveUp')}><ArrowUp size={15} /></button>
                  <button type="button" className="icon-btn sm" disabled={i === songs.length - 1 || reordering} onClick={(e) => { e.stopPropagation(); move(i, 1); }} aria-label={t('playlists.moveDown')} title={t('playlists.moveDown')}><ArrowDown size={15} /></button>
                </span>
              )}
            />
          </>
        )}
      </section>

      <AddSongsModal open={addOpen} existingIds={existingIds} busy={busy} onClose={() => setAddOpen(false)} onAdd={handleAdd} />
      <PlaylistFormModal open={editOpen} mode="edit" initial={playlist} onClose={() => setEditOpen(false)} onSubmit={handleEdit} />
      <ConfirmDialog
        open={deleteOpen}
        title={t('playlists.deleteConfirm')}
        description={t('playlists.deleteConfirmDesc', { name: playlist.name })}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        danger
        loading={deleteBusy}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
      />
    </>
  );
}

/** Public (featured) playlist view. */
function FeaturedPlaylistView({ id }) {
  const { t } = useI18n();
  const player = usePlayer();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const res = await api.featuredPlaylist(id);
      setData(res);
    } catch (err) {
      setError(err?.code || 'loadFailed');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  if (loading) return <LoadingState />;
  if (error) {
    return error === 'PLAYLIST_NOT_FOUND' ? (
      <EmptyState
        icon={Music2}
        title={t('playlists.notFound')}
        description={t('playlists.notFoundHint')}
        action={<Link to="/explore" className="btn btn-primary btn-sm"><ArrowLeft size={15} aria-hidden="true" /> {t('nav.explore')}</Link>}
      />
    ) : <ErrorState description={t(`errors.${error}`, { fallback: t('errors.loadFailed') })} onRetry={load} />;
  }
  if (!data) return null;

  const { playlist, songs = [] } = data;
  const totalSec = songs.reduce((acc, s) => acc + (s.durationSec || 0), 0);
  const cover = playlist.coverUrl || songs[0]?.coverUrl;
  const ctx = { type: 'featured', id: playlist.id, name: playlist.name };

  return (
    <>
      <Link to="/explore" className="back-link"><ArrowLeft size={16} aria-hidden="true" /> {t('nav.explore')}</Link>

      <header className="pl-hero">
        <div className="pl-hero-cover">
          {cover ? <img src={cover} alt="" onError={(e) => { e.currentTarget.style.display = 'none'; }} /> : <span className="pl-hero-fallback"><Music2 size={44} aria-hidden="true" /></span>}
          <span className="pl-hero-glow" aria-hidden="true" />
        </div>
        <div className="pl-hero-info">
          <span className="hero-eyebrow"><Sparkles size={13} aria-hidden="true" /> {t('playlists.curated')}</span>
          <h1 className="page-title">{playlist.name}</h1>
          {playlist.description ? <p className="page-subtitle">{playlist.description}</p> : null}
          <div className="pl-meta muted small">
            <span>{t('playlists.songCount', { count: songs.length })}</span>
            {totalSec > 0 ? <span>· {Math.round(totalSec / 60)} {t('common.minutes')}</span> : null}
          </div>
          <div className="detail-hero-actions">
            <button type="button" className="btn btn-primary" disabled={!songs.length} onClick={() => songs.length && player.playQueue(songs, 0, ctx)}>
              <Play size={17} fill="currentColor" aria-hidden="true" /> {t('common.playAll')}
            </button>
            <button type="button" className="btn btn-ghost" disabled={!songs.length} onClick={() => { if (songs.length) { if (!player.shuffle) player.toggleShuffle(); player.playQueue(songs, Math.floor(Math.random() * songs.length), ctx); } }}>
              <Shuffle size={17} aria-hidden="true" /> {t('common.shufflePlay')}
            </button>
          </div>
        </div>
      </header>

      <section className="section">
        <TrackList songs={songs} showAlbum showPlays emptyIcon={Music2} emptyTitle={t('playlists.emptyPlaylistTitle')} emptyDescription={t('playlists.emptyPlaylistHint')} />
      </section>
    </>
  );
}

export default function PlaylistDetail() {
  const { t } = useI18n();
  const { id } = useParams();
  const { isAuthenticated, loading: authLoading } = useAuth();
  const library = useLibrary();
  const isLocal = String(id).startsWith('local-');

  if (authLoading && !library.ready) return <div className="page"><LoadingState /></div>;
  if (!isAuthenticated && !isLocal) {
    return (
      <div className="page">
        <EmptyState
          icon={Lock}
          title={t('playlists.notFound')}
          description={t('playlists.guestHint')}
          action={<Link to="/login" className="btn btn-primary btn-sm">{t('common.login')}</Link>}
        />
      </div>
    );
  }
  return <div className="page playlist-detail"><MyPlaylistView id={id} /></div>;
}

/** Route: /playlists/featured/:id */
export function FeaturedPlaylistPage() {
  const { id } = useParams();
  return <div className="page playlist-detail"><FeaturedPlaylistView id={id} /></div>;
}
