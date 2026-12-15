import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';
import { asyncHandler, badRequest, conflict, notFound } from '../http/errors.js';
import { query, queryOne, withTransaction } from '../db/pool.js';
import { pagination, paged, slugify, toInt, toBool, likePattern } from '../http/respond.js';
import { requireAdmin } from '../auth/middleware.js';
import { config } from '../config.js';
import {
  getSongById, listSongs, mapAlbum, mapArtist, mapGenre, countSongs,
} from '../services/song-service.js';

export const adminRouter = Router();
adminRouter.use(requireAdmin);

// ---------------------------------------------------------------------------
// Uploads (images + audio)
// ---------------------------------------------------------------------------
fs.mkdirSync(config.uploads.audioDir, { recursive: true });
fs.mkdirSync(config.uploads.imageDir, { recursive: true });

const AUDIO_MIME = new Set(['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/ogg', 'audio/mp4', 'audio/aac', 'audio/flac', 'audio/webm']);
const IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);
const AUDIO_EXT = new Set(['.mp3', '.wav', '.ogg', '.m4a', '.aac', '.flac', '.opus']);
const IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif']);

function makeStorage(kind) {
  return multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, kind === 'audio' ? config.uploads.audioDir : config.uploads.imageDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const name = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
      cb(null, name);
    },
  });
}

function makeUploader(kind) {
  const allowedMime = kind === 'audio' ? AUDIO_MIME : IMAGE_MIME;
  const allowedExt = kind === 'audio' ? AUDIO_EXT : IMAGE_EXT;
  return multer({
    storage: makeStorage(kind),
    limits: { fileSize: config.uploads.maxBytes, files: 1 },
    fileFilter: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      if (allowedMime.has(file.mimetype) && allowedExt.has(ext)) return cb(null, true);
      return cb(badRequest('UNSUPPORTED_FILE_TYPE', `Unsupported ${kind} file type: ${file.mimetype || ext}`));
    },
  });
}

const uploadImage = makeUploader('image');
const uploadAudio = makeUploader('audio');

