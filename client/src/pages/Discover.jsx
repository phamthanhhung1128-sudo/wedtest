import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Compass, Filter, X, SearchX, Play, Shuffle, Music2 } from 'lucide-react';
import { useI18n, localized } from '../i18n/index.js';
import { api } from '../lib/api.js';
import { usePlayer } from '../context/PlayerContext.jsx';
import { ErrorState } from '../components/ui.jsx';
import TrackList from '../components/TrackList.jsx';

const SORTS = ['trending', 'newest', 'popular', 'title', 'duration'];
const SORT_KEYS = {
  trending: 'discover.sortTrending', newest: 'discover.sortNewest', popular: 'discover.sortPopular',
  title: 'discover.sortTitle', duration: 'discover.sortDuration',
};

/** Browse the whole catalog with genre / artist filters and ordering. */
export default function Discover() {
  const { t, lang } = useI18n();
  const player = usePlayer();
  const [params, setParams] = useSearchParams();

  const genre = params.get('genre') || '';
  const artist = params.get('artist') || '';
  const sort = SORTS.includes(params.get('sort')) ? params.get('sort') : 'trending';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const limit = 24;

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [genres, setGenres] = useState([]);
  const [artists, setArtists] = useState([]);

  useEffect(() => {
    let alive = true;
    Promise.all([api.genres().catch(() => ({ items: [] })), api.artists({ limit: 100 }).catch(() => ({ items: [] }))])
      .then(([g, a]) => { if (!alive) return; setGenres(g.items || []); setArtists(a.items || []); });
    return () => { alive = false; };
  }, []);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const res = await api.songs({ genre, artist, sort, page, limit });
      setData(res);
    } catch (err) {
      setError(err?.code || 'loadFailed');
    } finally {
      setLoading(false);
    }
  }, [genre, artist, sort, page]);

  useEffect(() => { load(); }, [load]);

  const setParam = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next, { replace: true });
  };

  const clearFilters = () => { setParams({}, { replace: true }); };
  const hasFilters = Boolean(genre || artist || sort !== 'trending');

  const items = data?.items || [];
  const total = data?.total ?? data?.pagination?.total ?? items.length;
  const pages = Math.max(1, Math.ceil(total / limit));
  const playingList = useMemo(() => items, [items]);

  const selectedGenre = genres.find((g) => g.slug === genre);
  const selectedArtist = artists.find((a) => a.slug === artist);

  return (
    <div className="page discover">
      <header className="page-hero compact">
        <div>
          <span className="hero-eyebrow"><Compass size={14} aria-hidden="true" /> {t('nav.discover')}</span>
          <h1 className="page-title">{t('discover.browseAll')} <span className="gradient-text">MUSICVERSE</span></h1>
          <p className="page-subtitle">{t('discover.subtitle')}</p>
        </div>
        <div className="page-hero-actions">
          <button type="button" className="btn btn-primary" disabled={!items.length} onClick={() => items.length && player.playQueue(playingList, 0)}>
            <Play size={17} fill="currentColor" aria-hidden="true" /> {t('common.playAll')}
          </button>
          <button type="button" className="btn btn-ghost" disabled={!items.length} onClick={() => { if (items.length) { const i = Math.floor(Math.random() * items.length); if (!player.shuffle) player.toggleShuffle(); player.playQueue(playingList, i); } }}>
            <Shuffle size={17} aria-hidden="true" /> {t('common.shufflePlay')}
          </button>
        </div>
      </header>

      <section className="filter-bar glass" aria-label={t('discover.filters')}>
        <span className="filter-bar-icon"><Filter size={16} aria-hidden="true" /> {t('discover.filters')}</span>

        <label className="filter-select">
          <span className="sr-only">{t('discover.genreFilter')}</span>
          <select className="select" value={genre} onChange={(e) => setParam('genre', e.target.value)} aria-label={t('discover.genreFilter')}>
            <option value="">{t('discover.allGenres')}</option>
            {genres.map((g) => <option key={g.id} value={g.slug}>{localized(g, 'name', lang)}</option>)}
          </select>
        </label>

        <label className="filter-select">
          <span className="sr-only">{t('discover.artistFilter')}</span>
          <select className="select" value={artist} onChange={(e) => setParam('artist', e.target.value)} aria-label={t('discover.artistFilter')}>
            <option value="">{t('discover.allArtists')}</option>
            {artists.map((a) => <option key={a.id} value={a.slug}>{a.name}</option>)}
          </select>
        </label>

        <label className="filter-select">
          <span className="sr-only">{t('discover.sortBy')}</span>
          <select className="select" value={sort} onChange={(e) => setParam('sort', e.target.value === 'trending' ? '' : e.target.value)} aria-label={t('discover.sortBy')}>
            {SORTS.map((s) => <option key={s} value={s}>{t(SORT_KEYS[s])}</option>)}
          </select>
        </label>

        <span className="filter-count muted small">
          {t('discover.resultsCount', { count: total })}
        </span>

        {hasFilters ? (
          <button type="button" className="btn btn-ghost btn-sm" onClick={clearFilters}>
            <X size={14} aria-hidden="true" /> {t('discover.clearFilters')}
          </button>
        ) : null}
      </section>

      {(selectedGenre || selectedArtist) ? (
        <div className="active-filters">
          {selectedGenre ? (
            <button type="button" className="chip is-active" onClick={() => setParam('genre', '')}>{localized(selectedGenre, 'name', lang)} <X size={13} aria-hidden="true" /></button>
          ) : null}
          {selectedArtist ? (
            <button type="button" className="chip is-active" onClick={() => setParam('artist', '')}>{selectedArtist.name} <X size={13} aria-hidden="true" /></button>
          ) : null}
        </div>
      ) : null}

      {error && !data ? (
        <ErrorState description={t(`errors.${error}`, { fallback: t('errors.loadFailed') })} onRetry={load} />
      ) : (
        <>
          <TrackList
            songs={items}
            loading={loading}
            showAlbum
            showPlays
            emptyIcon={SearchX}
            emptyTitle={t('discover.noResultsTitle')}
            emptyDescription={t('discover.noResultsHint')}
            emptyAction={hasFilters ? <button type="button" className="btn btn-ghost btn-sm" onClick={clearFilters}>{t('discover.clearFilters')}</button> : null}
          />

          {pages > 1 ? (
            <nav className="pager" aria-label={t('admin.common.page', { page, pages })}>
              <button type="button" className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => setParam('page', String(page - 1))}>{t('admin.common.prevPage')}</button>
              <span className="pager-info">{t('admin.common.page', { page, pages })}</span>
              <button type="button" className="btn btn-ghost btn-sm" disabled={page >= pages} onClick={() => setParam('page', String(page + 1))}>{t('admin.common.nextPage')}</button>
            </nav>
          ) : null}
        </>
      )}

      {!loading && items.length > 0 ? (
        <p className="discover-foot muted small"><Music2 size={13} aria-hidden="true" /> {t('discover.resultsSub', { query: selectedGenre ? localized(selectedGenre, 'name', lang) : selectedArtist?.name || t('common.all') })}</p>
      ) : null}
    </div>
  );
}
