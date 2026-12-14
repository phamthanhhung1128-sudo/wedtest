import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Music2, Disc3, MicVocal, LayoutGrid, Users, ListMusic, PlayCircle, Heart, TrendingUp, Clock3, Activity, ArrowRight, RefreshCw,
} from 'lucide-react';
import { useI18n, localized } from '../../i18n/index.js';
import { api } from '../../lib/api.js';
import { formatCompact, formatNumber, relativeTimeDescriptor } from '../../lib/format.js';
import { ErrorState, LoadingState, Avatar } from '../../components/ui.jsx';
import { AdminPageHead } from '../../components/admin/AdminShared.jsx';

function Sparkline({ data, locale }) {
  const { t } = useI18n();
  const max = Math.max(1, ...data.map((d) => d.plays));
  if (!data.length) return <div className="admin-chart-empty muted small">{t('admin.dashboard.noPlaysYet')}</div>;
  return (
    <div className="admin-bars" role="img" aria-label={t('admin.dashboard.playsByDay')}>
      {data.map((d, i) => (
        <div key={`${d.day}-${i}`} className="admin-bar-col" title={`${d.day}: ${formatNumber(d.plays, locale)}`}>
          <span className="admin-bar" style={{ height: `${Math.max(4, (d.plays / max) * 100)}%` }} />
          <span className="admin-bar-label">{d.day.slice(5)}</span>
        </div>
      ))}
    </div>
  );
}

