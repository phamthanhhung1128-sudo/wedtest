import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Telescope, Sparkles, Zap, Coffee, MoonStar, Disc3, UserRound, ListMusic, Play, ArrowRight } from 'lucide-react';
import { useI18n, localized } from '../i18n/index.js';
import { api } from '../lib/api.js';
import { usePlayer } from '../context/PlayerContext.jsx';
import { ErrorState, LoadingState } from '../components/ui.jsx';

const MOODS = [
  { key: 'moodFocus', desc: 'moodFocusDesc', icon: Sparkles, genres: ['ambient'], from: '#8b5cf6', to: '#38bdf8' },
  { key: 'moodEnergy', desc: 'moodEnergyDesc', icon: Zap, genres: ['edm', 'synthwave'], from: '#ec4899', to: '#f59e0b' },
  { key: 'moodChill', desc: 'moodChillDesc', icon: Coffee, genres: ['acoustic', 'dreampop'], from: '#10b981', to: '#38bdf8' },
  { key: 'moodNight', desc: 'moodNightDesc', icon: MoonStar, genres: ['lofi'], from: '#6366f1', to: '#a855f7' },
];

/** Explore: mood collections, albums, artists, featured playlists. */
export default function Explore() {
  const { t, lang } = useI18n();
  const player = usePlayer();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [moodSongs, setMoodSongs] = useState({});
  const [moodBusy, setMoodBusy] = useState(null);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const [albums, artists, playlists, genres] = await Promise.all([
        api.albums(), api.artists({ limit: 12 }), api.featuredPlaylists(), api.genres(),
      ]);
      setData({ albums: albums.items || [], artists: artists.items || [], playlists: playlists.items || [], genres: genres.items || [] });
    } catch (err) {
      setError(err?.code || 'loadFailed');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const playMood = async (mood) => {
    const cached = moodSongs[mood.key];
    let songs = cached;
    if (!songs) {
      setMoodBusy(mood.key);
      try {
        const results = await Promise.all(mood.genres.map((g) => api.songs({ genre: g, sort: 'trending', limit: 12 }).then((r) => r.items || []).catch(() => [])));
        const merged = results.flat().sort((a, b) => (b.plays || 0) - (a.plays || 0)).slice(0, 30);
        songs = merged;
        setMoodSongs((prev) => ({ ...prev, [mood.key]: merged }));
      } catch {
        songs = [];
      } finally {
        setMoodBusy(null);
      }
    }
    if (songs && songs.length) {
      const idx = Math.floor(Math.random() * Math.min(6, songs.length));
      player.playQueue(songs, idx);
    }
  };

  if (loading) return <div className="page"><LoadingState /></div>;
  if (error && !data) return <div className="page"><ErrorState description={t(`errors.${error}`, { fallback: t('errors.loadFailed') })} onRetry={load} /></div>;
  if (!data) return null;

  return (
    <div className="page explore">
      <header className="page-hero compact">
        <div>
          <span className="hero-eyebrow"><Telescope size={14} aria-hidden="true" /> {t('nav.explore')}</span>
          <h1 className="page-title">{t('explore.title')}</h1>
          <p className="page-subtitle">{t('explore.subtitle')}</p>
        </div>
      </header>

      <section className="section">
        <div className="section-head">
          <h2 className="section-title"><Sparkles size={20} className="title-ic" aria-hidden="true" /> {t('explore.moodsTitle')}</h2>
        </div>
        <div className="mood-grid">
          {MOODS.map((m) => {
            const Icon = m.icon;
            return (
              <button key={m.key} type="button" className="mood-card" style={{ '--m-from': m.from, '--m-to': m.to }} onClick={() => playMood(m)} disabled={moodBusy === m.key} aria-label={`${t(`explore.${m.key}`)} – ${t('common.playAll')}`}>
                <span className="mood-glow" aria-hidden="true" />
                <span className="mood-icon"><Icon size={24} aria-hidden="true" /></span>
                <span className="mood-text">
                  <span className="mood-title">{t(`explore.${m.key}`)}</span>
                  <span className="mood-desc">{t(`explore.${m.desc}`)}</span>
                </span>
                <span className="mood-play" aria-hidden="true"><Play size={18} fill="currentColor" /></span>
              </button>
            );
          })}
        </div>
      </section>

      {data.albums.length > 0 ? (
        <section className="section">
          <div className="section-head">
            <h2 className="section-title"><Disc3 size={20} className="title-ic" aria-hidden="true" /> {t('explore.albumsTitle')}</h2>
            <Link to="/discover" className="section-link">{t('common.seeAll')} <ArrowRight size={15} aria-hidden="true" /></Link>
          </div>
          <div className="result-grid albums-grid">
            {data.albums.map((a) => (
              <Link key={a.id} to={`/albums/${a.slug}`} className="album-card glass">
                <span className="album-card-art"><img src={a.coverUrl} alt={a.title} loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} /></span>
                <span className="album-card-name truncate">{a.title}</span>
                <span className="album-card-sub truncate">{a.artist?.name}{a.releaseYear ? ` · ${a.releaseYear}` : ''}</span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {data.playlists.length > 0 ? (
        <section className="section">
          <div className="section-head">
            <h2 className="section-title"><ListMusic size={20} className="title-ic" aria-hidden="true" /> {t('explore.playlistsTitle')}</h2>
          </div>
          <div className="playlist-grid">
            {data.playlists.map((p, i) => (
              <Link key={p.id} to={`/playlists/featured/${p.id}`} className="playlist-card glass">
                <span className="playlist-card-art" style={{ '--tilt': `${(i % 2 ? 1 : -1) * 3}deg` }}>
                  <img src={p.coverUrl || data.albums[i % Math.max(1, data.albums.length)]?.coverUrl || ''} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />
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

      {data.artists.length > 0 ? (
        <section className="section">
          <div className="section-head">
            <h2 className="section-title"><UserRound size={20} className="title-ic" aria-hidden="true" /> {t('explore.artistsTitle')}</h2>
          </div>
          <div className="result-grid artists-grid">
            {data.artists.map((a) => (
              <Link key={a.id} to={`/artists/${a.slug}`} className="artist-card glass">
                <span className="artist-card-art"><img src={a.avatarUrl} alt={a.name} loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} /></span>
                <span className="artist-card-name truncate">{a.name}</span>
                <span className="artist-card-sub truncate">{a.genre ? localized(a.genre, 'name', lang) : t('common.artists')}</span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
