import { Link } from 'react-router-dom';
import { Menu, Moon, Sun, Languages, LogIn, UserPlus, AudioLines } from 'lucide-react';
import { useI18n, LANGUAGES } from '../i18n/index.js';
import { useSettings } from '../context/SettingsContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { usePlayer } from '../context/PlayerContext.jsx';
import SearchBox from './SearchBox.jsx';
import NotificationCenter from './NotificationCenter.jsx';
import { Avatar } from './ui.jsx';

export default function Topbar({ onOpenMenu }) {
  const { t, lang, setLang } = useI18n();
  const { settings, update } = useSettings();
  const { user, isAuthenticated } = useAuth();
  const { currentSong, isPlaying, openFullscreen } = usePlayer();

  const toggleTheme = () => update({ theme: settings.theme === 'dark' ? 'light' : 'dark' });
  const nextLang = LANGUAGES.find((l) => l.code !== lang) || LANGUAGES[0];

  return (
    <header className="topbar">
      <button type="button" className="icon-btn topbar-menu-btn" onClick={onOpenMenu} aria-label={t('nav.menu')}>
        <Menu size={22} />
      </button>

      <div className="topbar-search">
        <SearchBox />
      </div>

      <div className="topbar-actions">
        {currentSong ? (
          <button
            type="button"
            className={`icon-btn topbar-viz-btn ${isPlaying ? 'is-live' : ''}`}
            onClick={openFullscreen}
            aria-label={t('topbar.openFullscreen')}
            title={t('player.fullscreen')}
          >
            <AudioLines size={19} />
          </button>
        ) : null}

        <button
          type="button"
          className="topbar-lang"
          onClick={() => setLang(nextLang.code)}
          aria-label={`${t('topbar.language')}: ${nextLang.label}`}
          title={`${t('topbar.language')} – ${nextLang.label}`}
        >
          <Languages size={16} aria-hidden="true" />
          <span className="topbar-lang-flag" aria-hidden="true">{nextLang.flag}</span>
          <span className="topbar-lang-code">{nextLang.short}</span>
        </button>

        <button
          type="button"
          className="icon-btn topbar-theme"
          onClick={toggleTheme}
          aria-label={t('topbar.theme')}
          title={t('topbar.theme')}
        >
          {settings.theme === 'dark' ? <Sun size={19} /> : <Moon size={19} />}
        </button>

        <NotificationCenter />

        {isAuthenticated ? (
          <Link to="/profile" className="topbar-user" aria-label={t('nav.profile')} title={user.displayName || user.username}>
            <Avatar src={user.avatarUrl} name={user.displayName || user.username} size={38} />
            <span className="topbar-user-status" aria-hidden="true" />
          </Link>
        ) : (
          <div className="topbar-auth">
            <Link to="/login" className="btn btn-ghost btn-sm topbar-login">
              <LogIn size={15} aria-hidden="true" /> <span>{t('common.login')}</span>
            </Link>
            <Link to="/register" className="btn btn-primary btn-sm topbar-register">
              <UserPlus size={15} aria-hidden="true" /> <span>{t('common.register')}</span>
            </Link>
          </div>
        )}
      </div>
    </header>
  );
}
