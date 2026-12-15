import { useSyncExternalStore, useCallback } from 'react';
import vi from './vi.js';
import en from './en.js';

export const LANGUAGES = [
  { code: 'vi', label: 'Tiếng Việt', short: 'VI', flag: '🇻🇳' },
  { code: 'en', label: 'English', short: 'EN', flag: '🇬🇧' },
];

const DICTS = { vi, en };
const STORAGE_KEY = 'mv.lang';

function readInitialLang() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && DICTS[saved]) return saved;
  } catch { /* storage unavailable */ }
  return 'vi'; // default: Tiếng Việt
}

let current = readInitialLang();
const listeners = new Set();

function emit() {
  for (const l of listeners) l();
}

export function getLang() {
  return current;
}

export function setLang(lang) {
  if (!DICTS[lang] || lang === current) return;
  current = lang;
  try { localStorage.setItem(STORAGE_KEY, lang); } catch { /* ignore */ }
  if (typeof document !== 'undefined') document.documentElement.lang = lang;
  emit();
}

export function subscribeLang(cb) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** Resolve a dotted key path in the given dictionary; returns undefined if missing. */
export function lookup(dict, key) {
  const parts = String(key).split('.');
  let node = dict;
  for (const p of parts) {
    if (node === null || node === undefined || typeof node !== 'object') return undefined;
    node = node[p];
  }
  return node;
}

/** Interpolate `{name}` placeholders. */
export function interpolate(template, vars) {
  if (!vars) return template;
  return String(template).replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : m));
}

/**
 * Translate a key with fallback: current language -> Vietnamese -> English -> key.
 */
export function translate(lang, key, vars) {
  const raw = lookup(DICTS[lang], key)
    ?? lookup(DICTS.vi, key)
    ?? lookup(DICTS.en, key)
    ?? key;
  const str = typeof raw === 'string' ? raw : String(raw);
  return interpolate(str, vars);
}

/** React hook: `const { t, lang, setLang } = useI18n()` */
export function useI18n() {
  const lang = useSyncExternalStore(subscribeLang, getLang, getLang);
  const t = useCallback((key, vars) => translate(lang, key, vars), [lang]);
  const change = useCallback((next) => setLang(next), []);
  const locale = lang === 'vi' ? 'vi-VN' : 'en-US';
  return { t, lang, setLang: change, locale };
}

/** Translate localized DB fields: pick `fieldVi` / `fieldEn` based on current language. */
export function localized(obj, base, lang) {
  if (!obj) return '';
  const suffix = lang === 'en' ? 'En' : 'Vi';
  return obj[`${base}${suffix}`] || obj[`${base}Vi`] || obj[`${base}En`] || '';
}

export { DICTS };
