import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Search, Upload, LoaderCircle, X, Image as ImageIcon } from 'lucide-react';
import { useI18n } from '../../i18n/index.js';
import { api } from '../../lib/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import { Modal, ConfirmDialog, EmptyState, ErrorState, LoadingState, Switch } from '../ui.jsx';

/** Debounce a rapidly-changing value. */
export function useDebounced(value, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const tm = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(tm);
  }, [value, delay]);
  return debounced;
}

/** Paged data loader: reloads when `deps` change; exposes page controls. */
export function useAdminList(fetcher, deps = []) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [page, setPage] = useState(1);
  const reqRef = useRef(0);

  const load = useCallback(async (p = page) => {
    const reqId = ++reqRef.current;
    setLoading(true); setError(null);
    try {
      const res = await fetcher(p);
      if (reqId !== reqRef.current) return;
      setData(res);
    } catch (err) {
      if (reqId !== reqRef.current) return;
      setError(err?.code || 'generic');
    } finally {
      if (reqId === reqRef.current) setLoading(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, ...deps]);

  useEffect(() => { load(page); }, [load, page]);
  useEffect(() => { setPage(1); }, deps);

  return {
    data,
    items: data?.items || [],
    total: data?.total ?? data?.items?.length ?? 0,
    page: data?.page ?? page,
    limit: data?.limit ?? 20,
    loading,
    error,
    setPage,
    reload: () => load(page),
  };
}

/** Admin page header with title, subtitle and primary action. */
export function AdminPageHead({ title, subtitle, children }) {
  return (
    <header className="admin-head">
      <div>
        <h1 className="admin-title">{title}</h1>
        {subtitle ? <p className="admin-subtitle">{subtitle}</p> : null}
      </div>
      <div className="admin-head-actions">{children}</div>
    </header>
  );
}

/** Search + filter toolbar. */
export function AdminToolbar({ q, onQ, placeholder, children, count, countLabel }) {
  const { t } = useI18n();
  return (
    <div className="admin-toolbar glass">
      <div className="admin-search">
        <Search size={16} aria-hidden="true" />
        <input className="input" value={q} onChange={(e) => onQ(e.target.value)} placeholder={placeholder || t('admin.common.search')} aria-label={t('admin.common.search')} maxLength={100} />
        {q ? <button type="button" className="icon-btn sm" onClick={() => onQ('')} aria-label={t('common.close')}><X size={14} /></button> : null}
      </div>
      <div className="admin-toolbar-filters">{children}</div>
      {count !== undefined ? <span className="admin-count muted small">{countLabel ?? t('admin.common.total', { count })}</span> : null}
    </div>
  );
}

/** Pagination footer. */
export function AdminPager({ page, pages, onPage, total, limit }) {
  const { t } = useI18n();
  if (!total || pages <= 1) return total ? <p className="admin-pager-info muted small">{t('admin.common.total', { count: total })}</p> : null;
  return (
    <div className="admin-pager">
      <span className="muted small">{t('admin.common.total', { count: total })}</span>
      <div className="row">
        <button type="button" className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>{t('admin.common.prevPage')}</button>
        <span className="admin-pager-page">{t('admin.common.page', { page, pages })}</span>
        <button type="button" className="btn btn-ghost btn-sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>{t('admin.common.nextPage')}</button>
      </div>
    </div>
  );
}

/** Delete confirmation wired to a promise-returning handler. */
export function AdminDeleteDialog({ open, title, description, onCancel, onConfirm }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try { await onConfirm(); } finally { setBusy(false); }
  };
  return (
    <ConfirmDialog
      open={open}
      title={title}
      description={description}
      confirmLabel={t('admin.common.confirmDelete')}
      cancelLabel={t('admin.common.cancel')}
      danger
      loading={busy}
      onCancel={onCancel}
      onConfirm={run}
    />
  );
}

/**
 * Image/audio upload field with progress. `kind` = 'image' | 'audio'.
 * Calls onChange(url) when the upload finishes.
 */