adminRouter.post('/upload/image', (req, res, next) => {
  uploadImage.single('file')(req, res, (err) => {
    if (err) return next(err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE' ? badRequest('FILE_TOO_LARGE', 'Image file is too large') : err);
    if (!req.file) return next(badRequest('NO_FILE', 'No image file was uploaded'));
    return res.status(201).json({ url: `/uploads/images/${req.file.filename}`, size: req.file.size });
  });
});

adminRouter.post('/upload/audio', (req, res, next) => {
  uploadAudio.single('file')(req, res, (err) => {
    if (err) return next(err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE' ? badRequest('FILE_TOO_LARGE', 'Audio file is too large') : err);
    if (!req.file) return next(badRequest('NO_FILE', 'No audio file was uploaded'));
    return res.status(201).json({ url: `/uploads/audio/${req.file.filename}`, size: req.file.size, originalName: req.file.originalname });
  });
});

function safeUnlink(url) {
  // Only allow deleting files inside our own uploads directory.
  if (!url || typeof url !== 'string' || !url.startsWith('/uploads/')) return;
  const rel = url.replace(/^\/uploads\//, '');
  const full = path.resolve(config.uploads.dir, rel);
  if (!full.startsWith(path.resolve(config.uploads.dir) + path.sep)) return;
  fs.promises.unlink(full).catch(() => {});
}

// ---------------------------------------------------------------------------
// Dashboard stats
// ---------------------------------------------------------------------------
adminRouter.get('/stats', asyncHandler(async (_req, res) => {
  const [
    totals, topSongs, topArtists, genreBreakdown, playsByDay, recentUsers, recentHistory,
  ] = await Promise.all([
    queryOne(
      `SELECT (SELECT COUNT(*) FROM songs) AS songs, (SELECT COUNT(*) FROM albums) AS albums,
              (SELECT COUNT(*) FROM artists) AS artists, (SELECT COUNT(*) FROM genres) AS genres,
              (SELECT COUNT(*) FROM users) AS users, (SELECT COUNT(*) FROM playlists) AS playlists,
              (SELECT COUNT(*) FROM playlists WHERE is_featured = 1) AS featured_playlists,
              (SELECT COALESCE(SUM(plays), 0) FROM songs) AS total_plays,
              (SELECT COUNT(*) FROM listening_history) AS total_history_events,
              (SELECT COUNT(*) FROM listening_history WHERE played_at >= (NOW() - INTERVAL 1 DAY)) AS plays_24h,
              (SELECT COUNT(*) FROM listening_history WHERE played_at >= (NOW() - INTERVAL 7 DAY)) AS plays_7d,
              (SELECT COUNT(*) FROM favorites) AS favorites,
              (SELECT COUNT(*) FROM users WHERE created_at >= (NOW() - INTERVAL 7 DAY)) AS new_users_7d`,
    ),
    query(
      `SELECT s.id, s.title, s.slug, s.plays, s.likes_count, s.cover_url, s.duration_sec, ar.name AS artist_name
       FROM songs s JOIN artists ar ON ar.id = s.artist_id ORDER BY s.plays DESC LIMIT 8`,
    ),
    query(
      `SELECT ar.id, ar.name, ar.slug, ar.avatar_url, COALESCE(SUM(s.plays), 0) AS total_plays, COUNT(s.id) AS song_count
       FROM artists ar LEFT JOIN songs s ON s.artist_id = ar.id GROUP BY ar.id ORDER BY total_plays DESC LIMIT 6`,
    ),
    query(
      `SELECT g.id, g.slug, g.name_vi, g.name_en, g.color_from, g.color_to, COUNT(s.id) AS song_count, COALESCE(SUM(s.plays), 0) AS total_plays
       FROM genres g LEFT JOIN songs s ON s.genre_id = g.id GROUP BY g.id ORDER BY total_plays DESC`,
    ),
    query(
      `SELECT DATE(played_at) AS day, COUNT(*) AS plays FROM listening_history
       WHERE played_at >= (NOW() - INTERVAL 14 DAY) GROUP BY DATE(played_at) ORDER BY day ASC`,
    ),
    query('SELECT id, username, email, display_name, avatar_url, role, is_active, created_at FROM users ORDER BY created_at DESC LIMIT 8'),
    query(
      `SELECT h.id, h.played_at, h.user_id, COALESCE(u.username, 'Guest') AS username, s.title AS song_title, s.cover_url
       FROM listening_history h JOIN songs s ON s.id = h.song_id LEFT JOIN users u ON u.id = h.user_id
       ORDER BY h.played_at DESC, h.id DESC LIMIT 12`,
    ),
  ]);
  res.json({
    totals: Object.fromEntries(Object.entries(totals).map(([k, v]) => [k, Number(v || 0)])),
    topSongs: topSongs.map((s) => ({
      id: Number(s.id), title: s.title, slug: s.slug, plays: Number(s.plays), likes: Number(s.likes_count),
      coverUrl: s.cover_url, durationSec: Number(s.duration_sec), artistName: s.artist_name,
    })),
    topArtists: topArtists.map((a) => ({
      id: Number(a.id), name: a.name, slug: a.slug, avatarUrl: a.avatar_url,
      totalPlays: Number(a.total_plays), songCount: Number(a.song_count),
    })),
    genres: genreBreakdown.map((g) => ({
      id: Number(g.id), slug: g.slug, nameVi: g.name_vi, nameEn: g.name_en,
      colorFrom: g.color_from, colorTo: g.color_to, songCount: Number(g.song_count), totalPlays: Number(g.total_plays),
    })),
    playsByDay: playsByDay.map((r) => ({ day: String(r.day).slice(0, 10), plays: Number(r.plays) })),
    recentUsers: recentUsers.map((u) => ({
      id: Number(u.id), username: u.username, email: u.email, displayName: u.display_name,
      avatarUrl: u.avatar_url, role: u.role, isActive: Boolean(u.is_active), createdAt: u.created_at,
    })),
    recentHistory: recentHistory.map((h) => ({
      id: Number(h.id), playedAt: h.played_at, userId: h.user_id === null ? null : Number(h.user_id),
      username: h.username, songTitle: h.song_title, coverUrl: h.cover_url,
    })),
  });
}));

// ---------------------------------------------------------------------------
// Songs CRUD
// ---------------------------------------------------------------------------
function parseSongPayload(body, { partial = false } = {}) {
  const out = {};
  const has = (k) => body[k] !== undefined;
  if (has('title') || !partial) {
    out.title = String(body.title || '').trim().slice(0, 160);
    if (!out.title) throw badRequest('TITLE_REQUIRED', 'Song title is required');
  }
  if (has('slug') || !partial) {
    out.slug = slugify(body.slug || body.title || '');
    if (!out.slug) out.slug = `track-${Date.now()}`;
  }
  if (has('artistId')) out.artistId = toInt(body.artistId);
  if (has('albumId')) out.albumId = toInt(body.albumId, null);
  if (has('genreId')) out.genreId = toInt(body.genreId, null);
  if (has('audioUrl') || !partial) {
    out.audioUrl = String(body.audioUrl || '').trim().slice(0, 500);
    if (!out.audioUrl) throw badRequest('AUDIO_REQUIRED', 'An audio file (audioUrl) is required');
    if (!/^(\/uploads\/|\/audio\/|https?:\/\/)/.test(out.audioUrl)) throw badRequest('INVALID_AUDIO_URL', 'audioUrl must be an uploaded file or a valid URL');
  }
  if (has('coverUrl')) {
    const c = body.coverUrl ? String(body.coverUrl).trim().slice(0, 500) : null;
    if (c && !/^(\/uploads\/|\/covers\/|https?:\/\/)/.test(c)) throw badRequest('INVALID_COVER_URL', 'coverUrl must be an uploaded file or a valid URL');
    out.coverUrl = c;
  }
  if (has('durationSec')) out.durationSec = Math.max(0, toInt(body.durationSec, 0));
  if (has('bpm')) out.bpm = body.bpm === null || body.bpm === '' ? null : Math.max(0, toInt(body.bpm, null));
  if (has('musicalKey')) out.musicalKey = body.musicalKey ? String(body.musicalKey).trim().slice(0, 16) : null;
  if (has('language')) {
    const lang = String(body.language || 'instrumental');
    if (!['vi', 'en', 'instrumental'].includes(lang)) throw badRequest('INVALID_LANGUAGE', 'language must be vi, en or instrumental');
    out.language = lang;
  }
  if (has('releaseDate')) out.releaseDate = body.releaseDate ? String(body.releaseDate).slice(0, 10) : null;
  if (has('isFeatured')) out.isFeatured = toBool(body.isFeatured) ? 1 : 0;
  if (has('isPublished')) out.isPublished = toBool(body.isPublished, true) ? 1 : 0;
  if (has('licenseType')) out.licenseType = String(body.licenseType || 'original').trim().slice(0, 60);
  if (has('licenseNote')) out.licenseNote = body.licenseNote ? String(body.licenseNote).trim().slice(0, 255) : null;
  if (partial && !Object.keys(out).length) throw badRequest('NOTHING_TO_UPDATE', 'No updatable fields were provided');
  return out;
}

const SONG_COLUMNS = {
  slug: 'slug', title: 'title', artistId: 'artist_id', albumId: 'album_id', genreId: 'genre_id',
  audioUrl: 'audio_url', coverUrl: 'cover_url', durationSec: 'duration_sec', bpm: 'bpm', musicalKey: 'musical_key',
  language: 'language', releaseDate: 'release_date', isFeatured: 'is_featured', isPublished: 'is_published',
  licenseType: 'license_type', licenseNote: 'license_note',
};

adminRouter.get('/songs', asyncHandler(async (req, res) => {
  const { page, limit, offset } = pagination(req, { defaultLimit: 20, maxLimit: 100 });
  const where = [];
  const params = [];
  if (req.query.q) {
    const like = likePattern(String(req.query.q).trim());
    where.push('(s.title LIKE ? OR ar.name LIKE ? OR s.slug LIKE ?)');
    params.push(like, like, like);
  }
  if (req.query.genreId) { where.push('s.genre_id = ?'); params.push(Number(req.query.genreId)); }
  if (req.query.artistId) { where.push('s.artist_id = ?'); params.push(Number(req.query.artistId)); }
  if (req.query.published === '0') where.push('s.is_published = 0');
  if (req.query.published === '1') where.push('s.is_published = 1');
  const [items, total] = await Promise.all([
    listSongs({ where, params, orderBy: 's.created_at DESC, s.id DESC', limit, offset }),
    countSongs({ where, params }),
  ]);
  res.json(paged(items, total, { page, limit }));
}));

adminRouter.post('/songs', asyncHandler(async (req, res) => {
  const p = parseSongPayload(req.body);
  if (!p.artistId) throw badRequest('ARTIST_REQUIRED', 'artistId is required');
  const artist = await queryOne('SELECT id FROM artists WHERE id = ?', [p.artistId]);
  if (!artist) throw badRequest('ARTIST_NOT_FOUND', 'Artist does not exist');
  // auto-duration if omitted: leave 0 (client can edit)
  const row = { ...p };
  const cols = Object.keys(row).filter((k) => SONG_COLUMNS[k]);
  const vals = cols.map((k) => row[k]);
  const result = await query(
    `INSERT INTO songs (${cols.map((k) => SONG_COLUMNS[k]).join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
    vals,
  );
  const song = await getSongById(Number(result.insertId), { includeUnpublished: true });
  res.status(201).json({ song });
}));

adminRouter.get('/songs/:id', asyncHandler(async (req, res) => {
  const song = await getSongById(Number(req.params.id), { includeUnpublished: true });
  if (!song) throw notFound('SONG_NOT_FOUND', 'Song not found');
  const lyricsRows = await query('SELECT language, content FROM song_lyrics WHERE song_id = ?', [song.id]);
  const lyrics = {};
  for (const l of lyricsRows) lyrics[l.language] = l.content;
  res.json({ song: { ...song, lyrics } });
}));

adminRouter.patch('/songs/:id', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const existing = await getSongById(id, { includeUnpublished: true });
  if (!existing) throw notFound('SONG_NOT_FOUND', 'Song not found');
  const p = parseSongPayload(req.body, { partial: true });
  const cols = Object.keys(p).filter((k) => SONG_COLUMNS[k]);
  if (cols.length) {
    await query(`UPDATE songs SET ${cols.map((k) => `${SONG_COLUMNS[k]} = ?`).join(', ')} WHERE id = ?`, [...cols.map((k) => p[k]), id]);
  }
  const song = await getSongById(id, { includeUnpublished: true });
  res.json({ song });
}));

adminRouter.delete('/songs/:id', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const existing = await getSongById(id, { includeUnpublished: true });
  if (!existing) throw notFound('SONG_NOT_FOUND', 'Song not found');
  await query('DELETE FROM songs WHERE id = ?', [id]);
  // Clean up files that were uploaded for this song.
  safeUnlink(existing.audioUrl);
  if (existing.coverUrl && existing.coverUrl.startsWith('/uploads/')) safeUnlink(existing.coverUrl);
  res.json({ ok: true });
}));

// PUT /api/admin/songs/:id/lyrics  { vi: "...", en: "..." }
adminRouter.put('/songs/:id/lyrics', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const existing = await getSongById(id, { includeUnpublished: true });
  if (!existing) throw notFound('SONG_NOT_FOUND', 'Song not found');
  const { vi, en } = req.body || {};
  for (const lang of ['vi', 'en']) {
    const content = lang === 'vi' ? vi : en;
    if (content === undefined) continue;
    const text = String(content || '').trim().slice(0, 60000);
    if (!text) {
      await query('DELETE FROM song_lyrics WHERE song_id = ? AND language = ?', [id, lang]);
    } else {
      await query(
        `INSERT INTO song_lyrics (song_id, language, content, source) VALUES (?,?,?,?)
         ON DUPLICATE KEY UPDATE content = VALUES(content)`,
        [id, lang, text, 'original'],
      );
    }
  }
  const rows = await query('SELECT language, content FROM song_lyrics WHERE song_id = ?', [id]);
  res.json({ lyrics: Object.fromEntries(rows.map((r) => [r.language, r.content])) });
}));

// ---------------------------------------------------------------------------
// Genres CRUD
// ---------------------------------------------------------------------------
adminRouter.get('/genres', asyncHandler(async (_req, res) => {
  const rows = await query(
    `SELECT g.*, (SELECT COUNT(*) FROM songs s WHERE s.genre_id = g.id) AS song_count FROM genres g ORDER BY g.sort_order ASC, g.id ASC`,
  );
  res.json({ items: rows.map((g) => ({ ...mapGenre(g), songCount: Number(g.song_count || 0) })) });
}));

function parseGenrePayload(body, partial = false) {
  const out = {};
  const has = (k) => body[k] !== undefined;
  if (has('nameVi') || has('nameEn') || !partial) {
    const nameVi = String(body.nameVi || body.nameEn || '').trim().slice(0, 100);
    const nameEn = String(body.nameEn || body.nameVi || '').trim().slice(0, 100);
    if (!nameVi) throw badRequest('GENRE_NAME_REQUIRED', 'Genre name is required');
    out.name_vi = nameVi; out.name_en = nameEn;
    out.slug = slugify(body.slug || nameEn || nameVi);
    if (!out.slug) out.slug = `genre-${Date.now()}`;
  }
  if (has('descriptionVi')) out.description_vi = body.descriptionVi ? String(body.descriptionVi).trim().slice(0, 255) : null;
  if (has('descriptionEn')) out.description_en = body.descriptionEn ? String(body.descriptionEn).trim().slice(0, 255) : null;
  if (has('colorFrom')) {
    if (!/^#[0-9a-fA-F]{6}$/.test(body.colorFrom)) throw badRequest('INVALID_COLOR', 'colorFrom must be a hex color like #8B5CF6');
    out.color_from = body.colorFrom;
  }
  if (has('colorTo')) {
    if (!/^#[0-9a-fA-F]{6}$/.test(body.colorTo)) throw badRequest('INVALID_COLOR', 'colorTo must be a hex color like #38BDF8');
    out.color_to = body.colorTo;
  }
  if (has('icon')) out.icon = String(body.icon || 'Music').trim().slice(0, 40);
  if (has('sortOrder')) out.sort_order = toInt(body.sortOrder, 0);
  return out;
}

adminRouter.post('/genres', asyncHandler(async (req, res) => {
  const p = parseGenrePayload(req.body);
  const cols = Object.keys(p);
  const result = await query(`INSERT INTO genres (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, cols.map((c) => p[c]));
  const g = await queryOne('SELECT * FROM genres WHERE id = ?', [result.insertId]);
  res.status(201).json({ genre: mapGenre(g) });
}));

adminRouter.patch('/genres/:id', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const existing = await queryOne('SELECT id FROM genres WHERE id = ?', [id]);
  if (!existing) throw notFound('GENRE_NOT_FOUND', 'Genre not found');
  const p = parseGenrePayload(req.body, true);
  const cols = Object.keys(p);
  if (cols.length) await query(`UPDATE genres SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`, [...cols.map((c) => p[c]), id]);
  const g = await queryOne('SELECT * FROM genres WHERE id = ?', [id]);
  res.json({ genre: mapGenre(g) });
}));

adminRouter.delete('/genres/:id', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const existing = await queryOne('SELECT id FROM genres WHERE id = ?', [id]);
  if (!existing) throw notFound('GENRE_NOT_FOUND', 'Genre not found');
  await query('DELETE FROM genres WHERE id = ?', [id]);
  res.json({ ok: true });
}));

