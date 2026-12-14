import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus, Pencil, Trash2, Music2, ExternalLink, FileText, Eye, EyeOff, Play,
} from 'lucide-react';
import { useI18n, localized } from '../../i18n/index.js';
import { api } from '../../lib/api.js';
import { formatTime, formatCompact } from '../../lib/format.js';
import { useToast } from '../../context/ToastContext.jsx';
import { Modal, Spinner, EmptyState, LoadingState, ErrorState } from '../../components/ui.jsx';
import {
  AdminPageHead, AdminToolbar, AdminPager, AdminDeleteDialog, UploadField, FieldSelect, CheckField, useAdminList, useDebounced,
} from '../../components/admin/AdminShared.jsx';

const EMPTY_FORM = {
  title: '', slug: '', artistId: '', albumId: '', genreId: '', audioUrl: '', coverUrl: '',
  durationSec: '', bpm: '', musicalKey: '', language: 'instrumental', releaseDate: '',
  isFeatured: false, isPublished: true, licenseType: 'original', licenseNote: '',
};

function SongFormModal({ open, song, artists, albums, genres, onClose, onSaved }) {
  const { t } = useI18n();
  const toast = useToast();
  const [form, setForm] = useState(EMPTY_FORM);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const isEdit = Boolean(song?.id);

  useEffect(() => {
    if (!open) return;
    setError('');
    setBusy(false);
    if (song?.id) {
      setForm({
        title: song.title || '', slug: song.slug || '',
        artistId: song.artist?.id ? String(song.artist.id) : '',
        albumId: song.album?.id ? String(song.album.id) : '',
        genreId: song.genre?.id ? String(song.genre.id) : '',
        audioUrl: song.audioUrl || '', coverUrl: song.coverUrl || '',
        durationSec: song.durationSec ?? '', bpm: song.bpm ?? '', musicalKey: song.musicalKey || '',
        language: song.language || 'instrumental', releaseDate: song.releaseDate ? String(song.releaseDate).slice(0, 10) : '',
        isFeatured: Boolean(song.isFeatured), isPublished: song.isPublished !== false,
        licenseType: song.licenseType || 'original', licenseNote: song.licenseNote || '',
      });
    } else {
      setForm(EMPTY_FORM);
    }
  }, [open, song]);

  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) { setError(t('admin.songs.formTitle')); return; }
    if (!form.artistId) { setError(t('admin.songs.artistRequired')); return; }
    if (!form.audioUrl.trim()) { setError(t('admin.songs.audioRequired')); return; }
    setBusy(true); setError('');
    const payload = {
      title: form.title.trim(),
      slug: form.slug.trim() || undefined,
      artistId: Number(form.artistId),
      albumId: form.albumId ? Number(form.albumId) : null,
      genreId: form.genreId ? Number(form.genreId) : null,
      audioUrl: form.audioUrl.trim(),
      coverUrl: form.coverUrl.trim() || null,
      durationSec: form.durationSec === '' ? 0 : Number(form.durationSec),
      bpm: form.bpm === '' ? null : Number(form.bpm),
      musicalKey: form.musicalKey.trim() || null,
      language: form.language,
      releaseDate: form.releaseDate || null,
      isFeatured: form.isFeatured,
      isPublished: form.isPublished,
      licenseType: form.licenseType.trim() || 'original',
      licenseNote: form.licenseNote.trim() || null,
    };
    try {
      const res = isEdit ? await api.adminUpdateSong(song.id, payload) : await api.adminCreateSong(payload);
      toast.success(isEdit ? t('admin.songs.updated') : t('admin.songs.created'));
      onSaved(res.song, isEdit);
      onClose();
    } catch (err) {
      const msg = t(`errors.${err?.code || 'generic'}`, { fallback: t('errors.generic') });
      setError(msg);
    } finally {
      setBusy(false);
    }
  };

  const filteredAlbums = form.artistId ? albums.filter((a) => a.artist?.id === Number(form.artistId)) : albums;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? t('admin.songs.edit') : t('admin.songs.add')}
      size="modal-lg"
      footer={(
        <>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} disabled={busy}>{t('admin.common.cancel')}</button>
          <button type="submit" form="song-form" className="btn btn-primary btn-sm" disabled={busy}>
            {busy ? <Spinner size={15} /> : null} {isEdit ? t('admin.common.update') : t('admin.common.create')}
          </button>
        </>
      )}
    >
      <form id="song-form" className="form-stack" onSubmit={submit}>
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <div className="form-row-2">
          <label className="field">
            <span className="field-label">{t('admin.songs.formTitle')} <span className="req">*</span></span>
            <input className="input" value={form.title} onChange={(e) => set('title')(e.target.value)} maxLength={160} required />
          </label>
          <label className="field">
            <span className="field-label">{t('admin.songs.formSlug')}</span>
            <input className="input" value={form.slug} onChange={(e) => set('slug')(e.target.value)} maxLength={140} placeholder="auto" />
            <span className="field-hint">{t('admin.songs.formSlugHint')}</span>
          </label>
        </div>

        <div className="form-row-3">
          <FieldSelect label={<>{t('admin.songs.formArtist')} <span className="req">*</span></>} value={form.artistId} onChange={(v) => setForm((f) => ({ ...f, artistId: v, albumId: '' }))} required>
            <option value="">—</option>
            {artists.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </FieldSelect>
          <FieldSelect label={t('admin.songs.formAlbum')} value={form.albumId} onChange={set('albumId')}>
            <option value="">{t('admin.songs.formNoAlbum')}</option>
            {filteredAlbums.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}
          </FieldSelect>
          <FieldSelect label={t('admin.songs.formGenre')} value={form.genreId} onChange={set('genreId')}>
            <option value="">{t('admin.songs.formNoGenre')}</option>
            {genres.map((g) => <option key={g.id} value={g.id}>{g.nameVi === g.nameEn ? g.nameEn : `${g.nameVi} / ${g.nameEn}`}</option>)}
          </FieldSelect>
        </div>

        <UploadField kind="audio" value={form.audioUrl} onChange={set('audioUrl')} label={<>{t('admin.songs.formAudio')} <span className="req">*</span></>} hint={t('admin.songs.formAudioHint')} accept="audio/mpeg,audio/wav,audio/ogg,audio/mp4,audio/aac,audio/flac,audio/webm,.mp3,.wav,.ogg,.m4a,.aac,.flac,.opus" />
        <label className="field">
          <span className="field-label">{t('admin.songs.formAudioUrl')}</span>
          <input className="input" value={form.audioUrl} onChange={(e) => set('audioUrl')(e.target.value)} maxLength={500} placeholder="/uploads/audio/... or /audio/..." />
        </label>

        <UploadField kind="image" value={form.coverUrl} onChange={set('coverUrl')} label={t('admin.songs.formCover')} hint={t('admin.songs.formCoverHint')} />

        <div className="form-row-3">
          <label className="field">
            <span className="field-label">{t('admin.songs.formDuration')}</span>
            <input type="number" min="0" className="input" value={form.durationSec} onChange={(e) => set('durationSec')(e.target.value)} placeholder="180" />
          </label>
          <label className="field">
            <span className="field-label">{t('admin.songs.formBpm')}</span>
            <input type="number" min="0" className="input" value={form.bpm} onChange={(e) => set('bpm')(e.target.value)} placeholder="120" />
          </label>
          <label className="field">
            <span className="field-label">{t('admin.songs.formKey')}</span>
            <input className="input" value={form.musicalKey} onChange={(e) => set('musicalKey')(e.target.value)} maxLength={16} placeholder="A minor" />
          </label>
        </div>

        <div className="form-row-3">
          <FieldSelect label={t('admin.songs.formLanguage')} value={form.language} onChange={set('language')}>
            <option value="instrumental">{t('admin.songs.langInstrumental')}</option>
            <option value="vi">{t('admin.songs.langVi')}</option>
            <option value="en">{t('admin.songs.langEn')}</option>
          </FieldSelect>
          <label className="field">
            <span className="field-label">{t('admin.songs.formReleaseDate')}</span>
            <input type="date" className="input" value={form.releaseDate} onChange={(e) => set('releaseDate')(e.target.value)} />
          </label>
          <label className="field">
            <span className="field-label">{t('admin.songs.formLicense')}</span>
            <input className="input" value={form.licenseType} onChange={(e) => set('licenseType')(e.target.value)} maxLength={60} />
          </label>
        </div>
        <label className="field">
          <span className="field-label">{t('admin.songs.formLicenseNote')}</span>
          <input className="input" value={form.licenseNote} onChange={(e) => set('licenseNote')(e.target.value)} maxLength={255} placeholder={t('admin.songs.formLicenseNotePlaceholder')} />
        </label>

        <div className="form-row-2">
          <CheckField id="song-featured" label={t('admin.songs.featured')} checked={form.isFeatured} onChange={set('isFeatured')} />
          <CheckField id="song-published" label={t('admin.songs.published')} checked={form.isPublished} onChange={set('isPublished')} />
        </div>
      </form>
    </Modal>
  );
}

