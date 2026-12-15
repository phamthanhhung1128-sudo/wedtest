import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { LayoutGrid, ArrowRight } from 'lucide-react';
import { useI18n, localized } from '../i18n/index.js';
import { api } from '../lib/api.js';
import { ErrorState, LoadingState, EmptyState } from '../components/ui.jsx';

/** All genres as colorful tiles. */
export default function Genres() {
  const { t, lang } = useI18n();
  const [items, setItems] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const res = await api.genres();
      setItems(res.items || []);
    } catch (err) {
      setError(err?.code || 'loadFailed');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="page genres-page">
      <header className="page-hero compact">
        <div>
          <span className="hero-eyebrow"><LayoutGrid size={14} aria-hidden="true" /> {t('nav.genres')}</span>
          <h1 className="page-title">{t('genres.title')}</h1>
          <p className="page-subtitle">{t('genres.subtitle')}</p>
        </div>
      </header>

      {loading ? <LoadingState /> : error ? <ErrorState description={t(`errors.${error}`, { fallback: t('errors.loadFailed') })} onRetry={load} /> : !items?.length ? (
        <EmptyState icon={LayoutGrid} title={t('genres.title')} description={t('admin.common.noItems')} />
      ) : (
        <div className="genre-grid genre-grid-lg">
          {items.map((g) => (
            <Link key={g.id} to={`/genres/${g.slug}`} className="genre-tile genre-tile-lg" style={{ '--g-from': g.colorFrom, '--g-to': g.colorTo }}>
              <span className="genre-tile-glow" aria-hidden="true" />
              <span className="genre-tile-name">{localized(g, 'name', lang)}</span>
              <span className="genre-tile-count">{t('genres.songCount', { count: g.songCount })}</span>
              <span className="genre-tile-arrow" aria-hidden="true"><ArrowRight size={17} /></span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
