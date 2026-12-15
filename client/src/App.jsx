import MusicHome from './pages/MusicHome.jsx';
import { Movies, MovieDetail } from './pages/Movies.jsx';
import { Forum, ForumPost } from './pages/Forum.jsx';
import AdminMovies from './pages/admin/AdminMovies.jsx';
import { useLayoutEffect, lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, useLocation, useNavigationType, Navigate } from 'react-router-dom';
import { ToastProvider } from './context/ToastContext.jsx';
import { SettingsProvider } from './context/SettingsContext.jsx';
import { NotificationProvider } from './context/NotificationContext.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { LibraryProvider } from './context/LibraryContext.jsx';
import { PlayerProvider } from './context/PlayerContext.jsx';
import Layout from './components/Layout.jsx';
const Discover = lazy(() => import('./pages/Discover.jsx'));
const Search = lazy(() => import('./pages/Search.jsx'));
const Explore = lazy(() => import('./pages/Explore.jsx'));
const Genres = lazy(() => import('./pages/Genres.jsx'));
const GenreDetail = lazy(() => import('./pages/GenreDetail.jsx'));
const ArtistDetail = lazy(() => import('./pages/ArtistDetail.jsx'));
const AlbumDetail = lazy(() => import('./pages/AlbumDetail.jsx'));
const SongDetail = lazy(() => import('./pages/SongDetail.jsx'));
const Favorites = lazy(() => import('./pages/Favorites.jsx'));
const Playlists = lazy(() => import('./pages/Playlists.jsx'));
const PlaylistDetail = lazy(() => import('./pages/PlaylistDetail.jsx'));
const FeaturedPlaylistPage = lazy(() => import('./pages/PlaylistDetail.jsx').then(module => ({ default: module.FeaturedPlaylistPage })));
const History = lazy(() => import('./pages/History.jsx'));
const Login = lazy(() => import('./pages/Login.jsx'));
const Register = lazy(() => import('./pages/Register.jsx'));
const Profile = lazy(() => import('./pages/Profile.jsx'));
const Settings = lazy(() => import('./pages/Settings.jsx'));
const NotFound = lazy(() => import('./pages/NotFound.jsx'));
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

// Restore scroll position on browser back/forward without changing query-driven filters.
const scrollPositions = new Map();
function ScrollToTop() {
  const location = useLocation();
  const navigationType = useNavigationType();
  useLayoutEffect(() => {
    const position = navigationType === 'POP' ? (scrollPositions.get(location.key) || 0) : 0;
    window.scrollTo({ top: position, behavior: 'auto' });
    return () => {
      scrollPositions.set(location.key, window.scrollY);
      if (scrollPositions.size > 100) scrollPositions.delete(scrollPositions.keys().next().value);
    };
  }, [location.key, navigationType]);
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
        <Route index element={<MusicHome />} />
        <Route path="movies" element={<Movies />} />
        <Route path="movies/:id" element={<MovieDetail />} />
        <Route path="forum" element={<Forum />} />
        <Route path="forum/:id" element={<ForumPost />} />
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
          <Route path="movies" element={<AdminMovies />} />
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
