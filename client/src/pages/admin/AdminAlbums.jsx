import { useCallback, useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Disc3 } from 'lucide-react';
import { useI18n, localized } from '../../i18n/index.js';
import { api } from '../../lib/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import { Modal, Spinner, EmptyState, LoadingState, ErrorState } from '../../components/ui.jsx';
import {
  AdminPageHead, AdminToolbar, AdminDeleteDialog, UploadField, FieldSelect, useAdminList, useDebounced,
} from '../../components/admin/AdminShared.jsx';

const EMPTY = { title: '', slug: '', artistId: '', genreId: '', releaseYear: '', albumType: 'album', coverUrl: '' };

function AlbumFormModal({ open, album, artists, genres, onClose, onSaved }) {
  const { t } = useI18n();
  const toast = useToast();
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const isEdit = Boolean(album?.id);

  useEffect(() => {
    if (!open) return;
    setError(''); setBusy(false);
    if (album?.id) {
      setForm({
        title: album.title || '', slug: album.slug || '',
        artistId: album.artist?.id ? String(album.artist.id) : '',
        genreId: album.genre?.id ? String(album.genre.id) : '',
        releaseYear: album.releaseYear ?? '', albumType: album.albumType || 'album', coverUrl: album.coverUrl || '',
      });
    } else setForm(EMPTY);
  }, [open, album]);

  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) { setError(t('errors.TITLE_REQUIRED')); return; }
    if (!form.artistId) { setError(t('errors.ARTIST_REQUIRED')); return; }
    setBusy(true); setError('');
    const payload = {
      title: form.title.trim(), slug: form.slug.trim() || undefined,
      artistId: Number(form.artistId),
      genreId: form.genreId ? Number(form.genreId) : null,
      releaseYear: form.releaseYear === '' ? null : Number(form.releaseYear),
      albumType: form.albumType,
      coverUrl: form.coverUrl.trim() || null,
    };
    try {
      if (isEdit) await api.adminUpdateAlbum(album.id, payload); else await api.adminCreateAlbum(payload);
      toast.success(isEdit ? t('admin.albums.updated') : t('admin.albums.created'));
      onSaved(); onClose();
    } catch (err) {
      setError(t(`errors.${err?.code || 'generic'}`, { fallback: t('errors.generic') }));
    } finally { setBusy(false); }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? t('admin.albums.edit') : t('admin.albums.add')}
      footer={(
        <>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} disabled={busy}>{t('admin.common.cancel')}</button>
          <button type="submit" form="album-form" className="btn btn-primary btn-sm" disabled={busy}>{busy ? <Spinner size={15} /> : null} {isEdit ? t('admin.common.update') : t('admin.common.create')}</button>
        </>
      )}
    >
      <form id="album-form" className="form-stack" onSubmit={submit}>
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <div className="form-row-2">
          <label className="field">
            <span className="field-label">{t('admin.albums.formTitle')} <span className="req">*</span></span>
            <input className="input" value={form.title} onChange={(e) => set('title')(e.target.value)} maxLength={160} required />
          </label>
          <FieldSelect label={<>{t('admin.albums.formArtist')} <span className="req">*</span></>} value={form.artistId} onChange={set('artistId')} required>
            <option value="">—</option>
            {artists.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </FieldSelect>
        </div>
        <div className="form-row-3">
          <FieldSelect label={t('admin.albums.formGenre')} value={form.genreId} onChange={set('genreId')}>
            <option value="">{t('admin.songs.formNoGenre')}</option>
            {genres.map((g) => <option key={g.id} value={g.id}>{g.nameVi === g.nameEn ? g.nameEn : `${g.nameVi} / ${g.nameEn}`}</option>)}
          </FieldSelect>
          <label className="field">
            <span className="field-label">{t('admin.albums.formYear')}</span>
            <input type="number" min="1900" max="2100" className="input" value={form.releaseYear} onChange={(e) => set('releaseYear')(e.target.value)} placeholder="2024" />
          </label>
          <FieldSelect label={t('admin.albums.formType')} value={form.albumType} onChange={set('albumType')}>
            <option value="album">{t('admin.albums.typeAlbum')}</option>
            <option value="single">{t('admin.albums.typeSingle')}</option>
            <option value="ep">{t('admin.albums.typeEp')}</option>
          </FieldSelect>
        </div>
        <UploadField kind="image" value={form.coverUrl} onChange={set('coverUrl')} label={t('admin.albums.formCover')} />
      </form>
    </Modal>
  );
}

