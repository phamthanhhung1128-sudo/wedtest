import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Search as SearchIcon, X, Clock3, TrendingUp, Music2, UserRound, Disc3, LayoutGrid, SearchX, Trash2, SlidersHorizontal,
} from 'lucide-react';
import { useI18n, localized } from '../i18n/index.js';
import { api } from '../lib/api.js';
import { readJSON, writeJSON } from '../lib/storage.js';
import { usePlayer } from '../context/PlayerContext.jsx';
import { EmptyState, ErrorState, Spinner } from '../components/ui.jsx';
import TrackList from '../components/TrackList.jsx';

const HISTORY_KEY = 'searchHistory';

/** Full search page: live results, type tabs, genre/artist filters, recent history. */
export default function Search() {
  const { t, lang } = useI18n();
  const player = usePlayer();
  const [params, setParams] = useSearchParams();
  const q = (params.get('q') || '').trim();
  const urlType = params.get('type') || 'all';
  const urlGenre = params.get('genre') || '';
  const urlArtist = params.get('artist') || '';

  const [input, setInput] = useState(q);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [history, setHistory] = useState(() => readJSON(HISTORY_KEY, []) || []);
  const [suggestPool, setSuggestPool] = useState({ genres: [], artists: [], trending: [] });
  const abortRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => { setInput(q); }, [q]);

  // suggestions pool for the empty state
  useEffect(() => {
    let alive = true;
    Promise.all([
      api.genres().catch(() => ({ items: [] })),
      api.artists({ limit: 12 }).catch(() => ({ items: [] })),
      api.home().catch(() => null),
    ]).then(([g, a, h]) => {
      if (!alive) return;
      setSuggestPool({
        genres: g.items || [],
        artists: a.items || [],
        trending: (h?.trending || []).slice(0, 6),
      });
    });
    return () => { alive = false; };
  }, []);

  const saveHistory = useCallback((term) => {
    const clean = term.trim();
    if (!clean) return;
    setHistory((prev) => {
      const next = [clean, ...prev.filter((x) => x.toLowerCase() !== clean.toLowerCase())].slice(0, 8);
      writeJSON(HISTORY_KEY, next);
      return next;
    });
  }, []);

  // fetch results when q changes, and push to history after the user settles
  useEffect(() => {
    if (!q) { setData(null); setError(null); setLoading(false); return undefined; }
    setLoading(true); setError(null);
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const settle = setTimeout(() => saveHistory(q), 900);
    api.search(q, { signal: ctrl.signal })
      .then((res) => { setData(res); setLoading(false); })
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        setError(err?.code || 'loadFailed');
        setLoading(false);
      });
    return () => { clearTimeout(settle); ctrl.abort(); };
  }, [q, saveHistory]);

  const submit = (term) => {
    const clean = (term ?? input).trim();
    if (!clean) return;
    saveHistory(clean);
    const next = new URLSearchParams();
    next.set('q', clean);
    setParams(next, { replace: false });
  };

  const setFilter = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    setParams(next, { replace: true });
  };

  const clearHistory = () => { setHistory([]); writeJSON(HISTORY_KEY, []); };

  const songs = data?.songs || [];
  const artists = data?.artists || [];
  const albums = data?.albums || [];
  const genres = data?.genres || [];

  // client-side filters on the returned result set
  const filteredSongs = useMemo(() => songs.filter((s) => (!urlGenre || s.genre?.slug === urlGenre) && (!urlArtist || s.artist?.slug === urlArtist)), [songs, urlGenre, urlArtist]);
  const filteredAlbums = useMemo(() => albums.filter((a) => (!urlGenre || a.genre?.slug === urlGenre) && (!urlArtist || a.artist?.slug === urlArtist)), [albums, urlGenre, urlArtist]);
  const filteredArtists = useMemo(() => artists.filter((a) => (!urlArtist || a.slug === urlArtist)), [artists, urlArtist]);

  const totalCount = filteredSongs.length + filteredArtists.length + filteredAlbums.length + genres.length;
  const hasFilters = Boolean(urlGenre || urlArtist);
  const tabs = [
    { key: 'all', label: t('search.allResults'), count: totalCount },
    { key: 'songs', label: t('search.songs'), count: filteredSongs.length },
    { key: 'artists', label: t('search.artists'), count: filteredArtists.length },
    { key: 'albums', label: t('search.albums'), count: filteredAlbums.length },
    { key: 'genres', label: t('search.genres'), count: genres.length },
  ];
  const showTab = (key) => urlType === 'all' || urlType === key;

  const genreOptions = useMemo(() => {
    const map = new Map();
    songs.forEach((s) => { if (s.genre?.slug) map.set(s.genre.slug, s.genre); });
    albums.forEach((a) => { if (a.genre?.slug) map.set(a.genre.slug, a.genre); });
    genres.forEach((g) => map.set(g.slug, g));
    return [...map.values()];
  }, [songs, albums, genres]);

  const artistOptions = useMemo(() => {
    const map = new Map();
    songs.forEach((s) => { if (s.artist?.slug) map.set(s.artist.slug, s.artist); });
    albums.forEach((a) => { if (a.artist?.slug) map.set(a.artist.slug, a.artist); });
    artists.forEach((a) => map.set(a.slug, a));
    return [...map.values()];
  }, [songs, albums, artists]);

  return (
    <div className="page search-page">
      <header className="page-hero compact">
        <div>
          <span className="hero-eyebrow"><SearchIcon size={14} aria-hidden="true" /> {t('search.title')}</span>
          <h1 className="page-title">{q ? t('search.resultsFor', { query: q }) : t('search.emptyTitle')}</h1>
          {!q ? <p className="page-subtitle">{t('search.emptyHint')}</p> : null}
        </div>
      </header>

      <form className="search-page-form" onSubmit={(e) => { e.preventDefault(); submit(); }} role="search">
        <SearchIcon size={18} className="search-page-ic" aria-hidden="true" />
        <input
          ref={inputRef}
          type="search"
          className="input search-page-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={t('topbar.searchPlaceholder')}
          aria-label={t('topbar.searchLabel')}
          maxLength={100}
          autoComplete="off"
        />
        {input ? (
          <button type="button" className="icon-btn sm search-page-clear" onClick={() => { setInput(''); inputRef.current?.focus(); }} aria-label={t('common.close')}><X size={16} /></button>
        ) : null}
        <button type="submit" className="btn btn-primary btn-sm"><SearchIcon size={15} aria-hidden="true" /> {t('common.search')}</button>
      </form>

      {!q ? (
        <>
          {history.length > 0 ? (
            <section className="section">
              <div className="section-head">
                <h2 className="section-title"><Clock3 size={20} className="title-ic" aria-hidden="true" /> {t('search.history')}</h2>
                <button type="button" className="btn btn-ghost btn-sm" onClick={clearHistory}><Trash2 size={13} aria-hidden="true" /> {t('search.clearHistory')}</button>
              </div>
              <div className="chip-row">
                {history.map((h) => (
                  <button key={h} type="button" className="chip chip-lg" onClick={() => submit(h)}><Clock3 size={13} aria-hidden="true" /> {h}</button>
                ))}
              </div>
            </section>
          ) : null}

          {suggestPool.trending.length > 0 ? (
            <section className="section">
              <div className="section-head">
                <h2 className="section-title"><TrendingUp size={20} className="title-ic" aria-hidden="true" /> {t('search.tryThese')}</h2>
              </div>
              <div className="chip-row">
                {suggestPool.trending.map((s) => (
                  <button key={s.id} type="button" className="chip chip-lg" onClick={() => submit(s.title)}><Music2 size={13} aria-hidden="true" /> {s.title}</button>
                ))}
                {suggestPool.artists.slice(0, 5).map((a) => (
                  <button key={`a-${a.id}`} type="button" className="chip chip-lg" onClick={() => submit(a.name)}><UserRound size={13} aria-hidden="true" /> {a.name}</button>
                ))}
              </div>
            </section>
          ) : null}

          {suggestPool.genres.length > 0 ? (
            <section className="section">
              <div className="section-head">
                <h2 className="section-title"><LayoutGrid size={20} className="title-ic" aria-hidden="true" /> {t('search.genres')}</h2>
                <Link to="/genres" className="section-link">{t('common.seeAll')}</Link>
              </div>
              <div className="genre-grid">
                {suggestPool.genres.map((g) => (
                  <Link key={g.id} to={`/genres/${g.slug}`} className="genre-tile" style={{ '--g-from': g.colorFrom, '--g-to': g.colorTo }}>
                    <span className="genre-tile-glow" aria-hidden="true" />
                    <span className="genre-tile-name">{localized(g, 'name', lang)}</span>
                    <span className="genre-tile-count">{t('genres.songCount', { count: g.songCount })}</span>
                  </Link>
                ))}
              </div>
            </section>
          ) : null}

          {history.length === 0 && suggestPool.trending.length === 0 && suggestPool.genres.length === 0 ? (
            <EmptyState icon={SearchIcon} title={t('search.emptyTitle')} description={t('search.emptyHint')} />
          ) : null}
        </>
      ) : loading && !data ? (
        <div className="search-loading-page"><Spinner size={26} /> <span className="muted">{t('common.loading')}</span></div>
      ) : error && !data ? (
        <ErrorState description={t(`errors.${error}`, { fallback: t('errors.loadFailed') })} onRetry={() => submit(q)} />
      ) : (
        <>
          <div className="search-tabs-row">
            <div className="tabs" role="tablist" aria-label={t('search.filters')}>
              {tabs.map((tab) => (
                <button key={tab.key} type="button" role="tab" aria-selected={urlType === tab.key}
                  className={`tab ${urlType === tab.key ? 'is-active' : ''}`}
                  onClick={() => setFilter('type', tab.key === 'all' ? '' : tab.key)}>
                  {tab.label} {q ? <span className="tab-count">{tab.count}</span> : null}
                </button>
              ))}
            </div>
            {loading ? <Spinner size={18} /> : null}
          </div>

          {(songs.length > 0 || albums.length > 0 || genres.length > 0 || artists.length > 0) && (genreOptions.length > 1 || artistOptions.length > 1) ? (
            <div className="filter-bar glass search-filter-bar" aria-label={t('search.filters')}>
              <span className="filter-bar-icon"><SlidersHorizontal size={15} aria-hidden="true" /> {t('search.filters')}</span>
              <label className="filter-select">
                <select className="select select-sm" value={urlGenre} onChange={(e) => setFilter('genre', e.target.value)} aria-label={t('search.filterGenre')}>
                  <option value="">{t('discover.allGenres')}</option>
                  {genreOptions.map((g) => <option key={g.slug} value={g.slug}>{localized(g, 'name', lang)}</option>)}
                </select>
              </label>
              <label className="filter-select">
                <select className="select select-sm" value={urlArtist} onChange={(e) => setFilter('artist', e.target.value)} aria-label={t('search.filterArtist')}>
                  <option value="">{t('discover.allArtists')}</option>
                  {artistOptions.map((a) => <option key={a.slug} value={a.slug}>{a.name}</option>)}
                </select>
              </label>
              {hasFilters ? <button type="button" className="btn btn-ghost btn-sm" onClick={() => { const next = new URLSearchParams(params); next.delete('genre'); next.delete('artist'); setParams(next, { replace: true }); }}><X size={13} aria-hidden="true" /> {t('search.reset')}</button> : null}
              <span className="muted small filter-count">{t('search.resultsCount', { count: totalCount, query: q })}</span>
            </div>
          ) : null}

          {!loading && totalCount === 0 && !data?.songs?.length ? (
            <EmptyState
              icon={SearchX}
              title={t('search.noResultsTitle', { query: q })}
              description={t('search.noResultsHint')}
              action={hasFilters ? <button type="button" className="btn btn-ghost btn-sm" onClick={() => { const next = new URLSearchParams(params); next.delete('genre'); next.delete('artist'); setParams(next, { replace: true }); }}>{t('search.reset')}</button> : null}
            />
          ) : null}

          {!loading && data && (data.songs?.length > 0 || data.artists?.length > 0 || data.albums?.length > 0 || data.genres?.length > 0) && totalCount === 0 ? (
            <EmptyState icon={SearchX} title={t('discover.noResultsTitle')} description={t('discover.noResultsHint')} action={hasFilters ? <button type="button" className="btn btn-ghost btn-sm" onClick={() => { const next = new URLSearchParams(params); next.delete('genre'); next.delete('artist'); setParams(next, { replace: true }); }}>{t('search.reset')}</button> : null} />
          ) : null}

          {showTab('songs') && filteredSongs.length > 0 ? (
            <section className="section">
              <div className="section-head">
                <h2 className="section-title"><Music2 size={20} className="title-ic" aria-hidden="true" /> {t('search.songs')} <span className="title-count">{filteredSongs.length}</span></h2>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => player.playQueue(filteredSongs, 0)}><Music2 size={14} aria-hidden="true" /> {t('common.playAll')}</button>
              </div>
              <TrackList songs={filteredSongs} showAlbum showPlays />
            </section>
          ) : null}

          {showTab('artists') && filteredArtists.length > 0 ? (
            <section className="section">
              <div className="section-head">
                <h2 className="section-title"><UserRound size={20} className="title-ic" aria-hidden="true" /> {t('search.artists')} <span className="title-count">{filteredArtists.length}</span></h2>
              </div>
              <div className="result-grid">
                {filteredArtists.map((a) => (
                  <Link key={a.id} to={`/artists/${a.slug}`} className="artist-card glass">
                    <span className="artist-card-art"><img src={a.avatarUrl} alt={a.name} loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} /></span>
                    <span className="artist-card-name truncate">{a.name}</span>
                    <span className="artist-card-sub truncate">{t('common.artists')}</span>
                  </Link>
                ))}
              </div>
            </section>
          ) : null}

          {showTab('albums') && filteredAlbums.length > 0 ? (
            <section className="section">
              <div className="section-head">
                <h2 className="section-title"><Disc3 size={20} className="title-ic" aria-hidden="true" /> {t('search.albums')} <span className="title-count">{filteredAlbums.length}</span></h2>
              </div>
              <div className="result-grid">
                {filteredAlbums.map((a) => (
                  <Link key={a.id} to={`/albums/${a.slug}`} className="album-card glass">
                    <span className="album-card-art"><img src={a.coverUrl} alt={a.title} loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} /></span>
                    <span className="album-card-name truncate">{a.title}</span>
                    <span className="album-card-sub truncate">{a.artist?.name}{a.releaseYear ? ` · ${a.releaseYear}` : ''}</span>
                  </Link>
                ))}
              </div>
            </section>
          ) : null}

          {showTab('genres') && genres.length > 0 ? (
            <section className="section">
              <div className="section-head">
                <h2 className="section-title"><LayoutGrid size={20} className="title-ic" aria-hidden="true" /> {t('search.genres')} <span className="title-count">{genres.length}</span></h2>
              </div>
              <div className="genre-grid">
                {genres.map((g) => (
                  <Link key={g.id} to={`/genres/${g.slug}`} className="genre-tile" style={{ '--g-from': g.colorFrom, '--g-to': g.colorTo }}>
                    <span className="genre-tile-glow" aria-hidden="true" />
                    <span className="genre-tile-name">{localized(g, 'name', lang)}</span>
                    <span className="genre-tile-count">{t('genres.songCount', { count: g.songCount ?? '' })}</span>
                  </Link>
                ))}
              </div>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}
