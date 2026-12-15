import { Suspense, useEffect, useRef } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Headphones, Clapperboard, MessagesSquare, Menu, X, Compass, Search, Heart, ListMusic, History, Settings, ShieldCheck, UserRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useSettings } from '../context/SettingsContext.jsx';
import { useI18n } from '../i18n/index.js';
import SearchBox from './SearchBox.jsx';
import PlayerBar from './PlayerBar.jsx';
import FullscreenPlayer from './FullscreenPlayer.jsx';
import RouteBoundary from './RouteBoundary.jsx';
import { PageSkeleton } from './AsyncState.jsx';

function NavigationLinks({ close, isAdmin }) {
  const { t, lang } = useI18n();
  const items = [
    { to: '/', label: lang === 'vi' ? 'Nghe nhạc' : 'Music', icon: Headphones, end: true },
    { to: '/movies', label: lang === 'vi' ? 'Xem phim' : 'Movies', icon: Clapperboard },
    { to: '/forum', label: lang === 'vi' ? 'Diễn đàn' : 'Community', icon: MessagesSquare },
    { to: '/discover', label: t('nav.discover'), icon: Compass },
    { to: '/favorites', label: t('nav.favorites'), icon: Heart },
    { to: '/playlists', label: t('nav.myPlaylists'), icon: ListMusic },
    { to: '/history', label: t('nav.recentlyPlayed'), icon: History },
    { to: '/settings', label: t('nav.settings'), icon: Settings },
    ...(isAdmin ? [{ to: '/admin', label: t('nav.admin'), icon: ShieldCheck }] : []),
  ];
  return <nav className="workspace-links" aria-label={t('nav.mainNav')}>
    {items.map(({ to, label, icon: Icon, end }) => <NavLink key={to} to={to} end={end} onClick={close} className={({ isActive }) => `workspace-link${isActive ? ' active' : ''}`}><Icon size={18} aria-hidden="true" /><span>{label}</span></NavLink>)}
  </nav>;
}

export default function Layout() {
  const { isAuthenticated, isAdmin, user } = useAuth();
  const { motionLevel } = useSettings();
  const { t, lang } = useI18n();
  const location = useLocation();
  const cinema = location.pathname.startsWith('/movies');
  const musicArea = /^\/(discover|explore|genres|artists|albums|songs|favorites|playlists|history)(\/|$)/.test(location.pathname);
  const drawer = useRef(null);
  const menuButton = useRef(null);
  const closeDrawer = () => { if (drawer.current?.open) drawer.current.close(); };
  useEffect(() => { closeDrawer(); }, [location.pathname]);
  useEffect(() => {
    const mq = window.matchMedia?.('(min-width: 901px)');
    const onChange = () => { if (mq?.matches) closeDrawer(); };
    mq?.addEventListener?.('change', onChange);
    return () => mq?.removeEventListener?.('change', onChange);
  }, []);
  const mainLinks = [
    { to: '/', label: lang === 'vi' ? 'Nghe nhạc' : 'Music', icon: Headphones, end: true },
    { to: '/movies', label: lang === 'vi' ? 'Xem phim' : 'Movies', icon: Clapperboard },
    { to: '/forum', label: lang === 'vi' ? 'Diễn đàn' : 'Community', icon: MessagesSquare },
  ];
  return <div className={`site-shell${cinema ? ' is-cinema' : ''}`} data-motion={motionLevel}>
    <a className="skip-link" href="#main-content">{lang === 'vi' ? 'Đến nội dung chính' : 'Skip to content'}</a>
    <header className="site-header">
      <button ref={menuButton} type="button" className="shell-menu-button" onClick={() => drawer.current?.showModal()} aria-label={t('nav.menu')} aria-haspopup="dialog"><Menu size={21} /></button>
      <Link className="site-logo" to="/" aria-label="MUSICVERSE">M<span>.</span><span className="site-wordmark">MUSICVERSE</span></Link>
      <nav className="site-nav" aria-label={lang === 'vi' ? 'Các khu vực' : 'Sections'}>{mainLinks.map(({ to, label, icon: Icon, end }) => <NavLink key={to} to={to} end={end} className={({ isActive }) => isActive || (to === '/' && musicArea) ? 'active' : ''}><Icon size={17} aria-hidden="true" /><span>{label}</span></NavLink>)}</nav>
      <div className="shell-search"><SearchBox /></div>
      <div className="site-account">{isAdmin && <Link className="account-admin" to="/admin">{t('nav.admin')}</Link>}{isAuthenticated ? <Link className="account-link" to="/profile"><UserRound size={17} aria-hidden="true" /><span>{user?.displayName || user?.username}</span></Link> : <Link className="account-link" to="/login">{t('common.login')}</Link>}</div>
    </header>
    <aside className="workspace-sidebar"><div className="workspace-label">{lang === 'vi' ? 'KHÁM PHÁ' : 'EXPLORE'}</div><NavigationLinks isAdmin={isAdmin} /></aside>
    <dialog ref={drawer} className="workspace-drawer" aria-label={t('nav.menu')} onClick={(e) => { if (e.target === e.currentTarget) closeDrawer(); }} onClose={() => menuButton.current?.focus()}>
      <div className="drawer-heading"><span>MUSICVERSE</span><button type="button" className="icon-btn" onClick={closeDrawer} aria-label={t('nav.closeMenu')}><X size={20} /></button></div>
      <NavigationLinks isAdmin={isAdmin} close={closeDrawer} />
      <Link className="drawer-account" onClick={closeDrawer} to={isAuthenticated ? '/profile' : '/login'}><UserRound size={18} />{isAuthenticated ? (user?.displayName || user?.username) : t('common.login')}</Link>
    </dialog>
    <main className="site-main" id="main-content" tabIndex="-1"><div className="route-enter" key={location.pathname}><RouteBoundary><Suspense fallback={<div className="editorial-page"><PageSkeleton /></div>}><Outlet /></Suspense></RouteBoundary></div></main>
    <footer className="site-footer"><span>© {new Date().getFullYear()} MUSICVERSE</span><Link to="/settings">{t('nav.settings')}</Link></footer>
    {!cinema && <PlayerBar />}
    <nav className="shell-bottom-nav" aria-label={lang === 'vi' ? 'Điều hướng nhanh' : 'Quick navigation'}>{mainLinks.map(({ to, label, icon: Icon, end }) => <NavLink key={to} to={to} end={end} className={({ isActive }) => isActive || (to === '/' && musicArea) ? 'active' : ''}><Icon size={20} aria-hidden="true" /><span>{label}</span></NavLink>)}<NavLink to="/search"><Search size={20} aria-hidden="true" /><span>{lang === 'vi' ? 'Tìm kiếm' : 'Search'}</span></NavLink></nav>
    <FullscreenPlayer />
  </div>;
}
