import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Play, Shuffle, Sparkles, TrendingUp, BarChart3, Rocket, Wand2, MicVocal, ListMusic, ArrowRight,
  AudioLines, Activity, RefreshCw, Clock3, Layers,
} from 'lucide-react';
import { useI18n, localized } from '../i18n/index.js';
import { api } from '../lib/api.js';
import { formatCompact, formatNumber, relativeTimeDescriptor } from '../lib/format.js';
import { usePlayer } from '../context/PlayerContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useSettings } from '../context/SettingsContext.jsx';
import { ErrorState, Spinner } from '../components/ui.jsx';
import SongCard from '../components/SongCard.jsx';
import SongRow from '../components/SongRow.jsx';
import Carousel from '../components/Carousel.jsx';
import VisualizerCanvas from '../components/VisualizerCanvas.jsx';

function SectionHead({ title, sub, icon: Icon, linkTo, linkLabel }) {
  const { t } = useI18n();
  return (
    <div className="section-head">
      <div>
        <h2 className="section-title">{Icon ? <Icon size={22} className="title-ic" aria-hidden="true" /> : null}{title}</h2>
        {sub ? <p className="section-sub">{sub}</p> : null}
      </div>
      {linkTo ? <Link to={linkTo} className="section-link">{linkLabel || t('common.seeAll')} <ArrowRight size={15} aria-hidden="true" /></Link> : null}
    </div>
  );
}

function SkeletonRow() {
  return (
    <div className="home-skeleton">
      <div className="skeleton home-skeleton-art" />
      <div className="skeleton home-skeleton-line" style={{ width: '70%' }} />
      <div className="skeleton home-skeleton-line" style={{ width: '45%' }} />
    </div>
  );
}