export function UploadField({ kind = 'image', value, onChange, label, hint, accept }) {
  const { t } = useI18n();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [localName, setLocalName] = useState('');
  const inputRef = useRef(null);

  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true); setProgress(0); setLocalName(file.name);
    try {
      const fn = kind === 'audio' ? api.uploadAudio : api.uploadImage;
      const res = await fn(file, setProgress);
      onChange(res.url);
      toast.success(t('admin.songs.uploaded'));
    } catch (err) {
      toast.apiError(err, 'admin.songs.uploadFailed');
    } finally {
      setBusy(false);
    }
  };

  const isAudio = kind === 'audio';
  return (
    <div className="field upload-field">
      {label ? <span className="field-label">{label}</span> : null}
      <div className={`upload-box ${isAudio ? 'upload-box-audio' : 'upload-box-image'}`}>
        {!isAudio ? (
          <div className="upload-preview">
            {value ? <img src={value} alt="" onError={(e) => { e.currentTarget.style.display = 'none'; }} /> : <ImageIcon size={26} aria-hidden="true" />}
          </div>
        ) : null}
        <div className="grow">
          <div className="upload-file truncate">{localName || (value ? value.split('/').pop() : t('admin.songs.noFileChosen'))}</div>
          <div className="field-hint">{hint}</div>
          {busy ? (
            <div className="upload-progress-inline">
              <span className="progress-bar"><span style={{ width: `${progress}%` }} /></span>
              <span className="small">{progress}%</span>
            </div>
          ) : null}
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => inputRef.current?.click()} disabled={busy}>
          {busy ? <LoaderCircle size={15} className="spin" /> : <Upload size={15} aria-hidden="true" />}
          {busy ? t('admin.songs.uploading') : isAudio ? t('admin.songs.uploadAudio') : t('admin.songs.uploadImage')}
        </button>
        <input ref={inputRef} type="file" accept={accept || (isAudio ? 'audio/*' : 'image/jpeg,image/png,image/webp')} className="sr-only" onChange={pick} tabIndex={-1} />
      </div>
    </div>
  );
}

/** Small select bound to a label. */
export function FieldSelect({ label, value, onChange, children, required, id }) {
  return (
    <label className="field" htmlFor={id}>
      <span className="field-label">{label}</span>
      <select id={id} className="select" value={value ?? ''} onChange={(e) => onChange(e.target.value)} required={required}>{children}</select>
    </label>
  );
}

/** Toggle row with label + description. */
export function CheckField({ label, description, checked, onChange, id }) {
  return (
    <label className="check-row" htmlFor={id}>
      <Switch id={id} checked={Boolean(checked)} onChange={(v) => onChange(v)} label={label} />
      <span className="grow">
        <span className="check-title">{label}</span>
        {description ? <span className="field-hint">{description}</span> : null}
      </span>
    </label>
  );
}

/** Data table shell with loading / error / empty states. */
export function AdminTable({ columns, rows, loading, error, onRetry, emptyTitle, rowKey = (r, i) => r.id ?? i, renderRow }) {
  const { t } = useI18n();
  if (loading) return <LoadingState />;
  if (error) return <ErrorState description={t(`errors.${error}`, { fallback: t('errors.generic') })} onRetry={onRetry} />;
  if (!rows.length) return <EmptyState icon={Search} title={emptyTitle || t('admin.common.noItems')} />;
  return (
    <div className="admin-table-wrap glass">
      <div className="admin-table-scroll">
        <table className="admin-table">
          <thead>
            <tr>{columns.map((c) => <th key={c.key} className={c.className || ''} style={c.width ? { width: c.width } : undefined}>{c.label}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={rowKey(row, i)}>{renderRow ? renderRow(row, i) : columns.map((c) => <td key={c.key} className={c.className || ''}>{c.render ? c.render(row) : row[c.key]}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export { Modal };
