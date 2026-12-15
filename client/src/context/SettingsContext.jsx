import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { readJSON, writeJSON } from '../lib/storage.js';

const SettingsContext = createContext(null);

export const DEFAULT_SETTINGS = {
  theme: 'dark',
  volume: 0.8,
  visualizer: true,
  visualizerStyle: 'flow',
  effects: 'full',
  quality: 'auto',
};

/** Normalise stored settings (guard against corrupted values). */
function sanitise(raw) {
  const s = { ...DEFAULT_SETTINGS, ...(raw && typeof raw === 'object' ? raw : {}) };
  if (!['dark', 'light', 'system'].includes(s.theme)) s.theme = 'dark';
  s.volume = Math.max(0, Math.min(1, Number(s.volume)));
  if (Number.isNaN(s.volume)) s.volume = 0.8;
  if (!['flow', 'pulse', 'react'].includes(s.visualizerStyle)) s.visualizerStyle = 'flow';
  if (!['full', 'reduced', 'off'].includes(s.effects)) s.effects = 'full';
  if (!['auto', 'high', 'saver'].includes(s.quality)) s.quality = 'auto';
  s.visualizer = Boolean(s.visualizer);
  return s;
}

export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(() => sanitise(readJSON('settings', null)));

  // system-level capability signals
  const [reducedMotion, setReducedMotion] = useState(false);
  const [saveData, setSaveData] = useState(false);
  const [lowBattery, setLowBattery] = useState(false);

  // Resolve system mode dynamically; keep the stored preference distinct from it.
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: light)');
    const apply = () => {
      const resolved = settings.theme === 'system' ? (mq?.matches ? 'light' : 'dark') : settings.theme;
      document.documentElement.dataset.theme = resolved;
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', resolved === 'light' ? '#f7f5f0' : '#151514');
    };
    apply();
    mq?.addEventListener?.('change', apply);
    return () => mq?.removeEventListener?.('change', apply);
  }, [settings.theme]);

  // persist
  useEffect(() => {
    writeJSON('settings', settings);
  }, [settings]);

  // matchMedia: prefers-reduced-motion
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return undefined;
    const apply = () => setReducedMotion(Boolean(mq.matches));
    apply();
    mq.addEventListener?.('change', apply);
    return () => mq.removeEventListener?.('change', apply);
  }, []);

  // Network Information API: saveData
  useEffect(() => {
    const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (!conn) return undefined;
    const apply = () => setSaveData(Boolean(conn.saveData));
    apply();
    conn.addEventListener?.('change', apply);
    return () => conn.removeEventListener?.('change', apply);
  }, []);

  // Battery Status API (when available): treat <=20% & unplugged as power-saving
  useEffect(() => {
    let battery = null;
    let cancelled = false;
    const apply = () => {
      if (!battery) return;
      setLowBattery(!battery.charging && battery.level <= 0.2);
    };
    if (navigator.getBattery) {
      navigator.getBattery().then((b) => {
        if (cancelled) return;
        battery = b;
        apply();
        b.addEventListener?.('levelchange', apply);
        b.addEventListener?.('chargingchange', apply);
      }).catch(() => { /* ignore */ });
    }
    return () => {
      cancelled = true;
      if (battery) {
        battery.removeEventListener?.('levelchange', apply);
        battery.removeEventListener?.('chargingchange', apply);
      }
    };
  }, []);

  const update = useCallback((patch) => {
    setSettings((prev) => sanitise({ ...prev, ...(typeof patch === 'function' ? patch(prev) : patch) }));
  }, []);

  const reset = useCallback(() => setSettings({ ...DEFAULT_SETTINGS }), []);

  /**
   * Effective motion level: the user's choice, further reduced by system signals.
   * - 'full'    → everything on
   * - 'reduced' → softer background animation, fewer particles
   * - 'off'     → no background animation
   */
  const motionLevel = useMemo(() => {
    let level = settings.effects;
    if ((reducedMotion || saveData || lowBattery) && level === 'full') level = 'reduced';
    if ((saveData || lowBattery) && level === 'reduced') level = 'off';
    return level;
  }, [settings.effects, reducedMotion, saveData, lowBattery]);

  /** Visualizer on/off as actually rendered (disabled entirely with reduced motion + save data). */
  const visualizerEnabled = settings.visualizer && !(reducedMotion && settings.effects === 'off');

  const value = useMemo(() => ({
    settings,
    update,
    reset,
    motionLevel,
    visualizerEnabled,
    system: { reducedMotion, saveData, lowBattery },
  }), [settings, update, reset, motionLevel, visualizerEnabled, reducedMotion, saveData, lowBattery]);

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used inside SettingsProvider');
  return ctx;
}
