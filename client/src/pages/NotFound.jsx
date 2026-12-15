import { Link } from 'react-router-dom';
import { Compass, House } from 'lucide-react';
import { useI18n } from '../i18n/index.js';

export default function NotFound() {
  const { t } = useI18n();
  return (
    <div className="page notfound-page">
      <div className="notfound-card glass">
        <div className="notfound-code gradient-text">404</div>
        <h1 className="page-title">{t('notFound.title')}</h1>
        <p className="page-subtitle">{t('notFound.subtitle')}</p>
        <div className="row wrap" style={{ justifyContent: 'center', marginTop: 8 }}>
          <Link to="/" className="btn btn-primary"><House size={17} aria-hidden="true" /> {t('nav.home')}</Link>
          <Link to="/discover" className="btn btn-ghost"><Compass size={17} aria-hidden="true" /> {t('nav.discover')}</Link>
        </div>
      </div>
    </div>
  );
}
