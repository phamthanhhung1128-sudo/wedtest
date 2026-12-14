import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Play, Shuffle, LayoutGrid } from 'lucide-react';
import { useI18n, localized } from '../i18n/index.js';
import { api } from '../lib/api.js';
import { usePlayer } from '../context/PlayerContext.jsx';
import { ErrorState, LoadingState, EmptyState } from '../components/ui.jsx';
import TrackList from '../components/TrackList.jsx';

/** One genre: header with its colors + the songs in it. */
export default function GenreDetail() {
  const { slug } = useParams();
  const { t, lang } = useI18n();
  const player = usePlayer();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const res = await api.genre(slug);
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
        {error === 'GENRE_NOT_FOUND' ? (
          <EmptyState icon={LayoutGrid} title={t('genres.notFound')} action={<Link to="/genres" className="btn btn-primary btn-sm"><ArrowLeft size={15} /> {t('genres.backToGenres')}</Link>} />
        ) : <ErrorState description={t(`errors.${error}`, { fallback: t('errors.loadFailed') })} onRetry={load} />}
      </div>
    );
  }
  if (!data) return null;

  const { genre, songs = [] } = data;
  const name = localized(genre, 'name', lang);
  const other = lang === 'vi' ? genre.nameEn : genre.nameVi;

  return (
    <div className="page genre-detail">
      <Link to="/genres" className="back-link"><ArrowLeft size={16} aria-hidden="true" /> {t('genres.backToGenres')}</Link>

      <header className="detail-hero" style={{ '--g-from': genre.colorFrom, '--g-to': genre.colorTo }}>
        <div className="detail-hero-glow" aria-hidden="true" />
        <div className="detail-hero-body">
          <span className="hero-eyebrow"><LayoutGrid size={14} aria-hidden="true" /> {t('common.genres')}</span>
          <h1 className="page-title">{name}</h1>
          {other && other !== name ? <p className="detail-hero-alt">{other}</p> : null}
          <p className="page-subtitle">{genre.description || t('genres.songCount', { count: songs.length })}</p>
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
        <TrackList
          songs={songs}
          showAlbum
          showPlays
          emptyIcon={LayoutGrid}
          emptyTitle={t('genres.empty')}
        />
      </section>
    </div>
  );
}
