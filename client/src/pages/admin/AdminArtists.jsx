import { useCallback, useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, MicVocal } from 'lucide-react';
import { useI18n } from '../../i18n/index.js';
import { api } from '../../lib/api.js';
import { formatCompact } from '../../lib/format.js';
import { useToast } from '../../context/ToastContext.jsx';
import { Modal, Spinner, EmptyState, LoadingState, ErrorState, Avatar } from '../../components/ui.jsx';
import {
  AdminPageHead, AdminToolbar, AdminDeleteDialog, UploadField, CheckField, useAdminList, useDebounced,
} from '../../components/admin/AdminShared.jsx';

const EMPTY = { name: '', slug: '', bioVi: '', bioEn: '', avatarUrl: '', coverUrl: '', isFeatured: false };

function ArtistFormModal({ open, artist, onClose, onSaved }) {
  const { t } = useI18n();
  const toast = useToast();
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const isEdit = Boolean(artist?.id);

  useEffect(() => {
    if (!open) return;
    setError(''); setBusy(false);
    if (artist?.id) {
      setForm({
        name: artist.name || '', slug: artist.slug || '', bioVi: artist.bioVi || '', bioEn: artist.bioEn || '',
        avatarUrl: artist.avatarUrl || '', coverUrl: artist.coverUrl || '', isFeatured: Boolean(artist.isFeatured),
      });
    } else setForm(EMPTY);
  }, [open, artist]);

  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) { setError(t('errors.ARTIST_NAME_REQUIRED')); return; }
    setBusy(true); setError('');
    const payload = {
      name: form.name.trim(), slug: form.slug.trim() || undefined,
      bioVi: form.bioVi.trim() || null, bioEn: form.bioEn.trim() || null,
      avatarUrl: form.avatarUrl.trim() || null, coverUrl: form.coverUrl.trim() || null,
      isFeatured: form.isFeatured,
    };
    try {
      if (isEdit) await api.adminUpdateArtist(artist.id, payload); else await api.adminCreateArtist(payload);
      toast.success(isEdit ? t('admin.artists.updated') : t('admin.artists.created'));
      onSaved(); onClose();
    } catch (err) {
      setError(t(`errors.${err?.code || 'generic'}`, { fallback: t('errors.generic') }));
    } finally { setBusy(false); }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? t('admin.artists.edit') : t('admin.artists.add')}
      size="modal-lg"
      footer={(
        <>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} disabled={busy}>{t('admin.common.cancel')}</button>
          <button type="submit" form="artist-form" className="btn btn-primary btn-sm" disabled={busy}>{busy ? <Spinner size={15} /> : null} {isEdit ? t('admin.common.update') : t('admin.common.create')}</button>
        </>
      )}
    >
      <form id="artist-form" className="form-stack" onSubmit={submit}>
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <div className="form-row-2">
          <label className="field">
            <span className="field-label">{t('admin.artists.formName')} <span className="req">*</span></span>
            <input className="input" value={form.name} onChange={(e) => set('name')(e.target.value)} maxLength={120} required />
          </label>
          <CheckField id="artist-featured" label={t('admin.artists.formFeatured')} checked={form.isFeatured} onChange={set('isFeatured')} />
        </div>
        <div className="form-row-2">
          <label className="field">
            <span className="field-label">{t('admin.artists.formBioVi')}</span>
            <textarea className="textarea" rows={4} value={form.bioVi} onChange={(e) => set('bioVi')(e.target.value)} maxLength={5000} />
          </label>
          <label className="field">
            <span className="field-label">{t('admin.artists.formBioEn')}</span>
            <textarea className="textarea" rows={4} value={form.bioEn} onChange={(e) => set('bioEn')(e.target.value)} maxLength={5000} />
          </label>
        </div>
        <div className="form-row-2">
          <UploadField kind="image" value={form.avatarUrl} onChange={set('avatarUrl')} label={t('admin.artists.formAvatar')} />
          <UploadField kind="image" value={form.coverUrl} onChange={set('coverUrl')} label={t('admin.artists.formCover')} />
        </div>
      </form>
    </Modal>
  );
}

export default function AdminArtists() {
  const { t, lang } = useI18n();
  const locale = lang === 'vi' ? 'vi-VN' : 'en-US';
  const toast = useToast();
  const [q, setQ] = useState('');
  const dq = useDebounced(q, 250);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);

  const fetcher = useCallback(() => api.adminArtists(), []);
  const list = useAdminList(fetcher, []);
  const filtered = (list.items || []).filter((a) => !dq.trim() || a.name.toLowerCase().includes(dq.trim().toLowerCase()));

  const remove = async () => {
    if (!deleting) return;
    try { await api.adminDeleteArtist(deleting.id); toast.success(t('admin.artists.deleted')); setDeleting(null); list.reload(); }
    catch (err) { toast.apiError(err); }
  };

  return (
    <div className="admin-page">
      <AdminPageHead title={t('admin.artists.title')}>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => { setEditing(null); setFormOpen(true); }}><Plus size={15} aria-hidden="true" /> {t('admin.artists.add')}</button>
      </AdminPageHead>

      <AdminToolbar q={q} onQ={setQ} count={filtered.length} />

      {list.loading && !filtered.length ? <LoadingState /> : list.error ? <ErrorState description={t(`errors.${list.error}`, { fallback: t('errors.generic') })} onRetry={list.reload} /> : !filtered.length ? <EmptyState icon={MicVocal} title={t('admin.common.noItems')} /> : (
        <div className="admin-table-wrap glass">
          <div className="admin-table-scroll">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>{t('admin.artists.colName')}</th>
                  <th className="num">{t('admin.artists.colSongs')}</th>
                  <th className="num">{t('admin.artists.colPlays')}</th>
                  <th>{t('admin.artists.colFeatured')}</th>
                  <th className="actions">{t('admin.common.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <div className="admin-cell-main">
                        <Avatar src={a.avatarUrl} name={a.name} size={40} />
                        <div className="grow"><div className="admin-cell-title truncate">{a.name}</div><div className="admin-cell-sub truncate">/{a.slug}</div></div>
                      </div>
                    </td>
                    <td className="num">{a.songCount ?? 0}</td>
                    <td className="num">{formatCompact(a.totalPlays || 0, locale)}</td>
                    <td>{a.isFeatured ? <span className="badge badge-pink">{t('common.featured')}</span> : <span className="muted">—</span>}</td>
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

      <ArtistFormModal open={formOpen} artist={editing} onClose={() => setFormOpen(false)} onSaved={list.reload} />
      <AdminDeleteDialog open={Boolean(deleting)} title={t('admin.artists.deleteConfirm')} description={t('admin.artists.deleteConfirmDesc', { name: deleting?.name || '' })} onCancel={() => setDeleting(null)} onConfirm={remove} />
    </div>
  );
}
