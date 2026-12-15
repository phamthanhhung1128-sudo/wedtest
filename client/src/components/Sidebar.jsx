import { NavLink, useNavigate } from 'react-router-dom';
import {
  House, Compass, Telescope, LayoutGrid, Heart, ListMusic, History, Settings, Plus, LogIn, UserRound,
  ShieldCheck, X, ChevronRight,
} from 'lucide-react';
import { useI18n } from '../i18n/index.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useLibrary } from '../context/LibraryContext.jsx';
import { Avatar } from './ui.jsx';

function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <svg viewBox="0 0 40 40" width="36" height="36" fill="none">
        <defs>
          <linearGradient id="mv-g" x1="4" y1="4" x2="36" y2="36" gradientUnits="userSpaceOnUse">
            <stop stopColor="#8B5CF6" /><stop offset="0.55" stopColor="#38BDF8" /><stop offset="1" stopColor="#EC4899" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="36" height="36" rx="11" fill="url(#mv-g)" opacity="0.96" />
        <path d="M11 23.5v-7l4.5 4 4.5-9 4.5 12 4.5-6v6" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="11" cy="12.5" r="1.8" fill="#fff" />
      </svg>
    </span>
  );
}

export default function Sidebar({ onNavigate, mobile = false, mobileOpen = false }) {
  const { t } = useI18n();
  const { user, isAuthenticated, isAdmin } = useAuth();
  const { playlists, favSongs, history } = useLibrary();
  const navigate = useNavigate();

  const linkClass = ({ isActive }) => `side-link ${isActive ? 'is-active' : ''}`;

  const navItems = [
    { to: '/', label: t('nav.home'), icon: House, end: true },
    { to: '/discover', label: t('nav.discover'), icon: Compass },
    { to: '/explore', label: t('nav.explore'), icon: Telescope },
    { to: '/genres', label: t('nav.genres'), icon: LayoutGrid },
    { to: '/favorites', label: t('nav.favorites'), icon: Heart, badge: favSongs.length || null },
    { to: '/playlists', label: t('nav.myPlaylists'), icon: ListMusic, badge: playlists.length || null },
    { to: '/history', label: t('nav.recentlyPlayed'), icon: History, badge: (history.length || null) },
  ];

  const goCreate = () => {
    onNavigate?.();
    navigate('/playlists?new=1');
  };

  const content = (
    <>
      <div className="side-head">
        <NavLink to="/" className="brand" onClick={onNavigate} aria-label={`MUSICVERSE – ${t('nav.home')}`}>
          <BrandMark />
          <span className="brand-text">
            <span className="brand-name">MUSIC<span>VERSE</span></span>
            <span className="brand-tag">{t('common.slogan')}</span>
          </span>
        </NavLink>
        {mobile ? (
          <button type="button" className="icon-btn side-close" onClick={onNavigate} aria-label={t('nav.closeMenu')}>
            <X size={20} />
          </button>
        ) : null}
      </div>

      <nav className="side-nav" aria-label={t('nav.mainNav')}>
        {navItems.map(({ to, label, icon: Icon, end, badge }) => (
          <NavLink key={to} to={to} end={end} className={linkClass} onClick={onNavigate}>
            <Icon size={18} aria-hidden="true" />
            <span className="grow truncate">{label}</span>
            {badge ? <span className="side-badge">{badge > 99 ? '99+' : badge}</span> : null}
          </NavLink>
        ))}
      </nav>

      <div className="side-library">
        <div className="side-library-head">
          <span className="side-section-label">{t('nav.myLibrary')}</span>
          <button type="button" className="side-add-btn" onClick={goCreate} aria-label={t('nav.newPlaylist')} title={t('nav.newPlaylist')}>
            <Plus size={16} />
          </button>
        </div>
        {playlists.length === 0 ? (
          <button type="button" className="side-library-empty" onClick={goCreate}>
            <Plus size={15} aria-hidden="true" /> {t('nav.newPlaylist')}
          </button>
        ) : (
          <div className="side-playlists">
            {playlists.slice(0, 8).map((p) => (
              <NavLink key={p.id} to={`/playlists/${p.id}`} className={({ isActive }) => `side-playlist ${isActive ? 'is-active' : ''}`} onClick={onNavigate}>
                <span className="side-playlist-ic"><ListMusic size={14} aria-hidden="true" /></span>
                <span className="grow truncate">{p.name}</span>
                <ChevronRight size={13} className="side-playlist-arrow" aria-hidden="true" />
              </NavLink>
            ))}
            {playlists.length > 8 ? (
              <NavLink to="/playlists" className="side-playlist side-playlist-more" onClick={onNavigate}>
                <span className="grow">{t('common.seeAll')} ({playlists.length})</span>
                <ChevronRight size={13} aria-hidden="true" />
              </NavLink>
            ) : null}
          </div>
        )}
      </div>

      <div className="side-footer">
        <NavLink to="/settings" className={linkClass} onClick={onNavigate}>
          <Settings size={18} aria-hidden="true" />
          <span className="grow truncate">{t('nav.settings')}</span>
        </NavLink>
        {isAdmin ? (
          <NavLink to="/admin" className={linkClass} onClick={onNavigate}>
            <ShieldCheck size={18} aria-hidden="true" />
            <span className="grow truncate">{t('nav.admin')}</span>
          </NavLink>
        ) : null}

        {isAuthenticated ? (
          <NavLink to="/profile" className={({ isActive }) => `side-user ${isActive ? 'is-active' : ''}`} onClick={onNavigate}>
            <Avatar src={user.avatarUrl} name={user.displayName || user.username} size={36} />
            <span className="grow">
              <span className="side-user-name truncate">{user.displayName || user.username}</span>
              <span className="side-user-role truncate">{user.role === 'admin' ? t('common.admin') : `@${user.username}`}</span>
            </span>
          </NavLink>
        ) : (
          <NavLink to="/login" className="side-login" onClick={onNavigate}>
            <LogIn size={17} aria-hidden="true" />
            <span className="grow">{t('common.login')}</span>
          </NavLink>
        )}
      </div>
    </>
  );

  if (mobile) {
    return (
      <div className={`mobile-drawer ${mobileOpen ? 'is-open' : ''}`} aria-hidden={!mobileOpen}>
        <div className="mobile-drawer-backdrop" onClick={onNavigate} />
        <aside className="mobile-drawer-panel" aria-label={t('nav.menu')}>
          {content}
        </aside>
      </div>
    );
  }

  return (
    <aside className="sidebar" aria-label={t('nav.mainNav')}>
      {content}
    </aside>
  );
}

/** Bottom navigation bar for phones (< 768px). */
export function MobileNav() {
  const { t } = useI18n();
  const items = [
    { to: '/', label: t('nav.home'), icon: House, end: true },
    { to: '/discover', label: t('nav.discover'), icon: Compass },
    { to: '/genres', label: t('nav.genres'), icon: LayoutGrid },
    { to: '/favorites', label: t('nav.favorites'), icon: Heart },
    { to: '/playlists', label: t('nav.myPlaylists'), icon: ListMusic },
  ];
  return (
    <nav className="mobile-nav" aria-label={t('nav.mainNav')}>
      {items.map(({ to, label, icon: Icon, end }) => (
        <NavLink key={to} to={to} end={end} className={({ isActive }) => `mobile-nav-item ${isActive ? 'is-active' : ''}`}>
          <Icon size={20} aria-hidden="true" />
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
