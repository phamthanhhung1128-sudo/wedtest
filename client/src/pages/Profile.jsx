import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  UserRound, Heart, ListMusic, History as HistoryIcon, Settings, ShieldCheck, LogOut, Camera, Save, KeyRound,
  Trash2, AlertTriangle, ImagePlus, Check,
} from 'lucide-react';
import { useI18n } from '../i18n/index.js';
import { api } from '../lib/api.js';
import { formatDate } from '../lib/format.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useLibrary } from '../context/LibraryContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Avatar, ConfirmDialog, LoadingState, Spinner, EmptyState } from '../components/ui.jsx';
import { PasswordField } from './Login.jsx';

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

export default function Profile() {
  const { t, lang } = useI18n();
  const locale = lang === 'vi' ? 'vi-VN' : 'en-US';
  const navigate = useNavigate();
  const { user, isAuthenticated, isAdmin, loading, stats, updateProfile, refreshMe, logout } = useAuth();
  const library = useLibrary();
  const toast = useToast();

  const [displayName, setDisplayName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState('');

  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [savingPw, setSavingPw] = useState(false);
  const [pwError, setPwError] = useState('');

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const fileRef = useRef(null);

  useEffect(() => {
    if (user) {
      setDisplayName(user.displayName || '');
      setAvatarUrl(user.avatarUrl || null);
    }
  }, [user]);

  const profileDirty = useMemo(() => {
    if (!user) return false;
    return (displayName.trim() !== (user.displayName || '')) || ((avatarUrl || null) !== (user.avatarUrl || null));
  }, [user, displayName, avatarUrl]);

  if (loading) return <div className="page"><LoadingState /></div>;
  if (!isAuthenticated || !user) {
    return (
      <div className="page">
        <EmptyState
          icon={UserRound}
          title={t('profile.guestTitle')}
          description={t('profile.guestDesc')}
          action={<Link to="/login" className="btn btn-primary btn-sm">{t('common.login')}</Link>}
        />
      </div>
    );
  }

  const onPickAvatar = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!AVATAR_TYPES.includes(file.type)) { toast.error(t('errors.INVALID_FILE_TYPE')); return; }
    if (file.size > MAX_AVATAR_BYTES) { toast.error(t('errors.FILE_TOO_LARGE')); return; }
    setUploading(true); setUploadProgress(0);
    try {
      const res = await api.uploadImage(file, setUploadProgress);
      setAvatarUrl(res.url);
      toast.success(t('profile.uploadSuccess'));
    } catch (err) {
      toast.apiError(err);
    } finally {
      setUploading(false);
    }
  };

  const saveProfile = async (e) => {
    e.preventDefault();
    const clean = displayName.trim();
    if (!clean) { setProfileError(t('errors.INVALID_DISPLAY_NAME')); return; }
    setSavingProfile(true); setProfileError('');
    try {
      await updateProfile({ displayName: clean, avatarUrl: avatarUrl || '' });
      toast.success(t('profile.saved'));
    } catch (err) {
      const msg = t(`errors.${err?.code || 'generic'}`, { fallback: t('errors.generic') });
      setProfileError(msg); toast.error(msg);
    } finally {
      setSavingProfile(false);
    }
  };

  const changePassword = async (e) => {
    e.preventDefault();
    if (!pw.current || !pw.next) { setPwError(t('errors.MISSING_CREDENTIALS')); return; }
    if (pw.next.length < 8 || !/[A-Za-z]/.test(pw.next) || !/\d/.test(pw.next)) { setPwError(t('errors.PASSWORD_TOO_WEAK')); return; }
    if (pw.next !== pw.confirm) { setPwError(t('profile.passwordMismatch')); return; }
    setSavingPw(true); setPwError('');
    try {
      await api.changePassword({ currentPassword: pw.current, newPassword: pw.next });
      toast.success(t('profile.passwordChanged'));
      setPw({ current: '', next: '', confirm: '' });
    } catch (err) {
      const msg = t(`errors.${err?.code || 'generic'}`, { fallback: t('errors.generic') });
      setPwError(msg);
    } finally {
      setSavingPw(false);
    }
  };

  const deleteData = async () => {
    setDeleting(true);
    try {
      await library.erasePersonalData();
      await refreshMe().catch(() => {});
      toast.success(t('profile.dataDeleted'));
      setDeleteOpen(false);
    } catch (err) {
      toast.apiError(err);
    } finally {
      setDeleting(false);
    }
  };

  const doLogout = async () => {
    await logout();
    navigate('/');
  };

  const statCards = [
    { label: t('profile.favoritesCount'), value: stats?.favorites ?? library.favIds?.size ?? 0, icon: Heart, to: '/favorites', tone: 'pink' },
    { label: t('profile.playlistsCount'), value: stats?.playlists ?? library.playlists?.length ?? 0, icon: ListMusic, to: '/playlists', tone: 'purple' },
    { label: t('profile.historyCount'), value: stats?.history ?? library.history?.length ?? 0, icon: HistoryIcon, to: '/history', tone: 'blue' },
  ];

  return (
    <div className="page profile-page">
      <header className="profile-hero glass">
        <div className="profile-hero-glow" aria-hidden="true" />
        <div className="profile-avatar-wrap">
          <Avatar src={avatarUrl} name={displayName || user.username} size={112} className="profile-avatar" />
          <button type="button" className="profile-avatar-btn" onClick={() => fileRef.current?.click()} disabled={uploading} aria-label={t('profile.uploadAvatar')} title={t('profile.uploadAvatar')}>
            {uploading ? <Spinner size={17} /> : <Camera size={17} />}
          </button>
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={onPickAvatar} tabIndex={-1} />
        </div>
        <div className="profile-hero-info">
          <span className="hero-eyebrow">{user.role === 'admin' ? <><ShieldCheck size={13} aria-hidden="true" /> {t('common.admin')}</> : <><UserRound size={13} aria-hidden="true" /> {t('profile.title')}</>}</span>
          <h1 className="page-title">{user.displayName || user.username}</h1>
          <div className="profile-meta">
            <span>@{user.username}</span>
            <span>{user.email}</span>
            {user.createdAt ? <span>{t('profile.memberSince', { date: formatDate(user.createdAt, locale) })}</span> : null}
          </div>
          <div className="profile-hero-actions">
            {isAdmin ? <Link to="/admin" className="btn btn-primary btn-sm"><ShieldCheck size={15} aria-hidden="true" /> {t('profile.linkAdmin')}</Link> : null}
            <Link to="/settings" className="btn btn-ghost btn-sm"><Settings size={15} aria-hidden="true" /> {t('nav.settings')}</Link>
            <button type="button" className="btn btn-outline btn-sm" onClick={doLogout}><LogOut size={15} aria-hidden="true" /> {t('common.logout')}</button>
          </div>
        </div>
      </header>

      {uploading ? (
        <div className="upload-progress glass">
          <span className="small">{t('profile.uploadAvatar')}… {uploadProgress}%</span>
          <span className="progress-bar"><span style={{ width: `${uploadProgress}%` }} /></span>
        </div>
      ) : null}

      <section className="section">
        <div className="profile-stats">
          {statCards.map(({ label, value, icon: Icon, to, tone }) => (
            <Link key={label} to={to} className={`stat-card glass stat-${tone}`}>
              <span className="stat-icon"><Icon size={20} aria-hidden="true" /></span>
              <span className="stat-value">{value}</span>
              <span className="stat-label">{label}</span>
            </Link>
          ))}
        </div>
      </section>

      <div className="profile-grid">
        <section className="panel glass">
          <h2 className="panel-title"><UserRound size={18} aria-hidden="true" /> {t('profile.editProfile')}</h2>
          <form className="form-stack" onSubmit={saveProfile}>
            <label className="field">
              <span className="field-label">{t('profile.displayName')}</span>
              <input className="input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={80} placeholder={t('auth.displayNamePlaceholder')} required />
            </label>
            <div className="field">
              <span className="field-label">{t('profile.avatar')}</span>
              <div className="avatar-actions">
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => fileRef.current?.click()} disabled={uploading}>
                  {uploading ? <Spinner size={15} /> : <ImagePlus size={15} aria-hidden="true" />} {t('profile.uploadAvatar')}
                </button>
                {avatarUrl ? <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAvatarUrl(null)}><Trash2 size={14} aria-hidden="true" /> {t('common.delete')}</button> : null}
              </div>
              <span className="field-hint">{t('profile.avatarHint')}</span>
            </div>
            {profileError ? <p className="field-error" role="alert">{profileError}</p> : null}
            <div className="row">
              <button type="submit" className="btn btn-primary" disabled={savingProfile || uploading || !profileDirty}>
                {savingProfile ? <Spinner size={16} /> : <Save size={16} aria-hidden="true" />} {t('profile.save')}
              </button>
              {profileDirty ? <button type="button" className="btn btn-ghost" onClick={() => { setDisplayName(user.displayName || ''); setAvatarUrl(user.avatarUrl || null); setProfileError(''); }}>{t('common.cancel')}</button> : <span className="saved-flag muted small"><Check size={13} aria-hidden="true" /> {t('common.saved')}</span>}
            </div>
          </form>
        </section>

        <section className="panel glass">
          <h2 className="panel-title"><KeyRound size={18} aria-hidden="true" /> {t('profile.security')}</h2>
          <form className="form-stack" onSubmit={changePassword}>
            <PasswordField id="pw-current" value={pw.current} onChange={(v) => setPw((p) => ({ ...p, current: v }))} label={t('profile.currentPassword')} placeholder={t('profile.currentPassword')} autoComplete="current-password" />
            <PasswordField id="pw-new" value={pw.next} onChange={(v) => setPw((p) => ({ ...p, next: v }))} label={t('profile.newPassword')} placeholder={t('auth.passwordPlaceholder')} autoComplete="new-password" />
            <PasswordField id="pw-confirm" value={pw.confirm} onChange={(v) => setPw((p) => ({ ...p, confirm: v }))} label={t('profile.confirmNewPassword')} placeholder={t('profile.confirmNewPassword')} autoComplete="new-password" invalid={Boolean(pw.confirm) && pw.next !== pw.confirm} />
            {pwError ? <p className="field-error" role="alert">{pwError}</p> : null}
            <div className="row">
              <button type="submit" className="btn btn-primary" disabled={savingPw}>
                {savingPw ? <Spinner size={16} /> : <KeyRound size={15} aria-hidden="true" />} {t('profile.changePassword')}
              </button>
            </div>
          </form>
        </section>
      </div>

      <section className="panel glass panel-danger">
        <h2 className="panel-title danger-title"><AlertTriangle size={18} aria-hidden="true" /> {t('profile.dangerZone')}</h2>
        <div className="row-between wrap">
          <div className="grow">
            <div className="feature-title">{t('profile.deletePersonalData')}</div>
            <div className="field-hint">{t('profile.deletePersonalDataDesc')}</div>
          </div>
          <button type="button" className="btn btn-danger btn-sm" onClick={() => setDeleteOpen(true)}><Trash2 size={15} aria-hidden="true" /> {t('profile.deletePersonalData')}</button>
        </div>
      </section>

      <ConfirmDialog
        open={deleteOpen}
        title={t('profile.deletePersonalDataConfirm')}
        description={t('profile.deletePersonalDataConfirmDesc')}
        confirmLabel={t('profile.deletePersonalData')}
        cancelLabel={t('common.cancel')}
        danger
        loading={deleting}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={deleteData}
      />
    </div>
  );
}
