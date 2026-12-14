/** Small response helpers so every payload has a predictable shape. */

export const ok = (res, data) => res.json(data);

export const created = (res, data) => res.status(201).json(data);

export const noContent = (res) => res.status(204).end();

/** Parse pagination query parameters with sane bounds. */
export function pagination(req, { defaultLimit = 24, maxLimit = 100 } = {}) {
  const page = Math.max(1, Number.parseInt(req.query.page ?? '1', 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, Number.parseInt(req.query.limit ?? String(defaultLimit), 10) || defaultLimit));
  return { page, limit, offset: (page - 1) * limit };
}

/** Build `{ items, page, limit, total, hasMore }`. */
export function paged(items, total, { page, limit }) {
  return { items, page, limit, total, hasMore: page * limit < total };
}

/** Normalise a slug: lowercase, ASCII dashes, max 120 chars. */
export function slugify(input) {
  return String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

/** Escape `%` and `_` for use inside a LIKE pattern. */
export function likePattern(term) {
  return `%${String(term || '').replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

export function toInt(value, fallback = null) {
  if (value === undefined || value === null || value === '') return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}

export function toFloat(value, fallback = null) {
  if (value === undefined || value === null || value === '') return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function toBool(value, fallback = false) {
  if (value === undefined || value === null || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
}

export function stripHtml(input) {
  return String(input ?? '').replace(/<[^>]*>/g, '').trim();
}
