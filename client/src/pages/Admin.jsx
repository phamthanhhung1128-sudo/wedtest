import { NavLink, Outlet, Link } from 'react-router-dom';
import {
  LayoutDashboard, Music2, Disc3, MicVocal, LayoutGrid, ListMusic, Users, Sparkles, ArrowLeft, ShieldAlert, LogIn, Clapperboard,
} from 'lucide-react';
import { useI18n } from '../i18n/index.js';
import { useAuth } from '../context/AuthContext.jsx';
import { EmptyState, LoadingState } from '../components/ui.jsx';

const TABS = [
  { to: '/admin', end: true, key: 'dashboard', icon: LayoutDashboard },
  { to: '/admin/songs', key: 'songs', icon: Music2 },
  { to: '/admin/movies', key: 'movies', icon: Clapperboard },
  { to: '/admin/albums', key: 'albums', icon: Disc3 },
  { to: '/admin/artists', key: 'artists', icon: MicVocal },
  { to: '/admin/genres', key: 'genres', icon: LayoutGrid },
  { to: '/admin/playlists', key: 'playlists', icon: ListMusic },
  { to: '/admin/users', key: 'users', icon: Users },
  { to: '/admin/content', key: 'content', icon: Sparkles },
];

/** Admin layout: role guard + tab navigation + nested outlet. */
export default function Admin() {
  const { t } = useI18n();
  const { loading, isAuthenticated, isAdmin } = useAuth();

  if (loading) return <div className="page"><LoadingState /></div>;

  if (!isAuthenticated) {
    return (
      <div className="page">
        <EmptyState
          icon={LogIn}
          title={t('errors.AUTH_REQUIRED')}
          description={t('common.loginToUse')}
          action={<Link to="/login" state={{ from: '/admin' }} className="btn btn-primary btn-sm">{t('common.login')}</Link>}
        />
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="page">
        <EmptyState
          icon={ShieldAlert}
          title={t('errors.ADMIN_REQUIRED')}
          description={t('errors.FORBIDDEN')}
          action={<Link to="/" className="btn btn-primary btn-sm"><ArrowLeft size={15} aria-hidden="true" /> {t('admin.backToSite')}</Link>}
        />
      </div>
    );
  }

  return (
    <div className="page admin-shell">
      <header className="admin-topbar">
        <div className="row">
          <Link to="/" className="btn btn-ghost btn-sm"><ArrowLeft size={15} aria-hidden="true" /> {t('admin.backToSite')}</Link>
          <div>
            <h1 className="admin-shell-title">{t('admin.title')}</h1>
          </div>
        </div>
        <span className="badge badge-pink"><ShieldAlert size={12} aria-hidden="true" /> {t('common.admin')}</span>
      </header>

      <nav className="admin-tabs" aria-label={t('admin.title')} role="tablist">
        {TABS.map(({ to, key, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} role="tab" className={({ isActive }) => `admin-tab ${isActive ? 'is-active' : ''}`}>
            <Icon size={16} aria-hidden="true" /> <span>{key === 'movies' ? 'Phim' : t(`admin.nav.${key}`)}</span>
          </NavLink>
        ))}
      </nav>

      <Outlet />
    </div>
  );
}
