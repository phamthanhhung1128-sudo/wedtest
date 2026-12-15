import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { UserPlus, AlertTriangle, Sparkles, Check } from 'lucide-react';
import { useI18n } from '../i18n/index.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Spinner } from '../components/ui.jsx';
import { AuthShell, PasswordField } from './Login.jsx';

export default function Register() {
  const { t } = useI18n();
  const { register, isAuthenticated } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({ username: '', email: '', displayName: '', password: '', confirm: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isAuthenticated) navigate('/', { replace: true });
  }, [isAuthenticated, navigate]);

  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));

  const pwValid = form.password.length >= 8 && /[A-Za-z]/.test(form.password) && /\d/.test(form.password);
  const match = form.password === form.confirm && form.confirm.length > 0;
  const usernameOk = /^[a-zA-Z0-9_.-]{3,30}$/.test(form.username.trim());
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim());

  const submit = async (e) => {
    e.preventDefault();
    if (!usernameOk) { setError(t('errors.INVALID_USERNAME')); return; }
    if (!emailOk) { setError(t('errors.INVALID_EMAIL')); return; }
    if (!pwValid) { setError(t('errors.PASSWORD_TOO_WEAK')); return; }
    if (!match) { setError(t('profile.passwordMismatch')); return; }
    setBusy(true); setError('');
    try {
      await register({ username: form.username.trim(), email: form.email.trim(), password: form.password, displayName: form.displayName.trim() || undefined });
      toast.success(t('auth.registerSuccess'));
      navigate('/', { replace: true });
    } catch (err) {
      setError(t(`errors.${err?.code || 'generic'}`, { fallback: t('errors.generic') }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title={t('auth.registerTitle')}
      subtitle={t('auth.registerSubtitle')}
      side={(
        <aside className="auth-side auth-side-register" aria-hidden="true">
          <div className="auth-side-glow" />
          <div className="auth-side-content">
            <Sparkles size={26} />
            <div className="auth-side-title">MUSICVERSE</div>
            <div className="auth-side-tag">{t('common.slogan')}</div>
            <div className="auth-side-bars"><i /><i /><i /><i /><i /><i /><i /></div>
          </div>
        </aside>
      )}
    >
      <form className="form-stack auth-form" onSubmit={submit} noValidate>
        {error ? <div className="auth-error" role="alert"><AlertTriangle size={16} aria-hidden="true" /><span>{error}</span></div> : null}

        <div className="form-row-2">
          <label className="field">
            <span className="field-label">{t('auth.username')}</span>
            <input className={`input ${form.username && !usernameOk ? 'is-invalid' : ''}`} value={form.username} onChange={(e) => set('username')(e.target.value)} placeholder={t('auth.usernamePlaceholder')} autoComplete="username" autoFocus maxLength={30} required />
          </label>
          <label className="field">
            <span className="field-label">{t('auth.displayName')}</span>
            <input className="input" value={form.displayName} onChange={(e) => set('displayName')(e.target.value)} placeholder={t('auth.displayNamePlaceholder')} autoComplete="name" maxLength={80} />
          </label>
        </div>

        <label className="field">
          <span className="field-label">{t('auth.email')}</span>
          <input type="email" className={`input ${form.email && !emailOk ? 'is-invalid' : ''}`} value={form.email} onChange={(e) => set('email')(e.target.value)} placeholder={t('auth.emailPlaceholder')} autoComplete="email" maxLength={190} required />
        </label>

        <PasswordField id="reg-password" value={form.password} onChange={set('password')} label={t('auth.password')} placeholder={t('auth.passwordPlaceholder')} autoComplete="new-password" invalid={form.password.length > 0 && !pwValid} />
        <ul className="pw-rules">
          <li className={form.password.length >= 8 ? 'is-ok' : ''}><Check size={12} aria-hidden="true" /> 8+</li>
          <li className={/[A-Za-z]/.test(form.password) ? 'is-ok' : ''}><Check size={12} aria-hidden="true" /> A-z</li>
          <li className={/\d/.test(form.password) ? 'is-ok' : ''}><Check size={12} aria-hidden="true" /> 0-9</li>
        </ul>

        <PasswordField id="reg-confirm" value={form.confirm} onChange={set('confirm')} label={t('auth.confirmPassword')} placeholder={t('auth.confirmPasswordPlaceholder')} autoComplete="new-password" invalid={form.confirm.length > 0 && !match} />
        {form.confirm && !match ? <p className="field-error">{t('profile.passwordMismatch')}</p> : null}

        <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={busy}>
          {busy ? <Spinner size={18} /> : <UserPlus size={18} aria-hidden="true" />} {busy ? t('auth.registering') : t('auth.register')}
        </button>

        <p className="auth-switch">
          {t('auth.haveAccount')} <Link to="/login" className="auth-link">{t('auth.loginLink')}</Link>
        </p>
      </form>
    </AuthShell>
  );
}
