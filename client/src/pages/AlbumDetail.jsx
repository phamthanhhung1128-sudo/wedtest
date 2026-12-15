import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Play, Shuffle, Disc3, Clock3, Calendar } from 'lucide-react';
import { useI18n, localized } from '../i18n/index.js';
import { api } from '../lib/api.js';
import { formatTime } from '../lib/format.js';
import { usePlayer } from '../context/PlayerContext.jsx';
import { ErrorState, LoadingState, EmptyState } from '../components/ui.jsx';
import TrackList from '../components/TrackList.jsx';

/** Album page: cover, meta, full track list. */
export default function AlbumDetail() {
  const { slug } = useParams();
  const { t, lang } = useI18n();
  const player = usePlayer();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const res = await api.album(slug);
      setData(res);
    } catch (err) {
      setError(err?.code || 'loadFailed');
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => { load(); }, [load]);

  if (loading) return <div className="page"><LoadingState /></div>;
  if (error) {
    return (
      <div className="page">
        {error === 'ALBUM_NOT_FOUND' ? (
          <EmptyState icon={Disc3} title={t('errors.ALBUM_NOT_FOUND')} action={<Link to="/explore" className="btn btn-primary btn-sm"><ArrowLeft size={15} /> {t('nav.explore')}</Link>} />
        ) : <ErrorState description={t(`errors.${error}`, { fallback: t('errors.loadFailed') })} onRetry={load} />}
      </div>
    );
  }
  if (!data) return null;

  const { album, songs = [] } = data;
  const totalSec = songs.reduce((acc, s) => acc + (s.durationSec || 0), 0);

  return (
    <div className="page album-page">
      <Link to={album.artist?.slug ? `/artists/${album.artist.slug}` : '/explore'} className="back-link"><ArrowLeft size={16} aria-hidden="true" /> {album.artist?.name || t('nav.explore')}</Link>

      <header className="album-hero">
        <div className="album-hero-art">
          <img src={album.coverUrl} alt={album.title} onError={(e) => { e.currentTarget.style.opacity = '0.15'; }} />
          <span className="album-hero-glow" aria-hidden="true" />
        </div>
        <div className="album-hero-info">
          <span className="hero-eyebrow"><Disc3 size={14} aria-hidden="true" /> {album.albumType === 'single' ? t('common.song') : t('common.albums')}</span>
          <h1 className="page-title album-title">{album.title}</h1>
          <div className="album-meta">
            {album.artist?.name ? <Link to={`/artists/${album.artist.slug}`} className="album-artist-link">{album.artist.name}</Link> : null}
            {album.releaseYear ? <span><Calendar size={14} aria-hidden="true" /> {album.releaseYear}</span> : null}
            <span><Disc3 size={14} aria-hidden="true" /> {t('common.songs')}: {songs.length}</span>
            <span><Clock3 size={14} aria-hidden="true" /> {formatTime(totalSec)}</span>
            {album.genre ? <Link to={`/genres/${album.genre.slug}`} className="chip chip-xs" style={{ borderColor: `${album.genre.colorFrom || '#8b5cf6'}66`, color: album.genre.colorFrom || undefined }}>{localized(album.genre, 'name', lang)}</Link> : null}
          </div>
          <div className="detail-hero-actions">
            <button type="button" className="btn btn-primary" disabled={!songs.length} onClick={() => songs.length && player.playQueue(songs, 0)}>
              <Play size={17} fill="currentColor" aria-hidden="true" /> {t('common.playAll')}
            </button>
            <button type="button" className="btn btn-ghost" disabled={!songs.length} onClick={() => { if (songs.length) { if (!player.shuffle) player.toggleShuffle(); player.playQueue(songs, Math.floor(Math.random() * songs.length)); } }}>
              <Shuffle size={17} aria-hidden="true" /> {t('common.shufflePlay')}
            </button>
          </div>
        </div>
      </header>

      <section className="section">
        <TrackList songs={songs} showAlbum={false} showPlays emptyIcon={Disc3} emptyTitle={t('admin.common.noItems')} />
      </section>
    </div>
  );
}