// ---------------------------------------------------------------------------
// Artists CRUD
// ---------------------------------------------------------------------------
const ARTIST_SELECT = `SELECT ar.*, (SELECT COUNT(*) FROM songs s WHERE s.artist_id = ar.id) AS song_count,
                              (SELECT COALESCE(SUM(s.plays), 0) FROM songs s WHERE s.artist_id = ar.id) AS total_plays
                       FROM artists ar`;

adminRouter.get('/artists', asyncHandler(async (_req, res) => {
  const rows = await query(`${ARTIST_SELECT} ORDER BY ar.is_featured DESC, ar.name ASC`);
  res.json({ items: rows.map(mapArtist) });
}));

function parseArtistPayload(body, partial = false) {
  const out = {};
  const has = (k) => body[k] !== undefined;
  if (has('name') || !partial) {
    out.name = String(body.name || '').trim().slice(0, 120);
    if (!out.name) throw badRequest('ARTIST_NAME_REQUIRED', 'Artist name is required');
    out.slug = slugify(body.slug || out.name);
    if (!out.slug) out.slug = `artist-${Date.now()}`;
  }
  if (has('bioVi')) out.bio_vi = body.bioVi ? String(body.bioVi).trim().slice(0, 5000) : null;
  if (has('bioEn')) out.bio_en = body.bioEn ? String(body.bioEn).trim().slice(0, 5000) : null;
  if (has('avatarUrl')) {
    const v = body.avatarUrl ? String(body.avatarUrl).trim().slice(0, 500) : null;
    if (v && !/^(\/uploads\/|\/avatars\/|https?:\/\/)/.test(v)) throw badRequest('INVALID_AVATAR', 'Invalid avatar URL');
    out.avatar_url = v;
  }
  if (has('coverUrl')) {
    const v = body.coverUrl ? String(body.coverUrl).trim().slice(0, 500) : null;
    if (v && !/^(\/uploads\/|\/covers\/|https?:\/\/)/.test(v)) throw badRequest('INVALID_COVER', 'Invalid cover URL');
    out.cover_url = v;
  }
  if (has('isFeatured')) out.is_featured = toBool(body.isFeatured) ? 1 : 0;
  return out;
}

