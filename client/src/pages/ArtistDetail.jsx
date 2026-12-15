import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Play, Shuffle, MicVocal, Disc3, TrendingUp, Activity } from 'lucide-react';
import { useI18n, localized } from '../i18n/index.js';
import { api } from '../lib/api.js';
import { formatCompact } from '../lib/format.js';
import { usePlayer } from '../context/PlayerContext.jsx';
import { ErrorState, LoadingState, EmptyState, Avatar } from '../components/ui.jsx';
import TrackList from '../components/TrackList.jsx';
import SongRow from '../components/SongRow.jsx';

/** Artist page: hero, top songs, discography and all songs. */
export default function ArtistDetail() {
  const { slug } = useParams();
  const { t, lang } = useI18n();
  const locale = lang === 'vi' ? 'vi-VN' : 'en-US';
  const player = usePlayer();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const res = await api.artist(slug);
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
        {error === 'ARTIST_NOT_FOUND' ? (
          <EmptyState icon={MicVocal} title={t('errors.ARTIST_NOT_FOUND')} action={<Link to="/explore" className="btn btn-primary btn-sm"><ArrowLeft size={15} /> {t('nav.explore')}</Link>} />
        ) : <ErrorState description={t(`errors.${error}`, { fallback: t('errors.loadFailed') })} onRetry={load} />}
      </div>
    );
  }
  if (!data) return null;

  const { artist, songs = [], topSongs = [], albums = [] } = data;
  const bio = localized(artist, 'bio', lang);
  const totalPlays = artist.totalPlays ?? songs.reduce((acc, s) => acc + (s.plays || 0), 0);

  return (
    <div className="page artist-page">
      <header className="artist-hero" style={artist.coverUrl ? { '--hero-img': `url(${artist.coverUrl})` } : undefined}>
        <div className="artist-hero-bg" aria-hidden="true">{artist.coverUrl ? <img src={artist.coverUrl} alt="" onError={(e) => { e.currentTarget.style.display = 'none'; }} /> : null}</div>
        <div className="artist-hero-veil" aria-hidden="true" />
        <div className="artist-hero-body">
          <Avatar src={artist.avatarUrl} name={artist.name} size={148} className="artist-hero-avatar" />
          <div className="artist-hero-text">
            <span className="hero-eyebrow"><MicVocal size={14} aria-hidden="true" /> {t('common.artists')}</span>
            <h1 className="page-title">{artist.name}</h1>
            <div className="artist-hero-stats">
              <span><strong>{songs.length}</strong> {t('common.songs')}</span>
              <span><strong>{albums.length}</strong> {t('common.albums')}</span>
              <span><Activity size={14} aria-hidden="true" /> <strong>{formatCompact(totalPlays, locale)}</strong> {t('common.plays')}</span>
            </div>
            {bio ? <p className="artist-bio">{bio}</p> : null}
            <div className="detail-hero-actions">
              <button type="button" className="btn btn-primary" disabled={!songs.length} onClick={() => songs.length && player.playQueue(songs, 0)}>
                <Play size={17} fill="currentColor" aria-hidden="true" /> {t('common.playAll')}
              </button>
              <button type="button" className="btn btn-ghost" disabled={!songs.length} onClick={() => { if (songs.length) { if (!player.shuffle) player.toggleShuffle(); player.playQueue(songs, Math.floor(Math.random() * songs.length)); } }}>
                <Shuffle size={17} aria-hidden="true" /> {t('common.shufflePlay')}
              </button>
            </div>
          </div>
        </div>
      </header>

      {topSongs.length > 0 ? (
        <section className="section">
          <div className="section-head">
            <h2 className="section-title"><TrendingUp size={20} className="title-ic" aria-hidden="true" /> {t('home.topCharts')}</h2>
          </div>
          <div className="chart-list glass">
            {topSongs.map((s, i) => (
              <SongRow key={s.id} song={s} index={i} list={topSongs} listIndex={i} showIndex showAlbum={false} />
            ))}
          </div>
        </section>
      ) : null}

      <section className="section">
        <div className="section-head">
          <h2 className="section-title"><MicVocal size={20} className="title-ic" aria-hidden="true" /> {t('discover.allSongsTitle')} <span className="title-count">{songs.length}</span></h2>
          {songs.length > 0 ? (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => player.playQueue(songs, 0)}><Play size={14} fill="currentColor" aria-hidden="true" /> {t('common.playAll')}</button>
          ) : null}
        </div>
        <TrackList songs={songs} showAlbum showPlays emptyIcon={MicVocal} emptyTitle={t('admin.common.noItems')} />
      </section>

      {albums.length > 0 ? (
        <section className="section">
          <div className="section-head">
            <h2 className="section-title"><Disc3 size={20} className="title-ic" aria-hidden="true" /> {t('common.albums')} <span className="title-count">{albums.length}</span></h2>
          </div>
          <div className="result-grid albums-grid">
            {albums.map((a) => (
              <Link key={a.id} to={`/albums/${a.slug}`} className="album-card glass">
                <span className="album-card-art"><img src={a.coverUrl} alt={a.title} loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} /></span>
                <span className="album-card-name truncate">{a.title}</span>
                <span className="album-card-sub truncate">
                  {a.releaseYear || ''}{a.albumType ? ` · ${a.albumType}` : ''}{a.songCount !== undefined ? ` · ${a.songCount} ${t('common.tracks')}` : ''}
                </span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
