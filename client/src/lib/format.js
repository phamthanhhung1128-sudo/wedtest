/** Format seconds -> `m:ss` or `h:mm:ss`. */
export function formatTime(totalSeconds) {
  const s = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  return `${m}:${String(sec).padStart(2, '0')}`;
}

/** Format an integer with locale-aware separators (e.g. 82,736,050). */
export function formatNumber(n, locale = 'vi-VN') {
  const num = Number(n) || 0;
  try {
    return new Intl.NumberFormat(locale).format(num);
  } catch {
    return String(num);
  }
}

/** Compact number: 12.5K / 1.2M (used for play counts). */
export function formatCompact(n, locale = 'vi-VN') {
  const num = Number(n) || 0;
  if (num < 1000) return String(num);
  try {
    return new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 }).format(num);
  } catch {
    return num >= 1e6 ? `${(num / 1e6).toFixed(1)}M` : `${(num / 1e3).toFixed(1)}K`;
  }
}

/** Format an ISO/SQL date -> localized short date. */
export function formatDate(value, locale = 'vi-VN', opts = { year: 'numeric', month: 'short', day: 'numeric' }) {
  if (!value) return '';
  const d = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)
    // MySQL DATETIME strings "YYYY-MM-DD HH:MM:SS" are UTC -> make them parseable
    ? new Date(value.includes('T') ? value : value.replace(' ', 'T') + (value.length <= 19 ? 'Z' : ''))
    : new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  try {
    return new Intl.DateTimeFormat(locale, opts).format(d);
  } catch {
    return d.toLocaleDateString();
  }
}

/** Relative time helper: returns a `t('time.xxx')`-ready descriptor. */
export function relativeTimeDescriptor(value) {
  const d = typeof value === 'string' && !value.includes('T')
    ? new Date(value.replace(' ', 'T') + 'Z')
    : new Date(value);
  const diff = Date.now() - d.getTime();
  if (Number.isNaN(diff)) return { key: 'time.justNow', vars: {} };
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return { key: 'time.justNow', vars: {} };
  if (mins < 60) return { key: 'time.minutesAgo', vars: { count: mins } };
  const hours = Math.floor(mins / 60);
  if (hours < 24) return { key: 'time.hoursAgo', vars: { count: hours } };
  const days = Math.floor(hours / 24);
  if (days === 1) return { key: 'time.yesterday', vars: {} };
  return { key: 'time.daysAgo', vars: { count: days } };
}
