import { useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar, { MobileNav } from './Sidebar.jsx';
import Topbar from './Topbar.jsx';
import PlayerBar from './PlayerBar.jsx';
import FullscreenPlayer from './FullscreenPlayer.jsx';
import { useSettings } from '../context/SettingsContext.jsx';

/** App shell: ambient background, sidebar/topbar, routed page, persistent player. */
export default function Layout() {
  const location = useLocation();
  const { motionLevel } = useSettings();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const scrollRef = useRef(null);

  // scroll the content area to top on route change
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
  }, [location.pathname]);

  // close the mobile drawer on navigation
  useEffect(() => { setDrawerOpen(false); }, [location.pathname]);

  // lock body scroll while the drawer is open
  useEffect(() => {
    document.body.style.overflow = drawerOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [drawerOpen]);

  return (
    <>
      <div className="ambient" aria-hidden="true">
        <div className="ambient-core" />
        <div className="ambient-particles" />
        <div className="ambient-vignette" />
      </div>

      <div className="app-shell" data-motion={motionLevel}>
        <Sidebar />
        <Sidebar mobile mobileOpen={drawerOpen} onNavigate={() => setDrawerOpen(false)} />

        <div className="main-col">
          <Topbar onOpenMenu={() => setDrawerOpen(true)} />
          <main className="main-scroll" ref={scrollRef} id="main-content">
            <Outlet />
          </main>
        </div>

        <PlayerBar />
        <MobileNav />
        <FullscreenPlayer />
      </div>
    </>
  );
}
