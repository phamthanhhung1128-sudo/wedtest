import { useCallback, useEffect, useState } from 'react';
import {
  Plus, Pencil, Trash2, ListMusic, ListPlus, X, ArrowUp, ArrowDown, Search, Play,
} from 'lucide-react';
import { useI18n } from '../../i18n/index.js';
import { api } from '../../lib/api.js';
import { formatTime } from '../../lib/format.js';
import { useToast } from '../../context/ToastContext.jsx';
import { Modal, Spinner, EmptyState, LoadingState, ErrorState } from '../../components/ui.jsx';
import {
  AdminPageHead, AdminToolbar, AdminDeleteDialog, UploadField, CheckField, useAdminList, useDebounced,
} from '../../components/admin/AdminShared.jsx';

const EMPTY = { name: '', description: '', isFeatured: true, isPublic: true, coverUrl: '' };

function PlaylistFormModal({ open, playlist, onClose, onSaved }) {
  const { t } = useI18n();
  const toast = useToast();
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const isEdit = Boolean(playlist?.id);

  useEffect(() => {
    if (!open) return;
    setError(''); setBusy(false);
    if (playlist?.id) {
      setForm({
        name: playlist.name || '', description: playlist.description || '',
        isFeatured: Boolean(playlist.isFeatured), isPublic: playlist.isPublic !== false, coverUrl: playlist.coverUrl || '',
      });
    } else setForm(EMPTY);
  }, [open, playlist]);

  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) { setError(t('errors.PLAYLIST_NAME_REQUIRED')); return; }
    setBusy(true); setError('');
    const payload = { name: form.name.trim(), description: form.description.trim() || null, isFeatured: form.isFeatured, isPublic: form.isPublic, coverUrl: form.coverUrl.trim() || null };
    try {
      if (isEdit) await api.adminUpdatePlaylist(playlist.id, payload); else await api.adminCreatePlaylist(payload);
      toast.success(isEdit ? t('admin.playlists.updated') : t('admin.playlists.created'));
      onSaved(); onClose();
    } catch (err) {
      setError(t(`errors.${err?.code || 'generic'}`, { fallback: t('errors.generic') }));
    } finally { setBusy(false); }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? t('admin.playlists.edit') : t('admin.playlists.add')}
      footer={(
        <>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} disabled={busy}>{t('admin.common.cancel')}</button>
          <button type="submit" form="admin-playlist-form" className="btn btn-primary btn-sm" disabled={busy}>{busy ? <Spinner size={15} /> : null} {isEdit ? t('admin.common.update') : t('admin.common.create')}</button>
        </>
      )}
    >
      <form id="admin-playlist-form" className="form-stack" onSubmit={submit}>
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <label className="field">
          <span className="field-label">{t('admin.playlists.formName')} <span className="req">*</span></span>
          <input className="input" value={form.name} onChange={(e) => set('name')(e.target.value)} maxLength={160} required />
        </label>
        <label className="field">
          <span className="field-label">{t('admin.playlists.formDescription')}</span>
          <textarea className="textarea" rows={3} value={form.description} onChange={(e) => set('description')(e.target.value)} maxLength={500} />
        </label>
        <UploadField kind="image" value={form.coverUrl} onChange={set('coverUrl')} label={t('admin.songs.formCover')} />
        <div className="form-row-2">
          <CheckField id="pl-featured" label={t('admin.playlists.formFeatured')} checked={form.isFeatured} onChange={set('isFeatured')} />
          <CheckField id="pl-public" label={t('admin.playlists.formPublic')} checked={form.isPublic} onChange={set('isPublic')} />
        </div>
      </form>
    </Modal>
  );
}