export default function AdminDashboard() {
  const { t, lang } = useI18n();
  const locale = lang === 'vi' ? 'vi-VN' : 'en-US';
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true); else { setLoading(true); setError(null); }
    try {
      const res = await api.adminStats();
      setData(res);
    } catch (err) {
      setError(err?.code || 'generic');
    } finally {
      setLoading(false); setRefreshing(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const totals = data?.totals || {};
  const cards = useMemo(() => [
    { label: t('admin.dashboard.totalSongs'), value: totals.songs, icon: Music2, tone: 'purple', to: 'songs' },
    { label: t('admin.dashboard.totalAlbums'), value: totals.albums, icon: Disc3, tone: 'blue', to: 'albums' },
    { label: t('admin.dashboard.totalArtists'), value: totals.artists, icon: MicVocal, tone: 'pink', to: 'artists' },
    { label: t('admin.dashboard.totalGenres'), value: totals.genres, icon: LayoutGrid, tone: 'green', to: 'genres' },
    { label: t('admin.dashboard.totalUsers'), value: totals.users, icon: Users, tone: 'blue', to: 'users' },
    { label: t('admin.dashboard.totalPlaylists'), value: totals.playlists, icon: ListMusic, tone: 'purple', to: 'playlists' },
    { label: t('admin.dashboard.totalPlays'), value: totals.total_plays, icon: PlayCircle, tone: 'pink', format: 'compact' },
    { label: t('admin.dashboard.favorites'), value: totals.favorites, icon: Heart, tone: 'green' },
  ], [totals, t]);

  const kpis = [
    { label: t('admin.dashboard.plays24h'), value: totals.plays_24h, icon: Clock3 },
    { label: t('admin.dashboard.plays7d'), value: totals.plays_7d, icon: TrendingUp },
    { label: t('admin.dashboard.newUsers7d'), value: totals.new_users_7d, icon: Users },
    { label: t('admin.dashboard.totalPlays'), value: totals.total_history_events, icon: Activity },
  ];

  if (loading && !data) return <LoadingState />;
  if (error && !data) return <ErrorState description={t(`errors.${error}`, { fallback: t('errors.generic') })} onRetry={() => load()} />;
  if (!data) return null;

  const maxGenrePlays = Math.max(1, ...(data.genres || []).map((g) => g.totalPlays || 0));

  return (
    <div className="admin-page">
      <AdminPageHead title={t('admin.nav.dashboard')} subtitle={t('admin.subtitle')}>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => load(true)} disabled={refreshing}>
          <RefreshCw size={14} className={refreshing ? 'spin' : ''} aria-hidden="true" /> {refreshing ? t('admin.common.loading') : t('common.retry')}
        </button>
      </AdminPageHead>

      <div className="admin-stat-grid">
        {cards.map(({ label, value, icon: Icon, tone, to, format }) => {
          const inner = (
            <>
              <span className={`admin-stat-ic tone-${tone}`}><Icon size={20} aria-hidden="true" /></span>
              <span className="admin-stat-value">{format === 'compact' ? formatCompact(value || 0, locale) : formatNumber(value || 0, locale)}</span>
              <span className="admin-stat-label">{label}</span>
            </>
          );
          return to ? <Link key={label} to={to} className="admin-stat glass">{inner}</Link> : <div key={label} className="admin-stat glass">{inner}</div>;
        })}
      </div>

      <div className="admin-kpi-row">
        {kpis.map(({ label, value, icon: Icon }) => (
          <div key={label} className="admin-kpi glass">
            <Icon size={17} aria-hidden="true" />
            <span className="admin-kpi-value">{formatNumber(value || 0, locale)}</span>
            <span className="admin-kpi-label">{label}</span>
          </div>
        ))}
      </div>

      <div className="admin-two-col">
        <section className="panel glass">
          <h2 className="panel-title"><TrendingUp size={18} aria-hidden="true" /> {t('admin.dashboard.topSongs')}</h2>
          {data.topSongs?.length ? (
            <ol className="admin-rank-list">
              {data.topSongs.map((s, i) => (
                <li key={s.id} className="admin-rank-item">
                  <span className="admin-rank-num">{i + 1}</span>
                  <img src={s.coverUrl} alt="" className="admin-rank-cover" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />
                  <span className="grow">
                    <span className="admin-rank-title truncate">{s.title}</span>
                    <span className="admin-rank-sub truncate">{s.artistName}</span>
                  </span>
                  <span className="admin-rank-metric"><PlayCircle size={13} aria-hidden="true" /> {formatCompact(s.plays, locale)}</span>
                </li>
              ))}
            </ol>
          ) : <p className="muted small">{t('admin.dashboard.noData')}</p>}
        </section>

        <section className="panel glass">
          <h2 className="panel-title"><Activity size={18} aria-hidden="true" /> {t('admin.dashboard.playsByDay')}</h2>
          <Sparkline data={data.playsByDay || []} locale={locale} />
          <h3 className="admin-subhead">{t('admin.dashboard.topArtists')}</h3>
          <ul className="admin-artist-list">
            {(data.topArtists || []).map((a) => (
              <li key={a.id} className="admin-artist-item">
                <Avatar src={a.avatarUrl} name={a.name} size={34} />
                <span className="grow">
                  <span className="admin-rank-title truncate">{a.name}</span>
                  <span className="admin-rank-sub">{a.songCount} {t('common.songs')}</span>
                </span>
                <span className="admin-rank-metric"><PlayCircle size={13} aria-hidden="true" /> {formatCompact(a.totalPlays, locale)}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="admin-two-col">
        <section className="panel glass">
          <h2 className="panel-title"><LayoutGrid size={18} aria-hidden="true" /> {t('admin.dashboard.genreBreakdown')}</h2>
          <div className="admin-genre-bars">
            {(data.genres || []).map((g) => (
              <div key={g.id} className="admin-genre-row">
                <span className="admin-genre-name truncate">{localized(g, 'name', lang)}</span>
                <span className="admin-genre-track">
                  <span className="admin-genre-fill" style={{ width: `${((g.totalPlays || 0) / maxGenrePlays) * 100}%`, background: `linear-gradient(90deg, ${g.colorFrom}, ${g.colorTo})` }} />
                </span>
                <span className="admin-genre-val">{formatCompact(g.totalPlays, locale)}</span>
                <span className="admin-genre-count muted">{g.songCount} {t('common.songs')}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="panel glass">
          <h2 className="panel-title"><Clock3 size={18} aria-hidden="true" /> {t('admin.dashboard.recentHistory')}</h2>
          {data.recentHistory?.length ? (
            <ul className="admin-history-list">
              {data.recentHistory.slice(0, 8).map((h) => {
                const rel = relativeTimeDescriptor(h.playedAt);
                return (
                  <li key={h.id} className="admin-history-item">
                    <img src={h.coverUrl} alt="" className="admin-rank-cover" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />
                    <span className="grow">
                      <span className="admin-rank-title truncate">{h.songTitle}</span>
                      <span className="admin-rank-sub truncate">{h.username}</span>
                    </span>
                    <span className="muted small">{t(rel.key, rel.vars)}</span>
                  </li>
                );
              })}
            </ul>
          ) : <p className="muted small">{t('admin.dashboard.noPlaysYet')}</p>}
        </section>
      </div>

      <section className="panel glass">
        <div className="row-between">
          <h2 className="panel-title"><Users size={18} aria-hidden="true" /> {t('admin.dashboard.recentUsers')}</h2>
          <Link to="users" className="section-link">{t('common.seeAll')} <ArrowRight size={15} aria-hidden="true" /></Link>
        </div>
        <div className="admin-user-chips">
          {(data.recentUsers || []).map((u) => (
            <div key={u.id} className="admin-user-chip">
              <Avatar src={u.avatarUrl} name={u.displayName || u.username} size={32} />
              <span className="grow">
                <span className="admin-rank-title truncate">{u.displayName || u.username}</span>
                <span className="admin-rank-sub truncate">@{u.username}</span>
              </span>
              <span className={`badge ${u.role === 'admin' ? '' : 'badge-muted'}`}>{u.role === 'admin' ? t('admin.users.roleAdmin') : t('admin.users.roleUser')}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
