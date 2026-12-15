import { query, queryOne } from '../db/pool.js';

/**
 * Canonical SELECT used by every endpoint that returns songs, so the client
 * always receives the same shape.
 */
export const SONG_SELECT = `
  SELECT s.id, s.slug, s.title, s.audio_url, s.cover_url, s.duration_sec, s.bpm, s.musical_key,
         s.language, s.release_date, s.plays, s.likes_count, s.is_featured, s.is_published,
         s.license_type, s.license_note, s.created_at,
         ar.id AS artist_id, ar.slug AS artist_slug, ar.name AS artist_name, ar.avatar_url AS artist_avatar,
         al.id AS album_id, al.slug AS album_slug, al.title AS album_title, al.cover_url AS album_cover,
         g.id AS genre_id, g.slug AS genre_slug, g.name_vi AS genre_name_vi, g.name_en AS genre_name_en,
         g.color_from AS genre_color_from, g.color_to AS genre_color_to
  FROM songs s
  JOIN artists ar ON ar.id = s.artist_id
  LEFT JOIN albums al ON al.id = s.album_id
  LEFT JOIN genres g ON g.id = s.genre_id
`;

/**
 * Song SELECT joined through `listening_history h` (keeps h.history_id,
 * h.played_at, h.ms_played, h.completed available on each row).
 */
export const HISTORY_SONG_SELECT = SONG_SELECT.replace(
  'FROM songs s',
  'FROM listening_history h JOIN songs s ON s.id = h.song_id',
);

export function mapSong(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    slug: row.slug,
    title: row.title,
    audioUrl: row.audio_url,
    coverUrl: row.cover_url || row.album_cover || null,
    durationSec: Number(row.duration_sec || 0),
    bpm: row.bpm === null ? null : Number(row.bpm),
    musicalKey: row.musical_key,
    language: row.language,
    releaseDate: row.release_date,
    plays: Number(row.plays || 0),
    likesCount: Number(row.likes_count || 0),
    isFeatured: Boolean(row.is_featured),
    isPublished: Boolean(row.is_published),
    licenseType: row.license_type,
    licenseNote: row.license_note,
    createdAt: row.created_at,
    artist: {
      id: Number(row.artist_id),
      slug: row.artist_slug,
      name: row.artist_name,
      avatarUrl: row.artist_avatar,
    },
    album: row.album_id
      ? { id: Number(row.album_id), slug: row.album_slug, title: row.album_title, coverUrl: row.album_cover }
      : null,
    genre: row.genre_id
      ? {
          id: Number(row.genre_id), slug: row.genre_slug,
          nameVi: row.genre_name_vi, nameEn: row.genre_name_en,
          colorFrom: row.genre_color_from, colorTo: row.genre_color_to,
        }
      : null,
  };
}

export function mapGenre(row) {
  return {
    id: Number(row.id),
    slug: row.slug,
    nameVi: row.name_vi,
    nameEn: row.name_en,
    descriptionVi: row.description_vi,
    descriptionEn: row.description_en,
    colorFrom: row.color_from,
    colorTo: row.color_to,
    icon: row.icon,
    sortOrder: Number(row.sort_order || 0),
  };
}

export function mapArtist(row) {
  return {
    id: Number(row.id),
    slug: row.slug,
    name: row.name,
    bioVi: row.bio_vi,
    bioEn: row.bio_en,
    avatarUrl: row.avatar_url,
    coverUrl: row.cover_url,
    isFeatured: Boolean(row.is_featured),
    ...(row.song_count !== undefined ? { songCount: Number(row.song_count || 0) } : {}),
    ...(row.total_plays !== undefined ? { totalPlays: Number(row.total_plays || 0) } : {}),
  };
}

