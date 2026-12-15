import { useCallback, useState } from 'react';
import { Plus, Pencil, Trash2, LayoutGrid } from 'lucide-react';
import { useI18n } from '../../i18n/index.js';
import { api } from '../../lib/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import { Modal, Spinner, EmptyState, LoadingState, ErrorState } from '../../components/ui.jsx';
import { AdminPageHead, AdminToolbar, AdminDeleteDialog, useAdminList, useDebounced } from '../../components/admin/AdminShared.jsx';

const EMPTY = {
  nameVi: '', nameEn: '', slug: '', descriptionVi: '', descriptionEn: '', colorFrom: '#8B5CF6', colorTo: '#38BDF8', icon: 'Music', sortOrder: 0,
};

function GenreFormModal({ open, genre, onClose, onSaved }) {
  const { t } = useI18n();
  const toast = useToast();
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const isEdit = Boolean(genre?.id);

  // reset form whenever the modal opens with a new target
  const [lastOpenKey, setLastOpenKey] = useState(null);
  const openKey = open ? (genre?.id || 'new') : null;
  if (openKey !== lastOpenKey) {
    setLastOpenKey(openKey);
    if (open) {
      setError(''); setBusy(false);
      setForm(genre?.id ? {
        nameVi: genre.nameVi || '', nameEn: genre.nameEn || '', slug: genre.slug || '',
        descriptionVi: genre.descriptionVi || '', descriptionEn: genre.descriptionEn || '',
        colorFrom: genre.colorFrom || '#8B5CF6', colorTo: genre.colorTo || '#38BDF8',
        icon: genre.icon || 'Music', sortOrder: genre.sortOrder ?? 0,
      } : EMPTY);
    }
  }

  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    if (!form.nameVi.trim() && !form.nameEn.trim()) { setError(t('errors.GENRE_NAME_REQUIRED')); return; }
    if (!/^#[0-9a-fA-F]{6}$/.test(form.colorFrom) || !/^#[0-9a-fA-F]{6}$/.test(form.colorTo)) { setError(t('errors.INVALID_COLOR')); return; }
    setBusy(true); setError('');
    const payload = {
      nameVi: form.nameVi.trim() || form.nameEn.trim(), nameEn: form.nameEn.trim() || form.nameVi.trim(),
      slug: form.slug.trim() || undefined,
      descriptionVi: form.descriptionVi.trim() || null, descriptionEn: form.descriptionEn.trim() || null,
      colorFrom: form.colorFrom, colorTo: form.colorTo, icon: form.icon.trim() || 'Music', sortOrder: Number(form.sortOrder) || 0,
    };
    try {
      if (isEdit) await api.adminUpdateGenre(genre.id, payload); else await api.adminCreateGenre(payload);
      toast.success(isEdit ? t('admin.genres.updated') : t('admin.genres.created'));
      onSaved(); onClose();
    } catch (err) {
      setError(t(`errors.${err?.code || 'generic'}`, { fallback: t('errors.generic') }));
    } finally { setBusy(false); }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? t('admin.genres.edit') : t('admin.genres.add')}
      footer={(
        <>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} disabled={busy}>{t('admin.common.cancel')}</button>
          <button type="submit" form="genre-form" className="btn btn-primary btn-sm" disabled={busy}>{busy ? <Spinner size={15} /> : null} {isEdit ? t('admin.common.update') : t('admin.common.create')}</button>
        </>
      )}
    >
      <form id="genre-form" className="form-stack" onSubmit={submit}>
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <div className="form-row-2">
          <label className="field">
            <span className="field-label">{t('admin.genres.formNameVi')} <span className="req">*</span></span>
            <input className="input" value={form.nameVi} onChange={(e) => set('nameVi')(e.target.value)} maxLength={100} required />
          </label>
          <label className="field">
            <span className="field-label">{t('admin.genres.formNameEn')}</span>
            <input className="input" value={form.nameEn} onChange={(e) => set('nameEn')(e.target.value)} maxLength={100} />
          </label>
        </div>
        <div className="form-row-2">
          <label className="field">
            <span className="field-label">{t('admin.genres.formDescVi')}</span>
            <input className="input" value={form.descriptionVi} onChange={(e) => set('descriptionVi')(e.target.value)} maxLength={255} />
          </label>
          <label className="field">
            <span className="field-label">{t('admin.genres.formDescEn')}</span>
            <input className="input" value={form.descriptionEn} onChange={(e) => set('descriptionEn')(e.target.value)} maxLength={255} />
          </label>
        </div>
        <div className="form-row-3">
          <label className="field">
            <span className="field-label">{t('admin.genres.formColorFrom')}</span>
            <span className="color-field">
              <input type="color" className="color-input" value={/^#[0-9a-fA-F]{6}$/.test(form.colorFrom) ? form.colorFrom : '#8B5CF6'} onChange={(e) => set('colorFrom')(e.target.value.toUpperCase())} aria-label={t('admin.genres.formColorFrom')} />
              <input className="input" value={form.colorFrom} onChange={(e) => set('colorFrom')(e.target.value)} maxLength={7} />
            </span>
          </label>
          <label className="field">
            <span className="field-label">{t('admin.genres.formColorTo')}</span>
            <span className="color-field">
              <input type="color" className="color-input" value={/^#[0-9a-fA-F]{6}$/.test(form.colorTo) ? form.colorTo : '#38BDF8'} onChange={(e) => set('colorTo')(e.target.value.toUpperCase())} aria-label={t('admin.genres.formColorTo')} />
              <input className="input" value={form.colorTo} onChange={(e) => set('colorTo')(e.target.value)} maxLength={7} />
            </span>
          </label>
          <label className="field">
            <span className="field-label">{t('admin.genres.formOrder')}</span>
            <input type="number" className="input" value={form.sortOrder} onChange={(e) => set('sortOrder')(e.target.value)} />
          </label>
        </div>
        <label className="field">
          <span className="field-label">{t('admin.genres.formIcon')}</span>
          <input className="input" value={form.icon} onChange={(e) => set('icon')(e.target.value)} maxLength={40} placeholder="Music" />
        </label>
        <div className="genre-preview" style={{ '--g-from': form.colorFrom, '--g-to': form.colorTo }}>
          <span>{form.nameVi || form.nameEn || t('admin.genres.title')}</span>
        </div>
      </form>
    </Modal>
  );
}

