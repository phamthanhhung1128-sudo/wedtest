import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ListMusic, Plus, Play, Pencil, Trash2, Lock, Globe2, Music2, LogIn } from 'lucide-react';
import { useI18n } from '../i18n/index.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useLibrary } from '../context/LibraryContext.jsx';
import { usePlayer } from '../context/PlayerContext.jsx';
import { Modal, ConfirmDialog as Confirm, EmptyState, LoadingState, Spinner } from '../components/ui.jsx';
import { useToast } from '../context/ToastContext.jsx';

/** Shared create/rename playlist modal. */
export function PlaylistFormModal({ open, mode = 'create', initial = null, onClose, onSubmit }) {
  const { t } = useI18n();
  const [name, setName] = useState(initial?.name || '');
  const [description, setDescription] = useState(initial?.description || '');
  const [isPublic, setIsPublic] = useState(Boolean(initial?.isPublic));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const nameRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setName(initial?.name || '');
    setDescription(initial?.description || '');
    setIsPublic(Boolean(initial?.isPublic));
    setError('');
    setBusy(false);
  }, [open, initial]);

  const submit = async (e) => {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) { setError(t('errors.VALIDATION_ERROR')); nameRef.current?.focus(); return; }
    setBusy(true); setError('');
    try {
      await onSubmit({ name: clean, description: description.trim(), isPublic });
      onClose?.();
    } catch (err) {
      setError(t(`errors.${err?.code || 'generic'}`, { fallback: t('errors.generic') }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={mode === 'edit' ? t('playlists.editTitle') : t('playlists.createTitle')} initialFocusRef={nameRef}>
      <form onSubmit={submit} className="form-stack" id="playlist-form">
        <label className="field">
          <span className="field-label">{t('playlists.name')}</span>
          <input ref={nameRef} className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={160} placeholder={t('playlists.namePlaceholder')} required />
        </label>
        <label className="field">
          <span className="field-label">{t('playlists.description')} <span className="muted">({t('common.optional')})</span></span>
          <textarea className="textarea" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} rows={3} placeholder={t('playlists.descriptionPlaceholder')} />
        </label>
        <label className="check-row">
          <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} className="checkbox" />
          <span className="grow">
            <span className="check-title">{isPublic ? <Globe2 size={14} aria-hidden="true" /> : <Lock size={14} aria-hidden="true" />} {t('playlists.public')}</span>
            <span className="field-hint">{t('playlists.publicHint')}</span>
          </span>
        </label>
        {error ? <p className="field-error" role="alert">{error}</p> : null}
      </form>
      <div className="modal-foot-inline">
        <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>{t('common.cancel')}</button>
        <button type="submit" form="playlist-form" className="btn btn-primary" disabled={busy}>
          {busy ? <Spinner size={16} /> : null} {mode === 'edit' ? t('common.save') : t('playlists.create')}
        </button>
      </div>
    </Modal>
  );
}

