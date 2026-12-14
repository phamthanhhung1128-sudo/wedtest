import { Link } from 'react-router-dom';
import { Heart, Play, Shuffle, LogIn, Music2 } from 'lucide-react';
import { useI18n } from '../i18n/index.js';
import { useLibrary } from '../context/LibraryContext.jsx';
import { usePlayer } from '../context/PlayerContext.jsx';
import TrackList from '../components/TrackList.jsx';
import { LoadingState } from '../components/ui.jsx';

/** Favorites: synced for signed-in users, device-local for guests. */
export default function Favorites() {
  const { t } = useI18n();
  const library = useLibrary();
  const player = usePlayer();
  const songs = library.favSongs || [];
  const isGuest = !library.isSignedIn;

  return (
    <div className="page favorites-page">
      <header className="page-hero compact">
        <div>
          <span className="hero-eyebrow"><Heart size={14} aria-hidden="true" /> {t('nav.favorites')}</span>
          <h1 className="page-title">{t('favorites.title')}</h1>
          <p className="page-subtitle">{t('favorites.subtitle')}</p>
        </div>
        {songs.length > 0 ? (
          <div className="page-hero-actions">
            <button type="button" className="btn btn-primary" onClick={() => player.playQueue(songs, 0)}>
              <Play size={17} fill="currentColor" aria-hidden="true" /> {t('common.playAll')}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => { if (!player.shuffle) player.toggleShuffle(); player.playQueue(songs, Math.floor(Math.random() * songs.length)); }}>
              <Shuffle size={17} aria-hidden="true" /> {t('common.shufflePlay')}
            </button>
          </div>
        ) : null}
      </header>

      {isGuest ? (
        <div className="notice glass">
          <LogIn size={18} aria-hidden="true" />
          <span className="grow">{t('favorites.guestHint')}</span>
          <Link to="/login" className="btn btn-primary btn-sm">{t('common.login')}</Link>
        </div>
      ) : null}

      {library.loading && !songs.length ? (
        <LoadingState />
      ) : (
        <>
          {songs.length > 0 ? <p className="list-count muted small">{t('favorites.count', { count: songs.length })}</p> : null}
          <TrackList
            songs={songs}
            showAlbum
            showPlays
            emptyIcon={Music2}
            emptyTitle={t('favorites.emptyTitle')}
            emptyDescription={t('favorites.emptyHint')}
            emptyAction={<Link to="/discover" className="btn btn-primary btn-sm"><Music2 size={15} aria-hidden="true" /> {t('discover.browseAll')}</Link>}
            removeLabel={t('common.unfavorite')}
            onRemove={async (song) => { try { await library.toggleFavorite(song); } catch { /* handled */ } }}
          />
        </>
      )}
    </div>
  );
}