export default function HomePage() {
  const { t, lang } = useI18n();
  const player = usePlayer();
  const { user, isAuthenticated } = useAuth();
  const { visualizerEnabled, motionLevel } = useSettings();
  const locale = lang === 'vi' ? 'vi-VN' : 'en-US';

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [stats, setStats] = useState(null);
  const [recentLocal, setRecentLocal] = useState([]);
  const loadedOnce = useRef(false);

  const load = useCallback(async (silent = false) => {
    if (!silent) { setLoading(true); setError(null); }
    try {
      const [home, st] = await Promise.all([api.home(), api.stats().catch(() => null)]);
      setData(home);
      if (st) setStats(st);
      loadedOnce.current = true;
    } catch (err) {
      if (!silent || !loadedOnce.current) setError(err?.code || 'loadFailed');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // refresh when the user signs in/out (home data is personalized: recently played, favorites)
  useEffect(() => {
    if (loadedOnce.current && !loading) load(true);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated]);

  // Refresh when the window regains focus (plays counts, recently played)
  useEffect(() => {
    const onFocus = () => { if (document.visibilityState === 'visible' && loadedOnce.current) load(true); };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [load]);

  const heroSong = useMemo(() => {
    if (!data) return null;
    const slug = data.settings?.banner_song_slug;
    const pool = [...(data.trending || []), ...(data.recommended || []), ...(data.newReleases || [])];
    return pool.find((s) => s.slug === slug) || (data.trending || [])[0] || null;
  }, [data]);

  const heroTitle = useMemo(() => {
    if (!data) return '';
    const s = data.settings || {};
    return (lang === 'en' ? s.banner_title_en : s.banner_title_vi) || s.banner_title_en || s.banner_title_vi || t('home.heroGreetingGuest');
  }, [data, lang, t]);

  const heroSub = useMemo(() => {
    if (!data) return '';
    const s = data.settings || {};
    return (lang === 'en' ? s.banner_subtitle_en : s.banner_subtitle_vi) || s.banner_subtitle_en || s.banner_subtitle_vi || '';
  }, [data, lang]);

  const heroEyebrow = useMemo(() => {
    if (!data) return '';
    const s = data.settings || {};
    return (lang === 'en' ? s.banner_eyebrow_en : s.banner_eyebrow_vi) || '';
  }, [data, lang]);

  const playHero = () => {
    if (!heroSong) return;
    const list = data?.trending?.length ? data.trending : [heroSong];
    const idx = Math.max(0, list.findIndex((s) => s.id === heroSong.id));
    player.playQueue(list, idx);
  };

  const shufflePlay = () => {
    const pool = data?.trending?.length ? data.trending : [];
    if (!pool.length) return;
    player.toggleShuffle();
    if (!player.shuffle) {
      // ensure shuffle turns on for this action
    }
    const randomIdx = Math.floor(Math.random() * pool.length);
    player.playQueue(pool, randomIdx);
    if (!player.shuffle) player.toggleShuffle();
  };

  if (loading && !data) {
    return (
      <div className="page home">
        <div className="hero hero-skeleton">
          <div className="skeleton" style={{ width: 140, height: 26, borderRadius: 99 }} />
          <div className="skeleton" style={{ width: 'min(560px, 80%)', height: 54, marginTop: 18 }} />
          <div className="skeleton" style={{ width: 'min(440px, 70%)', height: 20, marginTop: 16 }} />
          <div className="row" style={{ marginTop: 26 }}>
            <div className="skeleton" style={{ width: 150, height: 48, borderRadius: 99 }} />
            <div className="skeleton" style={{ width: 150, height: 48, borderRadius: 99 }} />
          </div>
        </div>
        <div className="section">
          <div className="skeleton" style={{ width: 220, height: 28, marginBottom: 18 }} />
          <div className="card-grid card-grid-carousel">
            {Array.from({ length: 6 }).map((_, i) => <SkeletonRow key={i} />)}
          </div>
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="page">
        <ErrorState description={t('errors.loadFailed')} onRetry={() => load()} />
      </div>
    );
  }

  if (!data) return null;

  const recentlyPlayed = (data.recentlyPlayed || []).slice(0, 8);
  const trending = data.trending || [];
  const topCharts = data.topCharts || [];
  const newReleases = data.newReleases || [];
  const recommended = data.recommended || [];
  const artists = data.artists || [];
  const genres = data.genres || [];
  const featuredPlaylists = data.featuredPlaylists || [];

  const isHeroPlaying = heroSong && player.currentSong?.id === heroSong.id && player.isPlaying;

  return (
    <div className="page home">
      {/* ============================== HERO ============================== */}
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-bg" aria-hidden="true">
          {heroSong?.coverUrl ? <img src={heroSong.coverUrl} alt="" className="hero-bg-img" onError={(e) => { e.currentTarget.style.display = 'none'; }} /> : null}
          <div className="hero-bg-veil" />
          <div className="hero-orb hero-orb-a" />
          <div className="hero-orb hero-orb-b" />
        </div>

        <div className="hero-content">
          <span className="hero-eyebrow"><Sparkles size={14} aria-hidden="true" /> {heroEyebrow || t('common.slogan')}</span>
          <h1 className="hero-title" id="hero-title">
            {isAuthenticated && user ? (
              <>{t('home.heroGreeting', { name: user.displayName || user.username })}<br /><span className="hero-title-big gradient-text">{t('home.startListening')}</span></>
            ) : (
              <><span className="hero-title-sub">{t('home.heroGreetingGuest')}</span><br /><span className="hero-title-big gradient-text">{heroTitle}</span></>
            )}
          </h1>
          <p className="hero-sub">{heroSub || t('home.recommendedSub')}</p>

          <div className="hero-actions">
            <button type="button" className="btn btn-primary btn-lg" onClick={playHero} disabled={!heroSong}>
              {isHeroPlaying ? <Spinner size={18} /> : <Play size={18} fill="currentColor" aria-hidden="true" />}
              {isHeroPlaying ? t('common.pause') : t('home.heroPlay')}
            </button>
            <button type="button" className="btn btn-ghost btn-lg" onClick={shufflePlay} disabled={!trending.length}>
              <Shuffle size={17} aria-hidden="true" /> {t('common.shufflePlay')}
            </button>
            <Link to="/discover" className="btn btn-outline btn-lg hero-discover-btn">
              <Layers size={17} aria-hidden="true" /> {t('home.heroExplore')}
            </Link>
          </div>

          {stats ? (
            <dl className="hero-stats">
              <div><dt>{t('home.statsSongs')}</dt><dd>{formatNumber(stats.songs, locale)}</dd></div>
              <div><dt>{t('home.statsArtists')}</dt><dd>{formatNumber(stats.artists, locale)}</dd></div>
              <div><dt>{t('home.statsGenres')}</dt><dd>{formatNumber(stats.genres, locale)}</dd></div>
              <div><dt>{t('home.statsPlays')}</dt><dd>{formatCompact(stats.totalPlays, locale)}</dd></div>
            </dl>
          ) : null}
        </div>

        <div className="hero-visual" aria-hidden="true">
          {heroSong ? (
            <div className="hero-now">
              <div className="hero-now-head">
                <span className="badge badge-pink"><AudioLines size={12} /> {t('player.nowPlaying')}</span>
              </div>
              <div className="hero-art">
                <img src={heroSong.coverUrl} alt="" className={isHeroPlaying ? 'is-spinning' : ''} onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />
                <span className="hero-art-glow" />
              </div>
              <div className="hero-now-meta">
                <div className="hero-now-title truncate">{heroSong.title}</div>
                <div className="hero-now-artist truncate">{heroSong.artist?.name}</div>
              </div>
              {visualizerEnabled && motionLevel !== 'off' ? (
                <div className="hero-viz">
                  <VisualizerCanvas style="flow" playing={isHeroPlaying} height={84} variant="hero" />
                </div>
              ) : null}
              <div className="hero-eq-pills" aria-hidden="true">
                {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => <i key={i} style={{ animationDelay: `${i * 0.09}s` }} />)}
              </div>
            </div>
          ) : null}
        </div>
      </section>

      {/* ============================== FEATURE STRIP ============================== */}
      <section className="feature-strip" aria-label={t('home.exploreFeatures')}>
        <div className="feature-card glass">
          <span className="feature-ic"><AudioLines size={20} /></span>
          <div><div className="feature-title">{t('home.featureVisualizer')}</div><div className="feature-desc">{t('home.featureVisualizerDesc')}</div></div>
        </div>
        <div className="feature-card glass">
          <span className="feature-ic feature-ic-blue"><MicVocal size={20} /></span>
          <div><div className="feature-title">{t('home.featureLyrics')}</div><div className="feature-desc">{t('home.featureLyricsDesc')}</div></div>
        </div>
        <div className="feature-card glass">
          <span className="feature-ic feature-ic-pink"><ListMusic size={20} /></span>
          <div><div className="feature-title">{t('home.featurePlaylists')}</div><div className="feature-desc">{t('home.featurePlaylistsDesc')}</div></div>
        </div>
      </section>

      {/* ============================== RECENTLY PLAYED ============================== */}
      {recentlyPlayed.length > 0 ? (
        <section className="section" aria-labelledby="sec-recent">
          <SectionHead title={t('home.recentlyPlayed')} icon={Clock3} linkTo="/history" />
          <Carousel ariaLabel={t('home.recentlyPlayed')}>
            {recentlyPlayed.map((song, i) => (
              <SongCard key={`${song.id}-${song.playedAt || i}`} song={song} list={recentlyPlayed} listIndex={i} badge={t('home.recentlyPlayed').split(' ')[0]} />
            ))}
          </Carousel>
        </section>
      ) : null}

      {/* ============================== TRENDING ============================== */}
      <section className="section" aria-labelledby="sec-trending">
        <SectionHead title={t('home.trending')} sub={t('home.trendingSub')} icon={TrendingUp} linkTo="/discover" />
        <Carousel ariaLabel={t('home.trending')}>
          {trending.map((song, i) => (
            <SongCard key={song.id} song={song} list={trending} listIndex={i} />
          ))}
        </Carousel>
      </section>

      {/* ============================== TOP CHARTS + GENRES ============================== */}
      <div className="home-split">
        <section className="section home-charts" aria-labelledby="sec-charts">
          <SectionHead title={t('home.topCharts')} sub={t('home.topChartsSub')} icon={BarChart3} />
          <div className="chart-list glass">
            {topCharts.map((song, i) => (
              <SongRow key={song.id} song={song} index={i} list={topCharts} listIndex={i} showIndex showAlbum={false} showMore />
            ))}
          </div>
        </section>

        <section className="section home-genres" aria-labelledby="sec-genres">
          <SectionHead title={t('home.musicGenres')} icon={Layers} linkTo="/genres" />
          <div className="genre-grid">
            {genres.map((g) => (
              <Link
                key={g.id}
                to={`/genres/${g.slug}`}
                className="genre-tile"
                style={{ '--g-from': g.colorFrom, '--g-to': g.colorTo }}
              >
                <span className="genre-tile-glow" aria-hidden="true" />
                <span className="genre-tile-name">{localized(g, 'name', lang)}</span>
                <span className="genre-tile-count">{t('genres.songCount', { count: g.songCount })}</span>
              </Link>
            ))}
          </div>
        </section>
      </div>

      {/* ============================== NEW RELEASES ============================== */}
      {newReleases.length > 0 ? (
        <section className="section" aria-labelledby="sec-new">
          <SectionHead title={t('home.newReleases')} sub={t('home.newReleasesSub')} icon={Rocket} linkTo="/discover?sort=newest" />
          <Carousel ariaLabel={t('home.newReleases')}>
            {newReleases.map((song, i) => (
              <SongCard key={song.id} song={song} list={newReleases} listIndex={i} badge={t('common.new')} />
            ))}
          </Carousel>
        </section>
      ) : null}

      {/* ============================== RECOMMENDED ============================== */}
      {recommended.length > 0 ? (
        <section className="section" aria-labelledby="sec-reco">
          <SectionHead title={t('home.recommended')} sub={t('home.recommendedSub')} icon={Wand2} linkTo="/explore" />
          <Carousel ariaLabel={t('home.recommended')}>
            {recommended.map((song, i) => (
              <SongCard key={song.id} song={song} list={recommended} listIndex={i} />
            ))}
          </Carousel>
        </section>
      ) : null}

      {/* ============================== POPULAR ARTISTS ============================== */}
      {artists.length > 0 ? (
        <section className="section" aria-labelledby="sec-artists">
          <SectionHead title={t('home.popularArtists')} icon={MicVocal} linkTo="/explore" />
          <Carousel ariaLabel={t('home.popularArtists')}>
            {artists.map((a) => (
              <Link key={a.id} to={`/artists/${a.slug}`} className="artist-card glass">
                <span className="artist-card-art">
                  <img src={a.avatarUrl} alt={a.name} loading="lazy" width={180} height={180} onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />
                </span>
                <span className="artist-card-name truncate">{a.name}</span>
                <span className="artist-card-sub truncate">{formatCompact(a.totalPlays, locale)} {t('common.plays')}</span>
              </Link>
            ))}
          </Carousel>
        </section>
      ) : null}

      {/* ============================== FEATURED PLAYLISTS ============================== */}
      {featuredPlaylists.length > 0 ? (
        <section className="section" aria-labelledby="sec-playlists">
          <SectionHead title={t('home.featuredPlaylists')} icon={ListMusic} linkTo="/explore" />
          <div className="playlist-grid">
            {featuredPlaylists.map((p, i) => (
              <Link key={p.id} to={`/playlists/featured/${p.id}`} className="playlist-card glass">
                <span className="playlist-card-art" style={{ '--tilt': `${(i % 2 ? 1 : -1) * 3}deg` }}>
                  <img src={coverForPlaylist(p, data, i)} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />
                </span>
                <span className="grow">
                  <span className="playlist-card-name truncate">{p.name}</span>
                  <span className="playlist-card-sub truncate">{t('common.songs')}: {p.songCount} · {t('playlists.curated')}</span>
                </span>
                <span className="playlist-card-play" aria-hidden="true"><Play size={18} fill="currentColor" /></span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <div className="home-footer">
        <span className="brand-name">MUSIC<span>VERSE</span></span>
        <span className="muted small">{t('common.slogan')}</span>
      </div>
    </div>
  );
}

/** Pick a cover for a featured playlist: its own cover, else one of its songs. */
function coverForPlaylist(p, data, i) {
  if (p.coverUrl) return p.coverUrl;
  const pool = [...(data.newReleases || []), ...(data.trending || [])];
  const song = pool[(p.id * 3 + i) % Math.max(1, pool.length)];
  return song?.coverUrl || '';
}