/** All personal playlists as cover cards. */
export default function Playlists() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const library = useLibrary();
  const player = usePlayer();
  const [params, setParams] = useSearchParams();
  const [createOpen, setCreateOpen] = useState(params.get('new') === '1');
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [busyDelete, setBusyDelete] = useState(false);
  const toast = useToast();

  useEffect(() => {
    if (params.get('new') === '1') {
      setCreateOpen(true);
      const next = new URLSearchParams(params);
      next.delete('new');
      setParams(next, { replace: true });
    }
  }, [params, setParams]);

  const playlists = useMemo(() => [...(library.playlists || [])].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')), [library.playlists]);

  const handleCreate = async (payload) => {
    const created = await library.createPlaylist(payload);
    toast?.success(t('playlists.created'));
    if (created?.id) navigate(`/playlists/${created.id}`);
  };

  const handleRename = async (payload) => {
    if (!editing) return;
    await library.updatePlaylist(editing.id, { name: payload.name, description: payload.description });
    toast?.success(t('playlists.renamed'));
    setEditing(null);
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setBusyDelete(true);
    try {
      await library.deletePlaylist(deleting.id);
      toast?.success(t('playlists.deleted'));
      setDeleting(null);
    } catch (err) {
      toast?.apiError(err);
    } finally {
      setBusyDelete(false);
    }
  };

  return (
    <div className="page playlists-page">
      <header className="page-hero compact">
        <div>
          <span className="hero-eyebrow"><ListMusic size={14} aria-hidden="true" /> {t('nav.myPlaylists')}</span>
          <h1 className="page-title">{t('playlists.title')}</h1>
          <p className="page-subtitle">{t('playlists.subtitle')}</p>
        </div>
        <div className="page-hero-actions">
          <button type="button" className="btn btn-primary" onClick={() => setCreateOpen(true)}>
            <Plus size={17} aria-hidden="true" /> {t('playlists.new')}
          </button>
        </div>
      </header>

      {!isAuthenticated ? (
        <div className="notice glass">
          <LogIn size={18} aria-hidden="true" />
          <span className="grow">{t('playlists.guestHint')}</span>
          <Link to="/login" className="btn btn-primary btn-sm">{t('common.login')}</Link>
        </div>
      ) : null}

      {library.loading && !playlists.length ? (
        <LoadingState />
      ) : playlists.length === 0 ? (
        <EmptyState
          icon={ListMusic}
          title={t('playlists.noPlaylists')}
          description={t('playlists.emptyHint')}
          action={<button type="button" className="btn btn-primary btn-sm" onClick={() => setCreateOpen(true)}><Plus size={15} aria-hidden="true" /> {t('playlists.new')}</button>}
        />
      ) : (
        <div className="playlist-cards-grid">
          {playlists.map((p) => {
            const cover = p.coverUrl || p.songs?.[0]?.coverUrl || p.songCover || null;
            return (
              <article key={p.id} className="playlist-tile glass">
                <Link to={`/playlists/${p.id}`} className="playlist-tile-cover" aria-label={p.name}>
                  {cover ? <img src={cover} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.display = 'none'; }} /> : <span className="playlist-tile-fallback"><ListMusic size={34} aria-hidden="true" /></span>}
                  <span className="playlist-tile-shade" aria-hidden="true" />
                  <span className="playlist-tile-play" aria-hidden="true"><Play size={22} fill="currentColor" /></span>
                </Link>
                <div className="playlist-tile-body">
                  <Link to={`/playlists/${p.id}`} className="playlist-tile-name truncate" title={p.name}>{p.name}</Link>
                  <span className="playlist-tile-meta muted small truncate">
                    {t('playlists.songCount', { count: p.songCount ?? 0 })} · {p.isPublic ? t('playlists.public') : t('playlists.private')}
                  </span>
                  <div className="playlist-tile-actions">
                    <button type="button" className="btn btn-primary btn-sm" disabled={!p.songCount} onClick={async () => {
                      try {
                        const res = await library.getPlaylist(p.id);
                        const songs = res?.songs || [];
                        if (songs.length) player.playQueue(songs, 0, { type: 'playlist', id: p.id, name: p.name });
                        else toast?.info(t('playlists.emptyPlaylistHint'));
                      } catch (err) { toast?.apiError(err); }
                    }}>
                      <Play size={14} fill="currentColor" aria-hidden="true" /> {t('common.play')}
                    </button>
                    <button type="button" className="icon-btn sm" onClick={() => setEditing(p)} aria-label={t('playlists.rename')} title={t('playlists.rename')}><Pencil size={16} /></button>
                    <button type="button" className="icon-btn sm danger-ghost" onClick={() => setDeleting(p)} aria-label={t('common.delete')} title={t('common.delete')}><Trash2 size={16} /></button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <PlaylistFormModal open={createOpen} mode="create" onClose={() => setCreateOpen(false)} onSubmit={handleCreate} />
      <PlaylistFormModal open={Boolean(editing)} mode="edit" initial={editing} onClose={() => setEditing(null)} onSubmit={handleRename} />
      <Confirm
        open={Boolean(deleting)}
        title={t('playlists.deleteConfirm')}
        description={t('playlists.deleteConfirmDesc', { name: deleting?.name || '' })}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        danger
        loading={busyDelete}
        onCancel={() => setDeleting(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
