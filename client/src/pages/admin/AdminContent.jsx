import { useCallback, useEffect, useState } from 'react';
import { Save, Sparkles, Image as ImageIcon } from 'lucide-react';
import { useI18n } from '../../i18n/index.js';
import { api } from '../../lib/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import { Spinner, ErrorState, LoadingState } from '../../components/ui.jsx';
import { AdminPageHead } from '../../components/admin/AdminShared.jsx';

const FIELDS = [
  { key: 'banner_eyebrow_vi', label: 'admin.content.eyebrowVi', max: 120 },
  { key: 'banner_eyebrow_en', label: 'admin.content.eyebrowEn', max: 120 },
  { key: 'banner_title_vi', label: 'admin.content.titleVi', max: 200, big: true },
  { key: 'banner_title_en', label: 'admin.content.titleEn', max: 200, big: true },
  { key: 'banner_subtitle_vi', label: 'admin.content.subtitleVi', max: 300, area: true },
  { key: 'banner_subtitle_en', label: 'admin.content.subtitleEn', max: 300, area: true },
];

export default function AdminContent() {
  const { t } = useI18n();
  const toast = useToast();
  const [content, setContent] = useState(null);
  const [songs, setSongs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const [c, s] = await Promise.all([api.adminContent(), api.adminSongs({ limit: 100, published: '1' })]);
      setContent(c.content || {});
      setSongs(s.items || []);
      setDirty(false);
    } catch (err) {
      setError(err?.code || 'generic');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const setField = (key, value) => { setContent((c) => ({ ...c, [key]: value })); setDirty(true); };

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api.adminUpdateContent(content);
      setContent(res.content || content);
      setDirty(false);
      toast.success(t('admin.content.saved'));
    } catch (err) {
      toast.apiError(err);
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <LoadingState />;
  if (error && !content) return <ErrorState description={t(`errors.${error}`, { fallback: t('errors.generic') })} onRetry={load} />;
  if (!content) return null;

  const currentSong = songs.find((s) => s.slug === content.banner_song_slug);

  return (
    <div className="admin-page">
      <AdminPageHead title={t('admin.content.title')} subtitle={t('admin.content.subtitle')} />

      <form className="admin-content-grid" onSubmit={save}>
        <section className="panel glass">
          <h2 className="panel-title"><Sparkles size={18} aria-hidden="true" /> {t('home.title')}</h2>
          <div className="form-stack">
            <div className="form-row-2">
              {FIELDS.slice(0, 2).map((f) => (
                <label key={f.key} className="field">
                  <span className="field-label">{t(f.label)}</span>
                  <input className="input" value={content[f.key] || ''} onChange={(e) => setField(f.key, e.target.value)} maxLength={f.max} />
                </label>
              ))}
            </div>
            {FIELDS.slice(2, 4).map((f) => (
              <label key={f.key} className="field">
                <span className="field-label">{t(f.label)}</span>
                <input className="input input-lg-text" value={content[f.key] || ''} onChange={(e) => setField(f.key, e.target.value)} maxLength={f.max} />
              </label>
            ))}
            <div className="form-row-2">
              {FIELDS.slice(4).map((f) => (
                <label key={f.key} className="field">
                  <span className="field-label">{t(f.label)}</span>
                  <textarea className="textarea" rows={3} value={content[f.key] || ''} onChange={(e) => setField(f.key, e.target.value)} maxLength={f.max} />
                </label>
              ))}
            </div>
            <label className="field">
              <span className="field-label">{t('admin.content.featuredSong')}</span>
              <select className="select" value={content.banner_song_slug || ''} onChange={(e) => setField('banner_song_slug', e.target.value)}>
                <option value="">{t('admin.content.featuredSongNone')}</option>
                {songs.map((s) => <option key={s.id} value={s.slug}>{s.title} — {s.artist?.name}</option>)}
              </select>
            </label>
            <div className="row">
              <button type="submit" className="btn btn-primary" disabled={busy || !dirty}>
                {busy ? <Spinner size={16} /> : <Save size={16} aria-hidden="true" />} {t('admin.common.save')}
              </button>
              {dirty ? <span className="small muted">●</span> : null}
            </div>
          </div>
        </section>

        <aside className="panel glass admin-content-preview">
          <h2 className="panel-title"><ImageIcon size={18} aria-hidden="true" /> {t('home.title')}</h2>
          <div className="content-preview-card">
            <div className="content-preview-bg" style={currentSong?.coverUrl ? { backgroundImage: `url(${currentSong.coverUrl})` } : undefined} />
            <div className="content-preview-body">
              <span className="hero-eyebrow">{content.banner_eyebrow_vi || t('common.slogan')}</span>
              <div className="content-preview-title">{content.banner_title_vi || '—'}</div>
              <div className="content-preview-title content-preview-en">{content.banner_title_en || '—'}</div>
              <div className="content-preview-sub">{content.banner_subtitle_vi || ''}</div>
              {currentSong ? (
                <div className="content-preview-song">
                  <img src={currentSong.coverUrl} alt="" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />
                  <span><strong>{currentSong.title}</strong><br /><span className="muted small">{currentSong.artist?.name}</span></span>
                </div>
              ) : null}
            </div>
          </div>
          <p className="field-hint">{t('admin.content.subtitle')}</p>
        </aside>
      </form>
    </div>
  );
}