adminRouter.post('/artists', asyncHandler(async (req, res) => {
  const p = parseArtistPayload(req.body);
  const cols = Object.keys(p);
  const result = await query(`INSERT INTO artists (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, cols.map((c) => p[c]));
  const a = await queryOne('SELECT * FROM artists WHERE id = ?', [result.insertId]);
  res.status(201).json({ artist: mapArtist(a) });
}));

adminRouter.patch('/artists/:id', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const existing = await queryOne('SELECT id FROM artists WHERE id = ?', [id]);
  if (!existing) throw notFound('ARTIST_NOT_FOUND', 'Artist not found');
  const p = parseArtistPayload(req.body, true);
  const cols = Object.keys(p);
  if (cols.length) await query(`UPDATE artists SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`, [...cols.map((c) => p[c]), id]);
  const a = await queryOne('SELECT * FROM artists WHERE id = ?', [id]);
  res.json({ artist: mapArtist(a) });
}));

adminRouter.delete('/artists/:id', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const existing = await queryOne('SELECT id FROM artists WHERE id = ?', [id]);
  if (!existing) throw notFound('ARTIST_NOT_FOUND', 'Artist not found');
  await query('DELETE FROM artists WHERE id = ?', [id]); // cascades songs + albums
  res.json({ ok: true });
}));

// ---------------------------------------------------------------------------
// Albums CRUD
// ---------------------------------------------------------------------------
const ALBUM_SELECT = `SELECT al.*, ar.id AS artist_id, ar.slug AS artist_slug, ar.name AS artist_name, ar.avatar_url AS artist_avatar,
                             g.id AS genre_id, g.slug AS genre_slug, g.name_vi AS genre_name_vi, g.name_en AS genre_name_en,
                             (SELECT COUNT(*) FROM songs s WHERE s.album_id = al.id) AS song_count
                      FROM albums al JOIN artists ar ON ar.id = al.artist_id LEFT JOIN genres g ON g.id = al.genre_id`;

adminRouter.get('/albums', asyncHandler(async (_req, res) => {
  const rows = await query(`${ALBUM_SELECT} ORDER BY al.release_year DESC, al.id DESC`);
  res.json({ items: rows.map(mapAlbum) });
}));

function parseAlbumPayload(body, partial = false) {
  const out = {};
  const has = (k) => body[k] !== undefined;
  if (has('title') || !partial) {
    out.title = String(body.title || '').trim().slice(0, 160);
    if (!out.title) throw badRequest('TITLE_REQUIRED', 'Album title is required');
    out.slug = slugify(body.slug || out.title);
    if (!out.slug) out.slug = `album-${Date.now()}`;
  }
  if (has('artistId') || !partial) {
    out.artist_id = toInt(body.artistId);
    if (!out.artist_id) throw badRequest('ARTIST_REQUIRED', 'artistId is required');
  }
  if (has('genreId')) out.genre_id = toInt(body.genreId, null);
  if (has('coverUrl')) {
    const v = body.coverUrl ? String(body.coverUrl).trim().slice(0, 500) : null;
    if (v && !/^(\/uploads\/|\/covers\/|https?:\/\/)/.test(v)) throw badRequest('INVALID_COVER', 'Invalid cover URL');
    out.cover_url = v;
  }
  if (has('releaseYear')) out.release_year = body.releaseYear ? toInt(body.releaseYear, null) : null;
  if (has('albumType')) {
    const t = String(body.albumType);
    if (!['album', 'single', 'ep'].includes(t)) throw badRequest('INVALID_ALBUM_TYPE', 'albumType must be album, single or ep');
    out.album_type = t;
  }
  return out;
}

adminRouter.post('/albums', asyncHandler(async (req, res) => {
  const p = parseAlbumPayload(req.body);
  const artist = await queryOne('SELECT id FROM artists WHERE id = ?', [p.artist_id]);
  if (!artist) throw badRequest('ARTIST_NOT_FOUND', 'Artist does not exist');
  const cols = Object.keys(p);
  const result = await query(`INSERT INTO albums (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, cols.map((c) => p[c]));
  const row = await queryOne(`${ALBUM_SELECT} WHERE al.id = ?`, [result.insertId]);
  res.status(201).json({ album: mapAlbum(row) });
}));

adminRouter.patch('/albums/:id', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const existing = await queryOne('SELECT id FROM albums WHERE id = ?', [id]);
  if (!existing) throw notFound('ALBUM_NOT_FOUND', 'Album not found');
  const p = parseAlbumPayload(req.body, true);
  const cols = Object.keys(p);
  if (cols.length) await query(`UPDATE albums SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`, [...cols.map((c) => p[c]), id]);
  const row = await queryOne(`${ALBUM_SELECT} WHERE al.id = ?`, [id]);
  res.json({ album: mapAlbum(row) });
}));