export default function AdminGenres() {
  const { t } = useI18n();
  const toast = useToast();
  const [q, setQ] = useState('');
  const dq = useDebounced(q, 250);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);

  const fetcher = useCallback(() => api.adminGenres(), []);
  const list = useAdminList(fetcher, []);
  const filtered = (list.items || []).filter((g) => !dq.trim() || `${g.nameVi} ${g.nameEn}`.toLowerCase().includes(dq.trim().toLowerCase()));

  const remove = async () => {
    if (!deleting) return;
    try { await api.adminDeleteGenre(deleting.id); toast.success(t('admin.genres.deleted')); setDeleting(null); list.reload(); }
    catch (err) { toast.apiError(err); }
  };

  return (
    <div className="admin-page">
      <AdminPageHead title={t('admin.genres.title')}>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => { setEditing(null); setFormOpen(true); }}><Plus size={15} aria-hidden="true" /> {t('admin.genres.add')}</button>
      </AdminPageHead>

      <AdminToolbar q={q} onQ={setQ} count={filtered.length} />

      {list.loading && !filtered.length ? <LoadingState /> : list.error ? <ErrorState description={t(`errors.${list.error}`, { fallback: t('errors.generic') })} onRetry={list.reload} /> : !filtered.length ? <EmptyState icon={LayoutGrid} title={t('admin.common.noItems')} /> : (
        <div className="admin-table-wrap glass">
          <div className="admin-table-scroll">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>{t('admin.genres.colName')}</th>
                  <th>{t('admin.genres.colColor')}</th>
                  <th className="num">{t('admin.genres.colSongs')}</th>
                  <th className="num">{t('admin.genres.colOrder')}</th>
                  <th className="actions">{t('admin.common.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((g) => (
                  <tr key={g.id}>
                    <td>
                      <div className="admin-cell-main">
                        <span className="admin-color-dot" style={{ background: `linear-gradient(135deg, ${g.colorFrom}, ${g.colorTo})` }} />
                        <div className="grow">
                          <div className="admin-cell-title truncate">{g.nameVi}</div>
                          <div className="admin-cell-sub truncate">{g.nameEn}{g.nameVi === g.nameEn ? '' : ` · /${g.slug}`}</div>
                        </div>
                      </div>
                    </td>
                    <td><span className="admin-color-hex"><span style={{ background: g.colorFrom }} />{g.colorFrom} <span style={{ background: g.colorTo }} />{g.colorTo}</span></td>
                    <td className="num">{g.songCount ?? 0}</td>
                    <td className="num">{g.sortOrder ?? 0}</td>
                    <td className="actions">
                      <div className="admin-row-actions">
                        <button type="button" className="icon-btn sm" onClick={() => { setEditing(g); setFormOpen(true); }} title={t('common.edit')} aria-label={t('common.edit')}><Pencil size={15} /></button>
                        <button type="button" className="icon-btn sm danger-ghost" onClick={() => setDeleting(g)} title={t('common.delete')} aria-label={t('common.delete')}><Trash2 size={15} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <GenreFormModal open={formOpen} genre={editing} onClose={() => setFormOpen(false)} onSaved={list.reload} />
      <AdminDeleteDialog open={Boolean(deleting)} title={t('admin.genres.deleteConfirm')} description={t('admin.genres.deleteConfirmDesc', { name: deleting?.nameVi || '' })} onCancel={() => setDeleting(null)} onConfirm={remove} />
    </div>
  );
}