function LyricsModal({ song, onClose, onSaved }) {
  const { t } = useI18n();
  const toast = useToast();
  const [vi, setVi] = useState('');
  const [en, setEn] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    setLoading(true); setError('');
    api.adminSong(song.id).then((res) => {
      if (!alive) return;
      setVi(res.song?.lyrics?.vi || '');
      setEn(res.song?.lyrics?.en || '');
    }).catch((err) => { if (alive) setError(t(`errors.${err?.code || 'generic'}`, { fallback: t('errors.generic') })); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [song.id, t]);

  const save = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      await api.adminSetLyrics(song.id, { vi: vi.trim(), en: en.trim() });
      toast.success(t('admin.songs.lyricsSaved'));
      onSaved?.();
      onClose();
    } catch (err) {
      setError(t(`errors.${err?.code || 'generic'}`, { fallback: t('errors.generic') }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={`${t('admin.songs.lyricsTitle')} — ${song.title}`}
      size="modal-lg"
      footer={(
        <>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} disabled={busy}>{t('admin.common.cancel')}</button>
          <button type="submit" form="lyrics-form" className="btn btn-primary btn-sm" disabled={busy || loading}>
            {busy ? <Spinner size={15} /> : null} {t('admin.common.save')}
          </button>
        </>
      )}
    >
      {loading ? <LoadingState compact /> : (
        <form id="lyrics-form" className="form-stack" onSubmit={save}>
          {error ? <p className="form-error" role="alert">{error}</p> : null}
          <p className="field-hint">{t('admin.songs.lyricsHint')}</p>
          <div className="form-row-2 lyrics-cols">
            <label className="field">
              <span className="field-label">{t('admin.songs.lyricsVi')}</span>
              <textarea className="textarea lyrics-input" rows={12} value={vi} onChange={(e) => setVi(e.target.value)} placeholder={'[00:06.00] Giữa tầng không gian lặng yên\n[00:12.50] ...'} />
            </label>
            <label className="field">
              <span className="field-label">{t('admin.songs.lyricsEn')}</span>
              <textarea className="textarea lyrics-input" rows={12} value={en} onChange={(e) => setEn(e.target.value)} placeholder={'[00:06.00] In the quiet of the night\n[00:12.50] ...'} />
            </label>
          </div>
        </form>
      )}
    </Modal>
  );
}

export default function AdminSongs() {
  const { t, lang } = useI18n();
  const locale = lang === 'vi' ? 'vi-VN' : 'en-US';
  const toast = useToast();
  const [q, setQ] = useState('');
  const dq = useDebounced(q, 300);
  const [published, setPublished] = useState('');
  const [genreId, setGenreId] = useState('');
  const [artistId, setArtistId] = useState('');

  const [artists, setArtists] = useState([]);
  const [albums, setAlbums] = useState([]);
  const [genres, setGenres] = useState([]);

  useEffect(() => {
    Promise.all([
      api.adminArtists().then((r) => r.items || []).catch(() => []),
      api.adminAlbums().then((r) => r.items || []).catch(() => []),
      api.adminGenres().then((r) => r.items || []).catch(() => []),
    ]).then(([ar, al, ge]) => { setArtists(ar); setAlbums(al); setGenres(ge); });
  }, []);

  const fetcher = useCallback((p) => api.adminSongs({ q: dq, published, genreId, artistId, page: p, limit: 20 }), [dq, published, genreId, artistId]);
  const list = useAdminList(fetcher, [dq, published, genreId, artistId]);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [lyricsSong, setLyricsSong] = useState(null);
  const [deleting, setDeleting] = useState(null);

  const pages = Math.max(1, Math.ceil((list.total || 0) / (list.limit || 20)));

  const openCreate = () => { setEditing(null); setFormOpen(true); };
  const openEdit = (song) => { setEditing(song); setFormOpen(true); };

  const remove = async () => {
    if (!deleting) return;
    try {
      await api.adminDeleteSong(deleting.id);
      toast.success(t('admin.songs.deleted'));
      setDeleting(null);
      list.reload();
    } catch (err) { toast.apiError(err); }
  };

  const togglePublished = async (song) => {
    try {
      await api.adminUpdateSong(song.id, { isPublished: !song.isPublished });
      list.reload();
    } catch (err) { toast.apiError(err); }
  };

  const rows = list.items;

  return (
    <div className="admin-page">
      <AdminPageHead title={t('admin.songs.title')}>
        <button type="button" className="btn btn-primary btn-sm" onClick={openCreate}><Plus size={15} aria-hidden="true" /> {t('admin.songs.add')}</button>
      </AdminPageHead>

      <AdminToolbar q={q} onQ={setQ} placeholder={t('admin.songs.searchPlaceholder')} count={list.total}>
        <select className="select select-sm" value={published} onChange={(e) => setPublished(e.target.value)} aria-label={t('admin.songs.colStatus')}>
          <option value="">{t('admin.songs.filterAll')}</option>
          <option value="1">{t('admin.songs.filterPublished')}</option>
          <option value="0">{t('admin.songs.filterDraft')}</option>
        </select>
        <select className="select select-sm" value={genreId} onChange={(e) => setGenreId(e.target.value)} aria-label={t('discover.genreFilter')}>
          <option value="">{t('discover.allGenres')}</option>
          {genres.map((g) => <option key={g.id} value={g.id}>{g.nameVi === g.nameEn ? g.nameEn : `${g.nameVi} / ${g.nameEn}`}</option>)}
        </select>
        <select className="select select-sm" value={artistId} onChange={(e) => setArtistId(e.target.value)} aria-label={t('discover.artistFilter')}>
          <option value="">{t('discover.allArtists')}</option>
          {artists.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
      </AdminToolbar>

      {list.loading && !rows.length ? <LoadingState /> : list.error ? <ErrorState description={t(`errors.${list.error}`, { fallback: t('errors.generic') })} onRetry={list.reload} /> : !rows.length ? <EmptyState icon={Music2} title={t('admin.common.noItems')} /> : (
        <div className="admin-table-wrap glass">
          <div className="admin-table-scroll">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>{t('admin.songs.colTitle')}</th>
                  <th>{t('admin.songs.colArtist')}</th>
                  <th>{t('admin.songs.colAlbum')}</th>
                  <th>{t('admin.songs.colGenre')}</th>
                  <th className="num">{t('admin.songs.colDuration')}</th>
                  <th className="num">{t('admin.songs.colPlays')}</th>
                  <th>{t('admin.songs.colStatus')}</th>
                  <th className="actions">{t('admin.songs.colActions')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <div className="admin-cell-main">
                        <img src={s.coverUrl} alt="" className="admin-cell-cover" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />
                        <div className="grow">
                          <div className="admin-cell-title truncate">{s.title}</div>
                          <div className="admin-cell-sub truncate">/{s.slug}</div>
                        </div>
                      </div>
                    </td>
                    <td>{s.artist?.name || '—'}</td>
                    <td>{s.album?.title || '—'}</td>
                    <td>{s.genre ? localized(s.genre, 'name', lang) : '—'}</td>
                    <td className="num">{formatTime(s.durationSec)}</td>
                    <td className="num">{formatCompact(s.plays, locale)}</td>
                    <td>
                      <div className="row wrap">
                        <button type="button" className={`badge admin-toggle-badge ${s.isPublished ? 'badge-green' : 'badge-muted'}`} onClick={() => togglePublished(s)} title={s.isPublished ? t('admin.songs.published') : t('admin.songs.draft')}>
                          {s.isPublished ? <Eye size={12} aria-hidden="true" /> : <EyeOff size={12} aria-hidden="true" />} {s.isPublished ? t('admin.songs.published') : t('admin.songs.draft')}
                        </button>
                        {s.isFeatured ? <span className="badge badge-pink">{t('admin.songs.featured')}</span> : null}
                      </div>
                    </td>
                    <td className="actions">
                      <div className="admin-row-actions">
                        {s.isPublished ? <Link to={`/songs/${s.slug}`} className="icon-btn sm" title={t('common.viewDetails')} aria-label={t('common.viewDetails')}><ExternalLink size={15} /></Link> : null}
                        <button type="button" className="icon-btn sm" onClick={() => setLyricsSong(s)} title={t('admin.songs.openLyrics')} aria-label={t('admin.songs.openLyrics')}><FileText size={15} /></button>
                        <button type="button" className="icon-btn sm" onClick={() => openEdit(s)} title={t('common.edit')} aria-label={t('common.edit')}><Pencil size={15} /></button>
                        <button type="button" className="icon-btn sm danger-ghost" onClick={() => setDeleting(s)} title={t('common.delete')} aria-label={t('common.delete')}><Trash2 size={15} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <AdminPager page={list.page} pages={pages} onPage={list.setPage} total={list.total} limit={list.limit} />

      <SongFormModal open={formOpen} song={editing} artists={artists} albums={albums} genres={genres} onClose={() => setFormOpen(false)} onSaved={() => list.reload()} />
      {lyricsSong ? <LyricsModal song={lyricsSong} onClose={() => setLyricsSong(null)} onSaved={() => list.reload()} /> : null}
      <AdminDeleteDialog
        open={Boolean(deleting)}
        title={t('admin.songs.deleteConfirm')}
        description={t('admin.songs.deleteConfirmDesc', { title: deleting?.title || '' })}
        onCancel={() => setDeleting(null)}
        onConfirm={remove}
      />
    </div>
  );
}