adminRouter.delete('/albums/:id', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const existing = await queryOne('SELECT id FROM albums WHERE id = ?', [id]);
  if (!existing) throw notFound('ALBUM_NOT_FOUND', 'Album not found');
  await query('DELETE FROM albums WHERE id = ?', [id]);
  res.json({ ok: true });
}));

// ---------------------------------------------------------------------------
// Users management
// ---------------------------------------------------------------------------
function mapAdminUser(u) {
  return {
    id: Number(u.id), username: u.username, email: u.email, displayName: u.display_name,
    avatarUrl: u.avatar_url, role: u.role, authProvider: u.auth_provider,
    isActive: Boolean(u.is_active), createdAt: u.created_at,
    ...(u.favorites_count !== undefined ? { favoritesCount: Number(u.favorites_count) } : {}),
    ...(u.playlists_count !== undefined ? { playlistsCount: Number(u.playlists_count) } : {}),
    ...(u.history_count !== undefined ? { historyCount: Number(u.history_count) } : {}),
  };
}

adminRouter.get('/users', asyncHandler(async (req, res) => {
  const { page, limit, offset } = pagination(req, { defaultLimit: 20, maxLimit: 100 });
  const where = [];
  const params = [];
  if (req.query.q) {
    const like = likePattern(String(req.query.q).trim());
    where.push('(u.username LIKE ? OR u.email LIKE ? OR u.display_name LIKE ?)');
    params.push(like, like, like);
  }
  if (req.query.role && ['user', 'admin'].includes(String(req.query.role))) {
    where.push('u.role = ?'); params.push(String(req.query.role));
  }
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const [rows, countRow] = await Promise.all([
    query(
      `SELECT u.id, u.username, u.email, u.display_name, u.avatar_url, u.role, u.auth_provider, u.is_active, u.created_at,
              (SELECT COUNT(*) FROM favorites f WHERE f.user_id = u.id) AS favorites_count,
              (SELECT COUNT(*) FROM playlists p WHERE p.user_id = u.id) AS playlists_count,
              (SELECT COUNT(*) FROM listening_history h WHERE h.user_id = u.id) AS history_count
       FROM users u ${clause} ORDER BY u.created_at DESC, u.id DESC LIMIT ${limit} OFFSET ${offset}`,
      params,
    ),
    queryOne(`SELECT COUNT(*) AS n FROM users u ${clause}`, params),
  ]);
  res.json(paged(rows.map(mapAdminUser), Number(countRow?.n || 0), { page, limit }));
}));

