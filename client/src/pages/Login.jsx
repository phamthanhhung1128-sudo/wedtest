import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LogIn, Eye, EyeOff, Sparkles, ShieldCheck, AlertTriangle, UserRound } from 'lucide-react';
import { useI18n } from '../i18n/index.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Spinner } from '../components/ui.jsx';

/** Shared login/register shell. */
export function AuthShell({ title, subtitle, children, side }) {
  return (
    <div className="page auth-page">
      <div className="auth-card glass">
        <div className="auth-main">
          <div className="auth-brand">
            <span className="brand-mark" aria-hidden="true">
              <svg viewBox="0 0 40 40" width="44" height="44" fill="none">
                <defs>
                  <linearGradient id="mv-auth-g" x1="4" y1="4" x2="36" y2="36" gradientUnits="userSpaceOnUse">
                    <stop stopColor="#8B5CF6" /><stop offset="0.55" stopColor="#38BDF8" /><stop offset="1" stopColor="#EC4899" />
                  </linearGradient>
                </defs>
                <rect x="2" y="2" width="36" height="36" rx="11" fill="url(#mv-auth-g)" />
                <path d="M11 23.5v-7l4.5 4 4.5-9 4.5 12 4.5-6v6" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                <circle cx="11" cy="12.5" r="1.8" fill="#fff" />
              </svg>
            </span>
            <span className="brand-name">MUSIC<span>VERSE</span></span>
          </div>
          <h1 className="auth-title">{title}</h1>
          <p className="auth-subtitle">{subtitle}</p>
          {children}
        </div>
        {side}
      </div>
    </div>
  );
}

export function PasswordField({ value, onChange, placeholder, label, autoComplete = 'current-password', id, invalid = false, hint = null }) {
  const [show, setShow] = useState(false);
  const { t } = useI18n();
  return (
    <label className="field" htmlFor={id}>
      <span className="field-label">{label}</span>
      <span className="password-wrap">
        <input
          id={id}
          type={show ? 'text' : 'password'}
          className={`input ${invalid ? 'is-invalid' : ''}`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          required
          minLength={6}
          maxLength={200}
        />
        <button type="button" className="password-toggle" onClick={() => setShow((s) => !s)} aria-label={show ? t('common.close') : t('common.viewDetails')} tabIndex={-1}>
          {show ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </span>
      {hint ? <span className="field-hint">{hint}</span> : null}
    </label>
  );
}

export default function Login() {
  const { t } = useI18n();
  const { login, isAuthenticated, googleEnabled } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showDemo, setShowDemo] = useState(false);

  const from = location.state?.from || '/';
  const oauthError = new URLSearchParams(location.search).get('error');

  useEffect(() => {
    if (isAuthenticated) navigate(from, { replace: true });
  }, [isAuthenticated, navigate, from]);

  useEffect(() => {
    if (!oauthError) return;
    const key = `errors.${oauthError.toUpperCase()}`;
    toast.error(t(key, { fallback: t('errors.generic') }));
  }, [oauthError, toast, t]);

  const submit = async (e) => {
    e.preventDefault();
    const id = identifier.trim();
    if (!id || !password) { setError(t('errors.MISSING_CREDENTIALS')); return; }
    setBusy(true); setError('');
    try {
      await login(id, password);
      toast.success(t('auth.loginSuccess'));
      navigate(from, { replace: true });
    } catch (err) {
      setError(t(`errors.${err?.code || 'generic'}`, { fallback: t('errors.INVALID_CREDENTIALS') }));
    } finally {
      setBusy(false);
    }
  };

  const fillDemo = (who) => {
    setIdentifier(who === 'admin' ? 'admin' : 'demo');
    setPassword('Musicverse@123');
    setError('');
  };

  return (
    <AuthShell
      title={t('auth.loginTitle')}
      subtitle={t('auth.loginSubtitle')}
      side={(
        <aside className="auth-side" aria-hidden="true">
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
        <label className="field">
          <span className="field-label">{t('auth.identifier')}</span>
          <input className="input" value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder={t('auth.identifierPlaceholder')} autoComplete="username" autoFocus maxLength={160} required />
        </label>
        <PasswordField id="login-password" value={password} onChange={setPassword} label={t('auth.password')} placeholder={t('auth.passwordPlaceholder')} autoComplete="current-password" />

        <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={busy}>
          {busy ? <Spinner size={18} /> : <LogIn size={18} aria-hidden="true" />} {busy ? t('auth.loggingIn') : t('auth.login')}
        </button>

        <div className="auth-or"><span>{t('auth.or')}</span></div>

        {googleEnabled ? (
          <a href="/api/auth/google" className="btn btn-ghost btn-block google-btn">
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z" /><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z" /><path fill="#FBBC05" d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84z" /><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.3 9.14 5.38 12 5.38z" /></svg>
            {t('auth.continueGoogle')}
          </a>
        ) : (
          <button type="button" className="btn btn-ghost btn-block google-btn" disabled title={t('auth.googleNotConfigured')}>
            <UserRound size={17} aria-hidden="true" /> {t('auth.continueGoogle')}
          </button>
        )}
        {!googleEnabled ? <p className="field-hint auth-google-hint">{t('auth.googleNotConfigured')}</p> : null}

        <p className="auth-switch">
          {t('auth.noAccount')} <Link to="/register" className="auth-link">{t('auth.registerLink')}</Link>
        </p>

        <div className="auth-demo">
          <button type="button" className="auth-demo-toggle" onClick={() => setShowDemo((v) => !v)} aria-expanded={showDemo}>
            <ShieldCheck size={14} aria-hidden="true" /> {t('auth.demoTitle')}
          </button>
          {showDemo ? (
            <div className="auth-demo-body">
              <p className="field-hint">{t('auth.demoHint')}</p>
              <div className="row wrap">
                <button type="button" className="chip" onClick={() => fillDemo('user')}>demo</button>
                <button type="button" className="chip" onClick={() => fillDemo('admin')}>admin</button>
              </div>
            </div>
          ) : null}
        </div>
      </form>
    </AuthShell>
  );
}