export function mapAlbum(row) {
  return {
    id: Number(row.id),
    slug: row.slug,
    title: row.title,
    coverUrl: row.cover_url,
    releaseYear: row.release_year === null ? null : Number(row.release_year),
    albumType: row.album_type,
    artist: row.artist_id
      ? { id: Number(row.artist_id), slug: row.artist_slug, name: row.artist_name, avatarUrl: row.artist_avatar }
      : null,
    genre: row.genre_id
      ? { id: Number(row.genre_id), slug: row.genre_slug, nameVi: row.genre_name_vi, nameEn: row.genre_name_en }
      : null,
    ...(row.song_count !== undefined ? { songCount: Number(row.song_count || 0) } : {}),
  };
}

/**
 * Fetch songs with optional filters, ordering and pagination.
 * `where = ['s.is_published = 1']`, `params` must line up with placeholders.
 * NOTE: limit/offset are validated integers interpolated directly because
 * MySQL 5.7 prepared statements reject bound LIMIT placeholders in some cases.
 */
export async function listSongs({ where = [], params = [], orderBy = 's.plays DESC, s.id DESC', limit = 24, offset = 0 } = {}) {
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const safeOrder = /^[a-zA-Z0-9_.,() ]+$/.test(orderBy) ? orderBy : 's.id DESC';
  const lim = Math.max(0, Math.trunc(Number(limit) || 0));
  const off = Math.max(0, Math.trunc(Number(offset) || 0));
  const rows = await query(
    `${SONG_SELECT} ${clause} ORDER BY ${safeOrder} LIMIT ${lim} OFFSET ${off}`,
    params,
  );
  return rows.map(mapSong);
}

export async function countSongs({ where = [], params = [] } = {}) {
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  // The filters may reference `ar` (artist) / `al` (album) / `g` (genre),
  // so mirror listSongs' joins here as well.
  const row = await queryOne(
    `SELECT COUNT(*) AS n FROM songs s
     JOIN artists ar ON ar.id = s.artist_id
     LEFT JOIN albums al ON al.id = s.album_id
     LEFT JOIN genres g ON g.id = s.genre_id
     ${clause}`,
    params,
  );
  return Number(row?.n || 0);
}

export async function getSongById(id, { includeUnpublished = false } = {}) {
  const rows = await query(
    `${SONG_SELECT} WHERE s.id = ? ${includeUnpublished ? '' : 'AND s.is_published = 1'} LIMIT 1`,
    [id],
  );
  return rows.length ? mapSong(rows[0]) : null;
}

export async function getSongBySlug(slug, { includeUnpublished = false } = {}) {
  const rows = await query(
    `${SONG_SELECT} WHERE s.slug = ? ${includeUnpublished ? '' : 'AND s.is_published = 1'} LIMIT 1`,
    [slug],
  );
  return rows.length ? mapSong(rows[0]) : null;
}

/** Return songs together with their favorite state for the given user. */
export async function withFavoriteFlag(songs, userId) {
  if (!songs.length) return songs;
  if (!userId) return songs.map((s) => ({ ...s, isFavorite: false }));
  const ids = songs.map((s) => s.id);
  const placeholders = ids.map(() => '?').join(',');
  const rows = await query(`SELECT song_id FROM favorites WHERE user_id = ? AND song_id IN (${placeholders})`, [userId, ...ids]);
  const set = new Set(rows.map((r) => Number(r.song_id)));
  return songs.map((s) => ({ ...s, isFavorite: set.has(s.id) }));
}

/** Parse `[mm:ss.xx] text` lyrics into `{ time, text }` lines. */
export function parseLyrics(content) {
  const text = String(content || '').trim();
  if (!text) return { synced: false, lines: [] };
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const parsed = [];
  let syncedCount = 0;
  for (const line of lines) {
    const m = /^\[(\d{1,2}):(\d{2})(?:[.,](\d{1,3}))?\]\s*(.*)$/.exec(line);
    if (m) {
      syncedCount += 1;
      const ms = m[3] ? Number(m[3].padEnd(3, '0')) : 0;
      parsed.push({ time: Number(m[1]) * 60 + Number(m[2]) + ms / 1000, text: m[4] });
    } else {
      parsed.push({ time: null, text: line });
    }
  }
  return { synced: syncedCount === lines.length && lines.length > 0, lines: parsed };
}
