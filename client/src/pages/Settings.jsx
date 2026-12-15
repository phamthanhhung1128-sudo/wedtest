import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Palette, Languages, Volume2, AudioLines, Sparkles, Database, Info, Check, RotateCcw, Trash2, Download,
  Sun, Moon, Monitor, Gauge, Eye, EyeOff, Headphones, ShieldAlert, SearchX, FileJson,
} from 'lucide-react';
import { useI18n, LANGUAGES } from '../i18n/index.js';
import { api } from '../lib/api.js';
import { clearAppStorage, writeJSON } from '../lib/storage.js';
import { DEFAULT_SETTINGS, useSettings } from '../context/SettingsContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useLibrary } from '../context/LibraryContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Switch, ConfirmDialog, Spinner } from '../components/ui.jsx';

function SettingRow({ icon: Icon, title, desc, children, tone = '' }) {
  return (
    <div className="setting-row">
      <span className={`setting-ic ${tone}`} aria-hidden="true"><Icon size={19} /></span>
      <div className="grow">
        <div className="setting-title">{title}</div>
        {desc ? <div className="setting-desc">{desc}</div> : null}
      </div>
      <div className="setting-control">{children}</div>
    </div>
  );
}

export default function Settings() {
  const { t, lang, setLang } = useI18n();
  const { settings, update, reset, motionLevel, visualizerEnabled, system } = useSettings();
  const { isAuthenticated } = useAuth();
  const library = useLibrary();
  const toast = useToast();

  const [resetOpen, setResetOpen] = useState(false);
  const [clearLocalOpen, setClearLocalOpen] = useState(false);
  const [deleteDataOpen, setDeleteDataOpen] = useState(false);
  const [busy, setBusy] = useState(null);
  const [exporting, setExporting] = useState(false);

  const applyAndToast = (patch) => { update(patch); toast.success(t('settings.saved'), { duration: 1600 }); };

  const clearSearchHistory = () => {
    writeJSON('searchHistory', []);
    toast.success(t('settings.clearedSearchHistory'));
  };

  const exportData = async () => {
    setExporting(true);
    try {
      const data = await library.exportLibrary();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `musicverse-data-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      toast.success(t('settings.exported'));
    } catch (err) {
      toast.error(t('settings.exportFailed'));
    } finally {
      setExporting(false);
    }
  };

  const clearLocal = () => {
    const keep = ['settings', 'lang', 'playerState'];
    clearAppStorage(keep);
    library.reload?.();
    writeJSON('settings', settings);
    toast.success(t('settings.clearedLocalData'));
    setClearLocalOpen(false);
  };

  const deleteAccountData = async () => {
    if (!isAuthenticated) { toast.info(t('settings.loginRequired')); return; }
    setBusy('delete');
    try {
      await library.erasePersonalData();
      toast.success(t('settings.accountDataDeleted'));
      setDeleteDataOpen(false);
    } catch (err) {
      toast.apiError(err);
    } finally {
      setBusy(null);
    }
  };

  const systemNotes = [
    system.reducedMotion ? t('settings.reducedMotionNote') : null,
    system.lowBattery ? t('settings.batterySaverNote') : null,
    system.saveData ? t('settings.dataSaverNote') : null,
  ].filter(Boolean);

  return (
    <div className="page settings-page">
      <header className="page-hero compact">
        <div>
          <span className="hero-eyebrow"><Sparkles size={14} aria-hidden="true" /> {t('nav.settings')}</span>
          <h1 className="page-title">{t('settings.title')}</h1>
          <p className="page-subtitle">{t('settings.subtitle')}</p>
        </div>
      </header>

      <div className="settings-grid">
        <section className="panel glass">
          <h2 className="panel-title"><Palette size={18} aria-hidden="true" /> {t('settings.appearance')}</h2>

          <SettingRow icon={settings.theme === 'dark' ? Moon : Sun} title={t('settings.theme')} desc={t('settings.themeDesc')}>
            <div className="segmented" role="radiogroup" aria-label={t('settings.theme')}>
              <button type="button" role="radio" aria-checked={settings.theme === 'dark'} className={`segmented-btn ${settings.theme === 'dark' ? 'is-active' : ''}`} onClick={() => applyAndToast({ theme: 'dark' })}><Moon size={14} aria-hidden="true" /> {t('settings.dark')}</button>
              <button type="button" role="radio" aria-checked={settings.theme === 'light'} className={`segmented-btn ${settings.theme === 'light' ? 'is-active' : ''}`} onClick={() => applyAndToast({ theme: 'light' })}><Sun size={14} aria-hidden="true" /> {t('settings.light')}</button>
              <button type="button" role="radio" aria-checked={settings.theme === 'system'} className={`segmented-btn ${settings.theme === 'system' ? 'is-active' : ''}`} onClick={() => applyAndToast({ theme: 'system' })}><Monitor size={14} aria-hidden="true" /> {lang === 'vi' ? 'Hệ thống' : 'System'}</button>
            </div>
          </SettingRow>

          <SettingRow icon={Languages} title={t('settings.language')} desc={t('settings.languageDesc')}>
            <div className="segmented" role="radiogroup" aria-label={t('settings.language')}>
              {LANGUAGES.map((l) => (
                <button key={l.code} type="button" role="radio" aria-checked={lang === l.code} className={`segmented-btn ${lang === l.code ? 'is-active' : ''}`} onClick={() => { setLang(l.code); toast.success(t('settings.saved'), { duration: 1400 }); }}>
                  <span aria-hidden="true">{l.flag}</span> {l.label}
                </button>
              ))}
            </div>
          </SettingRow>

          <SettingRow icon={Sparkles} title={t('settings.effects')} desc={t('settings.effectsDesc')} tone="pink">
            <select className="select select-sm settings-select" value={settings.effects} onChange={(e) => applyAndToast({ effects: e.target.value })} aria-label={t('settings.effects')}>
              <option value="full">{t('settings.effectsFull')}</option>
              <option value="reduced">{t('settings.effectsReduced')}</option>
              <option value="off">{t('settings.effectsOff')}</option>
            </select>
          </SettingRow>
          <div className="setting-live-note">
            <span className="badge badge-muted">{motionLevel}</span>
            {systemNotes.map((n) => <span key={n} className="small muted">{n}</span>)}
          </div>
        </section>

        <section className="panel glass">
          <h2 className="panel-title"><Headphones size={18} aria-hidden="true" /> {t('settings.playback')}</h2>

          <SettingRow icon={Volume2} title={t('settings.defaultVolume')} desc={t('settings.defaultVolumeDesc')} tone="blue">
            <div className="volume-setting">
              <input
                type="range"
                className="range settings-range"
                min="0" max="1" step="0.05"
                value={settings.volume}
                onChange={(e) => update({ volume: Number(e.target.value) })}
                onPointerUp={(e) => update({ volume: Number(e.currentTarget.value) })}
                aria-label={t('settings.defaultVolume')}
                style={{ '--pct': `${Math.round(settings.volume * 100)}%` }}
              />
              <span className="volume-value">{Math.round(settings.volume * 100)}%</span>
            </div>
          </SettingRow>

          <SettingRow icon={Gauge} title={t('settings.audioQuality')} desc={t('settings.audioQualityDesc')} tone="blue">
            <select className="select select-sm settings-select" value={settings.quality} onChange={(e) => applyAndToast({ quality: e.target.value })} aria-label={t('settings.audioQuality')}>
              <option value="auto">{t('settings.qualityAuto')}</option>
              <option value="high">{t('settings.qualityHigh')}</option>
              <option value="saver">{t('settings.qualitySaver')}</option>
            </select>
          </SettingRow>
          <p className="setting-footnote muted small">{t(`settings.quality${settings.quality.charAt(0).toUpperCase()}${settings.quality.slice(1)}Desc`)}</p>

          <SettingRow icon={visualizerEnabled ? AudioLines : EyeOff} title={t('settings.visualizer')} desc={t('settings.visualizerDesc')} tone="pink">
            <Switch checked={settings.visualizer} onChange={(v) => applyAndToast({ visualizer: v })} label={t('settings.visualizer')} />
          </SettingRow>

          <SettingRow icon={Eye} title={t('settings.visualizerStyle')} desc={t('player.visualizerStyle')}>
            <div className="segmented" role="radiogroup" aria-label={t('settings.visualizerStyle')}>
              {['flow', 'pulse', 'react'].map((s) => (
                <button key={s} type="button" role="radio" aria-checked={settings.visualizerStyle === s} disabled={!settings.visualizer} className={`segmented-btn ${settings.visualizerStyle === s ? 'is-active' : ''}`} onClick={() => applyAndToast({ visualizerStyle: s })}>
                  {t(`player.style${s.charAt(0).toUpperCase()}${s.slice(1)}`)}
                </button>
              ))}
            </div>
          </SettingRow>
        </section>

        <section className="panel glass">
          <h2 className="panel-title"><Database size={18} aria-hidden="true" /> {t('settings.data')}</h2>

          <SettingRow icon={SearchX} title={t('settings.clearSearchHistory')} desc={t('settings.clearSearchHistoryDesc')}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={clearSearchHistory}><Trash2 size={14} aria-hidden="true" /> {t('settings.clearSearchHistory')}</button>
          </SettingRow>

          <SettingRow icon={FileJson} title={t('settings.exportData')} desc={t('settings.exportDataDesc')}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={exportData} disabled={exporting}>
              {exporting ? <Spinner size={14} /> : <Download size={14} aria-hidden="true" />} {t('settings.exportData')}
            </button>
          </SettingRow>

          <SettingRow icon={RotateCcw} title={t('settings.clearLocalData')} desc={t('settings.clearLocalDataDesc')}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setClearLocalOpen(true)}><Trash2 size={14} aria-hidden="true" /> {t('settings.clearLocalData')}</button>
          </SettingRow>

          <SettingRow icon={ShieldAlert} title={t('settings.deleteAccountData')} desc={t('settings.deleteAccountDataDesc')} tone="danger">
            <button type="button" className="btn btn-danger btn-sm" onClick={() => (isAuthenticated ? setDeleteDataOpen(true) : toast.info(t('settings.loginRequired')))}><Trash2 size={14} aria-hidden="true" /> {t('profile.deletePersonalData')}</button>
          </SettingRow>
        </section>

        <section className="panel glass">
          <h2 className="panel-title"><Info size={18} aria-hidden="true" /> {t('settings.about')}</h2>
          <div className="about-box">
            <div className="about-brand">
              <span className="brand-name">MUSIC<span>VERSE</span></span>
              <span className="about-version">{t('settings.version')}: 1.0.0</span>
            </div>
            <p className="field-hint">{t('settings.aboutDesc')}</p>
            <p className="field-hint">{t('common.slogan')}</p>
            <div className="row wrap">
              <span className="badge"><Check size={12} aria-hidden="true" /> React 19</span>
              <span className="badge badge-blue">Web Audio API</span>
              <span className="badge badge-pink">MySQL</span>
            </div>
            <div className="row wrap" style={{ marginTop: 6 }}>
              <Link to="/" className="btn btn-ghost btn-sm">{t('nav.home')}</Link>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setResetOpen(true)}><RotateCcw size={14} aria-hidden="true" /> {t('settings.resetDefaults')}</button>
            </div>
          </div>
        </section>
      </div>

      <ConfirmDialog
        open={resetOpen}
        title={t('settings.resetDefaults')}
        description={`${t('settings.resetDefaultsConfirm')} ${t('settings.resetDefaults')}?`}
        confirmLabel={t('settings.resetDefaults')}
        cancelLabel={t('common.cancel')}
        onCancel={() => setResetOpen(false)}
        onConfirm={() => { reset(); setResetOpen(false); toast.success(t('settings.resetDone')); }}
      />
      <ConfirmDialog
        open={clearLocalOpen}
        title={t('settings.clearLocalDataConfirm')}
        description={t('settings.clearLocalDataConfirmDesc')}
        confirmLabel={t('settings.clearLocalData')}
        cancelLabel={t('common.cancel')}
        danger
        onCancel={() => setClearLocalOpen(false)}
        onConfirm={clearLocal}
      />
      <ConfirmDialog
        open={deleteDataOpen}
        title={t('settings.deleteAccountDataConfirm')}
        description={t('settings.deleteAccountDataConfirmDesc')}
        confirmLabel={t('profile.deletePersonalData')}
        cancelLabel={t('common.cancel')}
        danger
        loading={busy === 'delete'}
        onCancel={() => setDeleteDataOpen(false)}
        onConfirm={deleteAccountData}
      />
    </div>
  );
}
