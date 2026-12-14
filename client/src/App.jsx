import { useEffect, lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, useLocation, Navigate } from 'react-router-dom';
import { ToastProvider } from './context/ToastContext.jsx';
import { SettingsProvider } from './context/SettingsContext.jsx';
import { NotificationProvider } from './context/NotificationContext.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { LibraryProvider } from './context/LibraryContext.jsx';
import { PlayerProvider } from './context/PlayerContext.jsx';
import Layout from './components/Layout.jsx';
import HomePage from './pages/HomePage.jsx';
import Discover from './pages/Discover.jsx';
import Search from './pages/Search.jsx';
import Explore from './pages/Explore.jsx';
import Genres from './pages/Genres.jsx';
import GenreDetail from './pages/GenreDetail.jsx';
import ArtistDetail from './pages/ArtistDetail.jsx';
import AlbumDetail from './pages/AlbumDetail.jsx';
import SongDetail from './pages/SongDetail.jsx';
import Favorites from './pages/Favorites.jsx';
import Playlists from './pages/Playlists.jsx';
import PlaylistDetail, { FeaturedPlaylistPage } from './pages/PlaylistDetail.jsx';
import History from './pages/History.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import Profile from './pages/Profile.jsx';
import Settings from './pages/Settings.jsx';
import NotFound from './pages/NotFound.jsx';
import Admin from './pages/Admin.jsx';
import { LoadingState } from './components/ui.jsx';

// Admin tabs are lazy-loaded so the public bundle stays lean.
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard.jsx'));
const AdminSongs = lazy(() => import('./pages/admin/AdminSongs.jsx'));
const AdminAlbums = lazy(() => import('./pages/admin/AdminAlbums.jsx'));
const AdminArtists = lazy(() => import('./pages/admin/AdminArtists.jsx'));
const AdminGenres = lazy(() => import('./pages/admin/AdminGenres.jsx'));
const AdminPlaylists = lazy(() => import('./pages/admin/AdminPlaylists.jsx'));
const AdminUsers = lazy(() => import('./pages/admin/AdminUsers.jsx'));
const AdminContent = lazy(() => import('./pages/admin/AdminContent.jsx'));

/** Scroll to top on every route change. */
function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    const scroller = document.querySelector('.main-scroll');
    if (scroller) scroller.scrollTop = 0;
    else window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function Lazy({ children }) {
  return <Suspense fallback={<div className="page"><LoadingState /></div>}>{children}</Suspense>;
}

/**
 * All routes live under the shared Layout so the player bar stays mounted while
 * navigating. The character router is rendered by <App/> inside providers.
 */
function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="discover" element={<Discover />} />
        <Route path="search" element={<Search />} />
        <Route path="explore" element={<Explore />} />
        <Route path="genres" element={<Genres />} />
        <Route path="genres/:slug" element={<GenreDetail />} />
        <Route path="artists/:slug" element={<ArtistDetail />} />
        <Route path="albums/:slug" element={<AlbumDetail />} />
        <Route path="songs/:slug" element={<SongDetail />} />
        <Route path="favorites" element={<Favorites />} />
        <Route path="playlists" element={<Playlists />} />
        <Route path="playlists/featured/:id" element={<FeaturedPlaylistPage />} />
        <Route path="playlists/:id" element={<PlaylistDetail />} />
        <Route path="history" element={<History />} />
        <Route path="login" element={<Login />} />
        <Route path="register" element={<Register />} />
        <Route path="profile" element={<Profile />} />
        <Route path="settings" element={<Settings />} />
        <Route path="fullscreen" element={<Navigate to="/" replace />} />

        {/* Admin – guarded inside Admin layout */}
        <Route path="admin" element={<Admin />}>
          <Route index element={<Lazy><AdminDashboard /></Lazy>} />
          <Route path="songs" element={<Lazy><AdminSongs /></Lazy>} />
          <Route path="albums" element={<Lazy><AdminAlbums /></Lazy>} />
          <Route path="artists" element={<Lazy><AdminArtists /></Lazy>} />
          <Route path="genres" element={<Lazy><AdminGenres /></Lazy>} />
          <Route path="playlists" element={<Lazy><AdminPlaylists /></Lazy>} />
          <Route path="users" element={<Lazy><AdminUsers /></Lazy>} />
          <Route path="content" element={<Lazy><AdminContent /></Lazy>} />
        </Route>

        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <SettingsProvider>
          <NotificationProvider>
            <AuthProvider>
              <LibraryProvider>
                <PlayerProvider>
                  <ScrollToTop />
                  <AppRoutes />
                </PlayerProvider>
              </LibraryProvider>
            </AuthProvider>
          </NotificationProvider>
        </SettingsProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}

export { AppRoutes };