adminRouter.patch('/users/:id', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const existing = await queryOne('SELECT * FROM users WHERE id = ?', [id]);
  if (!existing) throw notFound('USER_NOT_FOUND', 'User not found');
  const sets = [];
  const params = [];
  if (req.body?.role !== undefined) {
    if (!['user', 'admin'].includes(req.body.role)) throw badRequest('INVALID_ROLE', 'role must be user or admin');
    if (id === req.user.id && req.body.role !== 'admin') throw badRequest('CANNOT_DEMOTE_SELF', 'You cannot remove your own admin role');
    sets.push('role = ?'); params.push(req.body.role);
  }
  if (req.body?.isActive !== undefined) {
    if (id === req.user.id && !toBool(req.body.isActive, true)) throw badRequest('CANNOT_DISABLE_SELF', 'You cannot disable your own account');
    sets.push('is_active = ?'); params.push(toBool(req.body.isActive, true) ? 1 : 0);
  }
  if (req.body?.displayName !== undefined) {
    const dn = String(req.body.displayName).trim().slice(0, 80);
    if (!dn) throw badRequest('INVALID_DISPLAY_NAME', 'Display name cannot be empty');
    sets.push('display_name = ?'); params.push(dn);
  }
  if (sets.length) {
    params.push(id);
    await query(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`, params);
  }
  const u = await queryOne('SELECT * FROM users WHERE id = ?', [id]);
  res.json({ user: mapAdminUser(u) });
}));

adminRouter.delete('/users/:id', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  if (id === req.user.id) throw badRequest('CANNOT_DELETE_SELF', 'You cannot delete your own account');
  const existing = await queryOne('SELECT id FROM users WHERE id = ?', [id]);
  if (!existing) throw notFound('USER_NOT_FOUND', 'User not found');
  await query('DELETE FROM users WHERE id = ?', [id]);
  res.json({ ok: true });
}));

// ---------------------------------------------------------------------------
// Playlists (featured + moderation)
// ---------------------------------------------------------------------------
adminRouter.get('/playlists', asyncHandler(async (_req, res) => {
  const rows = await query(
    `SELECT p.*, u.username AS owner_username, (SELECT COUNT(*) FROM playlist_songs ps WHERE ps.playlist_id = p.id) AS song_count
     FROM playlists p LEFT JOIN users u ON u.id = p.user_id ORDER BY p.is_featured DESC, p.updated_at DESC LIMIT 200`,
  );
  res.json({
    items: rows.map((p) => ({
      id: Number(p.id), name: p.name, description: p.description, coverUrl: p.cover_url,
      isPublic: Boolean(p.is_public), isFeatured: Boolean(p.is_featured),
      ownerId: p.user_id === null ? null : Number(p.user_id), ownerUsername: p.owner_username || null,
      songCount: Number(p.song_count || 0), createdAt: p.created_at, updatedAt: p.updated_at,
    })),
  });
}));

adminRouter.post('/playlists', asyncHandler(async (req, res) => {
  const name = String(req.body?.name || '').trim().slice(0, 160);
  if (!name) throw badRequest('PLAYLIST_NAME_REQUIRED', 'Playlist name is required');
  const description = req.body?.description ? String(req.body.description).trim().slice(0, 500) : null;
  const result = await query('INSERT INTO playlists (user_id, name, description, is_public, is_featured, cover_url) VALUES (NULL, ?, ?, 1, ?, ?)',
    [name, description, req.body?.isFeatured === false ? 0 : 1, req.body?.coverUrl || null]);
  const p = await queryOne('SELECT * FROM playlists WHERE id = ?', [result.insertId]);
  res.status(201).json({ playlist: { id: Number(p.id), name: p.name, description: p.description, isFeatured: Boolean(p.is_featured), isPublic: true, songCount: 0 } });
}));

adminRouter.patch('/playlists/:id', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const existing = await queryOne('SELECT * FROM playlists WHERE id = ?', [id]);
  if (!existing) throw notFound('PLAYLIST_NOT_FOUND', 'Playlist not found');
  const sets = [];
  const params = [];
  if (req.body?.name !== undefined) {
    const name = String(req.body.name).trim().slice(0, 160);
    if (!name) throw badRequest('PLAYLIST_NAME_REQUIRED', 'Playlist name is required');
    sets.push('name = ?'); params.push(name);
  }
  if (req.body?.description !== undefined) { sets.push('description = ?'); params.push(req.body.description ? String(req.body.description).trim().slice(0, 500) : null); }
  if (req.body?.isFeatured !== undefined) { sets.push('is_featured = ?'); params.push(toBool(req.body.isFeatured) ? 1 : 0); }
  if (req.body?.isPublic !== undefined) { sets.push('is_public = ?'); params.push(toBool(req.body.isPublic) ? 1 : 0); }
  if (req.body?.coverUrl !== undefined) { sets.push('cover_url = ?'); params.push(req.body.coverUrl || null); }
  if (sets.length) { params.push(id); await query(`UPDATE playlists SET ${sets.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`, params); }
  const p = await queryOne('SELECT * FROM playlists WHERE id = ?', [id]);
  res.json({ playlist: { id: Number(p.id), name: p.name, description: p.description, isPublic: Boolean(p.is_public), isFeatured: Boolean(p.is_featured) } });
}));

adminRouter.delete('/playlists/:id', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const existing = await queryOne('SELECT id FROM playlists WHERE id = ?', [id]);
  if (!existing) throw notFound('PLAYLIST_NOT_FOUND', 'Playlist not found');
  await query('DELETE FROM playlists WHERE id = ?', [id]);
  res.json({ ok: true });
}));

adminRouter.get('/playlists/:id/songs', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const p = await queryOne('SELECT id FROM playlists WHERE id = ?', [id]);
  if (!p) throw notFound('PLAYLIST_NOT_FOUND', 'Playlist not found');
  const rows = await query(
    `SELECT ps.id AS entry_id, ps.position, s.id, s.slug, s.title, s.cover_url, s.duration_sec, ar.name AS artist_name
     FROM playlist_songs ps JOIN songs s ON s.id = ps.song_id JOIN artists ar ON ar.id = s.artist_id
     WHERE ps.playlist_id = ? ORDER BY ps.position ASC, ps.id ASC`,
    [id],
  );
  res.json({
    items: rows.map((r) => ({
      id: Number(r.id), entryId: Number(r.entry_id), position: Number(r.position), slug: r.slug, title: r.title,
      coverUrl: r.cover_url, durationSec: Number(r.duration_sec), artistName: r.artist_name,
    })),
  });
}));

adminRouter.post('/playlists/:id/songs', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const p = await queryOne('SELECT id FROM playlists WHERE id = ?', [id]);
  if (!p) throw notFound('PLAYLIST_NOT_FOUND', 'Playlist not found');
  const songId = toInt(req.body?.songId);
  if (!songId) throw badRequest('INVALID_SONG', 'songId is required');
  const song = await queryOne('SELECT id FROM songs WHERE id = ?', [songId]);
  if (!song) throw notFound('SONG_NOT_FOUND', 'Song not found');
  const existing = await queryOne('SELECT id FROM playlist_songs WHERE playlist_id = ? AND song_id = ?', [id, songId]);
  if (existing) throw conflict('SONG_ALREADY_IN_PLAYLIST', 'This song is already in the playlist');
  const maxRow = await queryOne('SELECT COALESCE(MAX(position), -1) AS m FROM playlist_songs WHERE playlist_id = ?', [id]);
  await query('INSERT INTO playlist_songs (playlist_id, song_id, position) VALUES (?, ?, ?)', [id, songId, Number(maxRow?.m ?? -1) + 1]);
  res.status(201).json({ ok: true });
}));

adminRouter.delete('/playlists/:id/songs/:songId', asyncHandler(async (req, res) => {
  await query('DELETE FROM playlist_songs WHERE playlist_id = ? AND song_id = ?', [Number(req.params.id), Number(req.params.songId)]);
  res.json({ ok: true });
}));

adminRouter.put('/playlists/:id/order', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const p = await queryOne('SELECT id FROM playlists WHERE id = ?', [id]);
  if (!p) throw notFound('PLAYLIST_NOT_FOUND', 'Playlist not found');
  const songIds = Array.isArray(req.body?.songIds) ? req.body.songIds.map(Number) : null;
  if (!songIds || !songIds.every(Number.isInteger)) throw badRequest('INVALID_ORDER', 'songIds must be an array of song ids');
  await withTransaction(async (conn) => {
    const rows = await query('SELECT song_id FROM playlist_songs WHERE playlist_id = ?', [id], conn);
    const current = new Set(rows.map((r) => Number(r.song_id)));
    if (songIds.length !== current.size || !songIds.every((sid) => current.has(sid))) {
      throw badRequest('INVALID_ORDER', 'songIds must contain every song in the playlist exactly once');
    }
    for (let i = 0; i < songIds.length; i += 1) {
      await query('UPDATE playlist_songs SET position = ? WHERE playlist_id = ? AND song_id = ?', [i, id, songIds[i]], conn);
    }
  });
  res.json({ ok: true });
}));

// ---------------------------------------------------------------------------
// Home page content (site_settings)
// ---------------------------------------------------------------------------
const HOME_KEYS = [
  'banner_eyebrow_vi', 'banner_eyebrow_en', 'banner_title_vi', 'banner_title_en',
  'banner_subtitle_vi', 'banner_subtitle_en', 'banner_song_slug',
];

adminRouter.get('/content', asyncHandler(async (_req, res) => {
  const rows = await query('SELECT setting_key, setting_value FROM site_settings');
  const map = Object.fromEntries(rows.map((r) => [r.setting_key, r.setting_value]));
  res.json({ content: Object.fromEntries(HOME_KEYS.map((k) => [k, map[k] ?? ''])) });
}));

adminRouter.put('/content', asyncHandler(async (req, res) => {
  const body = req.body || {};
  const updates = [];
  const params = [];
  for (const key of HOME_KEYS) {
    if (body[key] === undefined) continue;
    updates.push([key, String(body[key]).slice(0, key === 'banner_song_slug' ? 140 : 300)]);
  }
  if (updates.length) {
    await withTransaction(async (conn) => {
      for (const [k, v] of updates) {
        await query(
          'INSERT INTO site_settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)',
          [k, v], conn,
        );
      }
    });
  }
  const rows = await query('SELECT setting_key, setting_value FROM site_settings');
  const map = Object.fromEntries(rows.map((r) => [r.setting_key, r.setting_value]));
  res.json({ content: Object.fromEntries(HOME_KEYS.map((k) => [k, map[k] ?? ''])) });
}));

// Re-export helpers for tests
export const _test = { parseSongPayload, parseGenrePayload, parseArtistPayload, parseAlbumPayload, safeUnlink };