/** Manage the songs inside a playlist: remove, reorder, add from catalog. */
function PlaylistSongsModal({ playlist, onClose }) {
  const { t } = useI18n();
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [reordering, setReordering] = useState(false);
  const [adding, setAdding] = useState(false);
  const [catalog, setCatalog] = useState([]);
  const [catQ, setCatQ] = useState('');
  const [catLoading, setCatLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const res = await api.adminPlaylistSongs(playlist.id);
      setItems(res.items || []);
    } catch (err) { setError(err?.code || 'generic'); } finally { setLoading(false); }
  }, [playlist.id]);

  useEffect(() => { load(); }, [load]);

  // load the catalog once when the picker is opened
  const openPicker = async () => {
    setAdding(true);
    if (catalog.length) return;
    setCatLoading(true);
    try {
      const res = await api.adminSongs({ limit: 100, published: '1' });
      setCatalog(res.items || []);
    } catch (err) { toast.apiError(err); }
    finally { setCatLoading(false); }
  };

  const removeSong = async (song) => {
    setBusyId(song.id);
    try {
      await api.adminRemovePlaylistSong(playlist.id, song.id);
      toast.success(t('admin.playlists.songRemoved'));
      setItems((list) => list.filter((s) => s.id !== song.id));
    } catch (err) { toast.apiError(err); } finally { setBusyId(null); }
  };

  const addSong = async (song) => {
    setBusyId(song.id);
    try {
      await api.adminAddPlaylistSong(playlist.id, song.id);
      toast.success(t('admin.playlists.songAdded'));
      await load();
    } catch (err) { toast.apiError(err); } finally { setBusyId(null); }
  };

  const move = async (index, dir) => {
    const target = index + dir;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    [next[index], next[target]] = [next[target], next[index]];
    setItems(next);
    setReordering(true);
    try {
      await api.adminReorderPlaylist(playlist.id, next.map((s) => s.id));
    } catch (err) {
      toast.apiError(err);
      load();
    } finally { setReordering(false); }
  };

  const existing = new Set(items.map((s) => s.id));
  const q = catQ.trim().toLowerCase();
  const filteredCatalog = catalog.filter((s) => !existing.has(s.id) && (!q || s.title.toLowerCase().includes(q) || (s.artist?.name || '').toLowerCase().includes(q)));

  return (
    <Modal
      open
      onClose={onClose}
      title={`${playlist.name} — ${t('admin.playlists.songsOf', { name: playlist.name })}`}
      size="modal-lg"
      footer={<button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>{t('common.close')}</button>}
    >
      <div className="admin-pl-toolbar">
        <span className="badge badge-muted">{t('admin.playlists.colSongs')}: {items.length}</span>
        {reordering ? <span className="small muted"><Spinner size={13} /> {t('common.saving')}</span> : null}
        <button type="button" className="btn btn-primary btn-sm" onClick={() => (adding ? setAdding(false) : openPicker())}>
          {adding ? <X size={14} aria-hidden="true" /> : <ListPlus size={14} aria-hidden="true" />} {adding ? t('common.close') : t('admin.playlists.addSong')}
        </button>
      </div>

      {adding ? (
        <div className="admin-pl-picker">
          <div className="admin-search">
            <Search size={15} aria-hidden="true" />
            <input className="input" value={catQ} onChange={(e) => setCatQ(e.target.value)} placeholder={t('admin.playlists.pickSong')} aria-label={t('admin.playlists.pickSong')} maxLength={100} />
          </div>
          {catLoading ? <LoadingState compact /> : filteredCatalog.length === 0 ? <p className="muted small" style={{ padding: '8px 2px' }}>{t('admin.common.noItems')}</p> : (
            <div className="admin-pl-picker-list">
              {filteredCatalog.slice(0, 40).map((s) => (
                <div key={s.id} className="admin-pl-picker-row">
                  <img src={s.coverUrl} alt="" className="admin-cell-cover" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />
                  <span className="grow"><span className="admin-cell-title truncate">{s.title}</span><span className="admin-cell-sub truncate">{s.artist?.name}</span></span>
                  <button type="button" className="btn btn-ghost btn-sm" disabled={busyId === s.id} onClick={() => addSong(s)}>
                    {busyId === s.id ? <Spinner size={14} /> : <Plus size={14} aria-hidden="true" />} {t('common.addToPlaylist')}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {loading ? <LoadingState compact /> : error ? <ErrorState description={t(`errors.${error}`, { fallback: t('errors.generic') })} onRetry={load} /> : items.length === 0 ? <EmptyState icon={ListMusic} title={t('admin.common.noItems')} /> : (
        <ol className="admin-pl-songs">
          {items.map((s, i) => (
            <li key={`${s.id}-${s.entryId}`} className="admin-pl-song-row">
              <span className="admin-rank-num">{i + 1}</span>
              <img src={s.coverUrl} alt="" className="admin-cell-cover" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />
              <span className="grow"><span className="admin-cell-title truncate">{s.title}</span><span className="admin-cell-sub truncate">{s.artistName}</span></span>
              <span className="admin-cell-sub">{formatTime(s.durationSec)}</span>
              <span className="move-controls">
                <button type="button" className="icon-btn sm" disabled={i === 0 || reordering} onClick={() => move(i, -1)} aria-label={t('playlists.moveUp')}><ArrowUp size={14} /></button>
                <button type="button" className="icon-btn sm" disabled={i === items.length - 1 || reordering} onClick={() => move(i, 1)} aria-label={t('playlists.moveDown')}><ArrowDown size={14} /></button>
              </span>
              <button type="button" className="icon-btn sm danger-ghost" disabled={busyId === s.id} onClick={() => removeSong(s)} aria-label={t('admin.playlists.removeSong')} title={t('admin.playlists.removeSong')}>
                {busyId === s.id ? <Spinner size={14} /> : <Trash2 size={14} />}
              </button>
            </li>
          ))}
        </ol>
      )}
    </Modal>
  );
}

export default function AdminPlaylists() {
  const { t } = useI18n();
  const toast = useToast();
  const [q, setQ] = useState('');
  const dq = useDebounced(q, 250);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [songsOf, setSongsOf] = useState(null);

  const fetcher = useCallback(() => api.adminPlaylists(), []);
  const list = useAdminList(fetcher, []);
  const filtered = (list.items || []).filter((p) => !dq.trim() || `${p.name} ${p.ownerUsername || ''}`.toLowerCase().includes(dq.trim().toLowerCase()));

  const remove = async () => {
    if (!deleting) return;
    try { await api.adminDeletePlaylist(deleting.id); toast.success(t('admin.playlists.deleted')); setDeleting(null); list.reload(); }
    catch (err) { toast.apiError(err); }
  };

  const toggleFlag = async (p, key) => {
    try { await api.adminUpdatePlaylist(p.id, { [key]: !p[key] }); list.reload(); }
    catch (err) { toast.apiError(err); }
  };

  return (
    <div className="admin-page">
      <AdminPageHead title={t('admin.playlists.title')}>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => { setEditing(null); setFormOpen(true); }}><Plus size={15} aria-hidden="true" /> {t('admin.playlists.add')}</button>
      </AdminPageHead>

      <AdminToolbar q={q} onQ={setQ} count={filtered.length} />

      {list.loading && !filtered.length ? <LoadingState /> : list.error ? <ErrorState description={t(`errors.${list.error}`, { fallback: t('errors.generic') })} onRetry={list.reload} /> : !filtered.length ? <EmptyState icon={ListMusic} title={t('admin.common.noItems')} /> : (
        <div className="admin-table-wrap glass">
          <div className="admin-table-scroll">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>{t('admin.playlists.colName')}</th>
                  <th>{t('admin.playlists.colOwner')}</th>
                  <th className="num">{t('admin.playlists.colSongs')}</th>
                  <th>{t('admin.playlists.colFeatured')}</th>
                  <th>{t('admin.playlists.colPublic')}</th>
                  <th className="actions">{t('admin.common.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <div className="admin-cell-main">
                        <span className="admin-pl-cover">{p.coverUrl ? <img src={p.coverUrl} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} /> : <ListMusic size={18} aria-hidden="true" />}</span>
                        <div className="grow"><div className="admin-cell-title truncate">{p.name}</div><div className="admin-cell-sub truncate">{p.description || '—'}</div></div>
                      </div>
                    </td>
                    <td>{p.ownerUsername ? `@${p.ownerUsername}` : <span className="badge badge-muted">{t('admin.playlists.system')}</span>}</td>
                    <td className="num">{p.songCount ?? 0}</td>
                    <td><button type="button" className={`badge admin-toggle-badge ${p.isFeatured ? 'badge-pink' : 'badge-muted'}`} onClick={() => toggleFlag(p, 'isFeatured')}>{p.isFeatured ? t('admin.common.yes') : t('admin.common.no')}</button></td>
                    <td><button type="button" className={`badge admin-toggle-badge ${p.isPublic ? 'badge-green' : 'badge-muted'}`} onClick={() => toggleFlag(p, 'isPublic')}>{p.isPublic ? t('admin.common.yes') : t('admin.common.no')}</button></td>
                    <td className="actions">
                      <div className="admin-row-actions">
                        <button type="button" className="icon-btn sm" onClick={() => setSongsOf(p)} title={t('admin.playlists.songsOf', { name: p.name })} aria-label={t('admin.playlists.songsOf', { name: p.name })}><ListPlus size={15} /></button>
                        {p.isFeatured && p.isPublic ? (
                          <a href={`/playlists/featured/${p.id}`} target="_blank" rel="noreferrer" className="icon-btn sm" title={t('common.viewDetails')} aria-label={t('common.viewDetails')}><Play size={15} /></a>
                        ) : null}
                        <button type="button" className="icon-btn sm" onClick={() => { setEditing(p); setFormOpen(true); }} title={t('common.edit')} aria-label={t('common.edit')}><Pencil size={15} /></button>
                        <button type="button" className="icon-btn sm danger-ghost" onClick={() => setDeleting(p)} title={t('common.delete')} aria-label={t('common.delete')}><Trash2 size={15} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <PlaylistFormModal open={formOpen} playlist={editing} onClose={() => setFormOpen(false)} onSaved={list.reload} />
      {songsOf ? <PlaylistSongsModal playlist={songsOf} onClose={() => { setSongsOf(null); list.reload(); }} /> : null}
      <AdminDeleteDialog open={Boolean(deleting)} title={t('admin.playlists.deleteConfirm')} description={t('admin.playlists.deleteConfirmDesc', { name: deleting?.name || '' })} onCancel={() => setDeleting(null)} onConfirm={remove} />
    </div>
  );
}
