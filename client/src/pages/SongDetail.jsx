import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft, Play, Pause, Heart, Clock3, Activity, Gauge, Music2, KeyRound, Calendar, BadgeCheck, ListPlus, Share2,
  MicVocal, Disc3, LayoutGrid, ShieldCheck,
} from 'lucide-react';
import { useI18n, localized } from '../i18n/index.js';
import { api } from '../lib/api.js';
import { formatTime, formatCompact, formatDate } from '../lib/format.js';
import { usePlayer } from '../context/PlayerContext.jsx';
import { useLibrary } from '../context/LibraryContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { ErrorState, LoadingState } from '../components/ui.jsx';
import LyricsPanel from '../components/LyricsPanel.jsx';
import VisualizerCanvas from '../components/VisualizerCanvas.jsx';
import SongRow from '../components/SongRow.jsx';
import { useSettings } from '../context/SettingsContext.jsx';

/** Song detail: big cover, metadata, lyrics, visualizer, related tracks. */
export default function SongDetail() {
  const { slug } = useParams();
  const { t, lang } = useI18n();
  const locale = lang === 'vi' ? 'vi-VN' : 'en-US';
  const player = usePlayer();
  const library = useLibrary();
  const toast = useToast();
  const { visualizerEnabled, motionLevel } = useSettings();

  const [song, setSong] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [related, setRelated] = useState([]);
  const [activeTab, setActiveTab] = useState('lyrics');

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const res = await api.song(slug);
      setSong(res);
      if (res.genre?.slug) {
        api.songs({ genre: res.genre.slug, limit: 8, sort: 'trending' })
          .then((r) => setRelated((r.items || []).filter((s) => s.id !== res.id).slice(0, 6)))
          .catch(() => {});
      }
    } catch (err) {
      setError(err?.code || 'generic');
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => { load(); }, [load]);

  if (loading) return <div className="page"><LoadingState /></div>;
  if (error) {
    return (
      <div className="page">
        <ErrorState
          title={error === 'SONG_NOT_FOUND' ? t('errors.SONG_NOT_FOUND') : undefined}
          description={t(`errors.${error}`, { fallback: t('errors.generic') })}
          onRetry={load}
        />
      </div>
    );
  }
  if (!song) return null;

  const isCurrent = player.currentSong?.id === song.id;
  const isPlayingThis = isCurrent && player.isPlaying;
  const favorite = library.isFavorite(song.id);
  const genreName = song.genre ? localized(song.genre, 'name', lang) : '';
  const hasLyrics = Boolean((song.lyrics?.vi?.lines?.length) || (song.lyrics?.en?.lines?.length));

  const handlePlay = () => {
    if (isCurrent) { player.togglePlay(); return; }
    player.playQueue([song], 0, { type: 'song', name: song.title });
  };

  const toggleFav = async () => { try { await library.toggleFavorite(song); } catch { /* handled */ } };

  const share = async () => {
    const url = `${window.location.origin}/songs/${song.slug}`;
    try {
      if (navigator.share) { await navigator.share({ title: song.title, text: `${song.title} – ${song.artist?.name || ''}`, url }); return; }
      await navigator.clipboard.writeText(url);
      toast.success(t('notifications.copied'));
    } catch { /* user cancelled share */ }
  };

  const meta = [
    { icon: Clock3, label: t('common.duration'), value: formatTime(song.durationSec) },
    song.bpm ? { icon: Gauge, label: 'BPM', value: song.bpm } : null,
    song.musicalKey ? { icon: KeyRound, label: t('admin.songs.formKey'), value: song.musicalKey } : null,
    { icon: Activity, label: t('common.plays'), value: formatCompact(song.plays, locale) },
    song.releaseDate ? { icon: Calendar, label: t('admin.songs.formReleaseDate'), value: formatDate(song.releaseDate, locale) } : null,
  ].filter(Boolean);

  return (
    <div className="page song-detail">
      <Link to={song.genre?.slug ? `/genres/${song.genre.slug}` : '/discover'} className="back-link">
        <ArrowLeft size={16} aria-hidden="true" /> {genreName || t('nav.discover')}
      </Link>

      <header className="song-hero" style={song.genre ? { '--g-from': song.genre.colorFrom, '--g-to': song.genre.colorTo } : undefined}>
        <div className="song-hero-bg" aria-hidden="true">
          {song.coverUrl ? <img src={song.coverUrl} alt="" onError={(e) => { e.currentTarget.style.display = 'none'; }} /> : null}
          <div className="song-hero-veil" />
        </div>

        <div className="song-hero-art">
          <div className={`song-hero-art-img ${isPlayingThis ? 'is-playing' : ''}`}>
            <img src={song.coverUrl} alt={`${song.title} – ${song.artist?.name || ''}`} onError={(e) => { e.currentTarget.style.opacity = '0.12'; }} />
            <span className="song-hero-art-gloss" aria-hidden="true" />
          </div>
          {visualizerEnabled && motionLevel !== 'off' ? (
            <div className="song-hero-viz">
              <VisualizerCanvas playing={isPlayingThis} height={86} />
            </div>
          ) : null}
        </div>

        <div className="song-hero-info">
          <div className="row wrap">
            <span className="hero-eyebrow"><Music2 size={13} aria-hidden="true" /> {t('common.song')}</span>
            {song.isFeatured ? <span className="badge badge-pink"><BadgeCheck size={12} aria-hidden="true" /> {t('common.featured')}</span> : null}
            {song.licenseType ? <span className="badge badge-muted"><ShieldCheck size={12} aria-hidden="true" /> {song.licenseType}</span> : null}
          </div>
          <h1 className="page-title song-title">{song.title}</h1>
          <div className="song-byline">
            {song.artist?.slug ? <Link to={`/artists/${song.artist.slug}`} className="song-byline-link">{song.artist.name}</Link> : <span>{song.artist?.name}</span>}
            {song.album?.title ? <><span className="muted">·</span><Link to={`/albums/${song.album.slug}`} className="song-byline-link song-byline-album">{song.album.title}</Link></> : null}
          </div>
          <div className="song-tags">
            {song.genre ? <Link to={`/genres/${song.genre.slug}`} className="chip chip-xs" style={{ borderColor: `${song.genre.colorFrom}66`, color: song.genre.colorFrom }}>{genreName}</Link> : null}
            {song.language === 'instrumental' ? <span className="badge badge-muted">{t('lyrics.instrumental')}</span> : <span className="badge badge-blue">{song.language.toUpperCase()}</span>}
          </div>
          {meta.length ? (
            <dl className="song-meta">
              {meta.map(({ icon: Icon, label, value }) => (
                <div key={label}><dt><Icon size={13} aria-hidden="true" /> {label}</dt><dd>{value}</dd></div>
              ))}
            </dl>
          ) : null}
          <div className="detail-hero-actions">
            <button type="button" className={`btn btn-primary btn-lg ${isPlayingThis ? 'is-playing' : ''}`} onClick={handlePlay}>
              {isPlayingThis ? <Pause size={19} fill="currentColor" aria-hidden="true" /> : <Play size={19} fill="currentColor" aria-hidden="true" />}
              {isPlayingThis ? t('common.pause') : t('common.play')}
            </button>
            <button type="button" className={`btn btn-ghost ${favorite ? 'is-fav' : ''}`} onClick={toggleFav} aria-pressed={favorite}>
              <Heart size={17} fill={favorite ? 'currentColor' : 'none'} aria-hidden="true" /> {favorite ? t('common.unfavorite') : t('common.favorite')}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => { player.addToQueue(song); toast.success(t('player.addedToQueue')); }}>
              <ListPlus size={17} aria-hidden="true" /> {t('common.addToQueue')}
            </button>
            <button type="button" className="btn btn-ghost" onClick={share}><Share2 size={16} aria-hidden="true" /> {t('common.share')}</button>
          </div>
        </div>
      </header>

      <div className="song-body">
        <section className="panel glass song-lyrics-panel">
          <div className="tabs" role="tablist">
            <button type="button" role="tab" aria-selected={activeTab === 'lyrics'} className={`tab ${activeTab === 'lyrics' ? 'is-active' : ''}`} onClick={() => setActiveTab('lyrics')}>
              <MicVocal size={15} aria-hidden="true" /> {t('lyrics.title')}
            </button>
            <button type="button" role="tab" aria-selected={activeTab === 'info'} className={`tab ${activeTab === 'info' ? 'is-active' : ''}`} onClick={() => setActiveTab('info')}>
              <Disc3 size={15} aria-hidden="true" /> {t('common.viewDetails')}
            </button>
          </div>

          {activeTab === 'lyrics' ? (
            isCurrent ? (
              <LyricsPanel compact className="song-lyrics-embed" />
            ) : hasLyrics ? (
              <div className="song-lyrics-static">
                {song.lyrics[lang]?.lines?.length ? song.lyrics[lang].lines.map((l, i) => (
                  <p key={i} className="lyric-plain-line">{l.text || '♪'}</p>
                )) : (
                  (() => {
                    const other = lang === 'vi' ? 'en' : 'vi';
                    const otherLines = song.lyrics[other]?.lines || [];
                    if (!otherLines.length) return null;
                    return (
                      <>
                        <p className="lyrics-fallback-note" style={{ marginBottom: 10 }}>
                          {t('lyrics.fallbackNotice', { lang: lang === 'vi' ? 'Tiếng Việt' : 'English', fallback: other === 'vi' ? 'Tiếng Việt' : 'English' })}
                        </p>
                        {otherLines.map((l, i) => <p key={i} className="lyric-plain-line">{l.text || '♪'}</p>)}
                      </>
                    );
                  })()
                )}
                <p className="field-hint" style={{ marginTop: 14 }}>{t('common.play')} → {t('lyrics.synced')}</p>
              </div>
            ) : (
              <div className="lyrics-empty">
                <MicVocal size={26} aria-hidden="true" />
                <div className="lyrics-empty-title">{song.language === 'instrumental' ? t('lyrics.instrumental') : t('lyrics.unavailableTitle')}</div>
                <div className="muted small">{song.language === 'instrumental' ? t('lyrics.instrumentalHint') : t('lyrics.unavailableHintBoth')}</div>
              </div>
            )
          ) : (
            <div className="song-info-grid">
              <div><span className="muted small">{t('admin.songs.colArtist')}</span><Link to={song.artist?.slug ? `/artists/${song.artist.slug}` : '#'} className="song-info-link">{song.artist?.name}</Link></div>
              <div><span className="muted small">{t('admin.songs.colAlbum')}</span>{song.album?.slug ? <Link to={`/albums/${song.album.slug}`} className="song-info-link">{song.album.title}</Link> : <span>—</span>}</div>
              <div><span className="muted small">{t('admin.songs.formGenre')}</span>{song.genre ? <Link to={`/genres/${song.genre.slug}`} className="song-info-link"><LayoutGrid size={13} aria-hidden="true" /> {genreName}</Link> : <span>—</span>}</div>
              <div><span className="muted small">{t('admin.songs.formLicense')}</span><span>{song.licenseType || '—'}</span></div>
              {song.licenseNote ? <div className="song-info-wide"><span className="muted small">{t('admin.songs.formLicenseNote')}</span><span>{song.licenseNote}</span></div> : null}
            </div>
          )}
        </section>

        {related.length > 0 ? (
          <section className="panel glass song-related">
            <h2 className="panel-title"><Music2 size={18} aria-hidden="true" /> {t('home.recommended')}</h2>
            <div className="song-related-list">
              {related.map((s, i) => (
                <SongRow key={s.id} song={s} index={i} list={related} listIndex={i} showIndex={false} showAlbum={false} />
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}