export default function AdminAlbums() {
  const { t, lang } = useI18n();
  const toast = useToast();
  const [artists, setArtists] = useState([]);
  const [genres, setGenres] = useState([]);
  const [q, setQ] = useState('');
  const dq = useDebounced(q, 250);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);

  const fetcher = useCallback(() => api.adminAlbums(), []);
  const list = useAdminList(fetcher, []);
  useEffect(() => {
    Promise.all([api.adminArtists().then((r) => r.items || []).catch(() => []), api.adminGenres().then((r) => r.items || []).catch(() => [])])
      .then(([a, g]) => { setArtists(a); setGenres(g); });
  }, []);

  const filtered = (list.items || []).filter((a) => {
    if (!dq.trim()) return true;
    const term = dq.trim().toLowerCase();
    return a.title.toLowerCase().includes(term) || (a.artist?.name || '').toLowerCase().includes(term);
  });

  const remove = async () => {
    if (!deleting) return;
    try { await api.adminDeleteAlbum(deleting.id); toast.success(t('admin.albums.deleted')); setDeleting(null); list.reload(); }
    catch (err) { toast.apiError(err); }
  };

  return (
    <div className="admin-page">
      <AdminPageHead title={t('admin.albums.title')}>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => { setEditing(null); setFormOpen(true); }}><Plus size={15} aria-hidden="true" /> {t('admin.albums.add')}</button>
      </AdminPageHead>

      <AdminToolbar q={q} onQ={setQ} count={filtered.length} />

      {list.loading && !filtered.length ? <LoadingState /> : list.error ? <ErrorState description={t(`errors.${list.error}`, { fallback: t('errors.generic') })} onRetry={list.reload} /> : !filtered.length ? <EmptyState icon={Disc3} title={t('admin.common.noItems')} /> : (
        <div className="admin-table-wrap glass">
          <div className="admin-table-scroll">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>{t('admin.albums.colTitle')}</th>
                  <th>{t('admin.albums.colArtist')}</th>
                  <th>{t('admin.albums.colGenre')}</th>
                  <th className="num">{t('admin.albums.colYear')}</th>
                  <th>{t('admin.albums.colType')}</th>
                  <th className="num">{t('admin.albums.colSongs')}</th>
                  <th className="actions">{t('admin.common.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <div className="admin-cell-main">
                        <img src={a.coverUrl} alt="" className="admin-cell-cover" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />
                        <div className="grow"><div className="admin-cell-title truncate">{a.title}</div><div className="admin-cell-sub truncate">/{a.slug}</div></div>
                      </div>
                    </td>
                    <td>{a.artist?.name || '—'}</td>
                    <td>{a.genre ? localized(a.genre, 'name', lang) : '—'}</td>
                    <td className="num">{a.releaseYear || '—'}</td>
                    <td><span className="badge badge-muted">{a.albumType}</span></td>
                    <td className="num">{a.songCount ?? 0}</td>
                    <td className="actions">
                      <div className="admin-row-actions">
                        <button type="button" className="icon-btn sm" onClick={() => { setEditing(a); setFormOpen(true); }} title={t('common.edit')} aria-label={t('common.edit')}><Pencil size={15} /></button>
                        <button type="button" className="icon-btn sm danger-ghost" onClick={() => setDeleting(a)} title={t('common.delete')} aria-label={t('common.delete')}><Trash2 size={15} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <AlbumFormModal open={formOpen} album={editing} artists={artists} genres={genres} onClose={() => setFormOpen(false)} onSaved={list.reload} />
      <AdminDeleteDialog open={Boolean(deleting)} title={t('admin.albums.deleteConfirm')} description={t('admin.albums.deleteConfirmDesc', { title: deleting?.title || '' })} onCancel={() => setDeleting(null)} onConfirm={remove} />
    </div>
  );
}
