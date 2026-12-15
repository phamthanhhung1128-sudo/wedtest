import { Router } from 'express';
import { asyncHandler, notFound } from '../http/errors.js';
import { query, queryOne } from '../db/pool.js';
import { pagination, paged, likePattern } from '../http/respond.js';
import {
  HISTORY_SONG_SELECT, countSongs, getSongBySlug, listSongs, mapAlbum, mapArtist, mapGenre, mapSong,
  parseLyrics, withFavoriteFlag,
} from '../services/song-service.js';

export const catalogRouter = Router();

// ---------------------------------------------------------------------------
// GET /api/home – everything the home page needs in one round-trip
// ---------------------------------------------------------------------------
catalogRouter.get('/home', asyncHandler(async (req, res) => {
  const userId = req.user?.id || null;
  const [trending, topCharts, newReleases, recommended, artists, genres, recent, featuredPlaylists, settingsRows] = await Promise.all([
    listSongs({ where: ['s.is_published = 1'], orderBy: 's.plays DESC, s.release_date DESC', limit: 10 }),
    listSongs({ where: ['s.is_published = 1'], orderBy: 's.likes_count DESC, s.plays DESC', limit: 8 }),
    listSongs({ where: ['s.is_published = 1'], orderBy: 's.release_date DESC, s.id DESC', limit: 10 }),
    listSongs({ where: ['s.is_published = 1', 's.is_featured = 1'], orderBy: 'RAND()', limit: 8 }),
    query(
      `SELECT ar.*, COUNT(s.id) AS song_count, COALESCE(SUM(s.plays), 0) AS total_plays
       FROM artists ar LEFT JOIN songs s ON s.artist_id = ar.id AND s.is_published = 1
       WHERE ar.is_featured = 1 GROUP BY ar.id ORDER BY total_plays DESC LIMIT 8`,
    ),
    query('SELECT g.*, (SELECT COUNT(*) FROM songs s WHERE s.genre_id = g.id AND s.is_published = 1) AS song_count FROM genres g ORDER BY g.sort_order ASC, g.id ASC'),
    userId
      ? query(
          `${HISTORY_SONG_SELECT}
           WHERE h.user_id = ? AND s.is_published = 1 ORDER BY h.played_at DESC, h.id DESC LIMIT 12`,
          [userId],
        )
      : Promise.resolve([]),
    query(
      `SELECT p.*, (SELECT COUNT(*) FROM playlist_songs ps WHERE ps.playlist_id = p.id) AS song_count
       FROM playlists p WHERE p.is_featured = 1 ORDER BY p.id ASC LIMIT 6`,
    ),
    query('SELECT setting_key, setting_value FROM site_settings'),
  ]);

  // de-duplicate recent history by song (keep most recent occurrence)
  const seen = new Set();
  const recentSongs = [];
  for (const r of recent) {
    const id = Number(r.id);
    if (seen.has(id)) continue;
    seen.add(id);
    recentSongs.push({ ...mapSong(r), playedAt: r.played_at });
  }

  const settings = Object.fromEntries(settingsRows.map((r) => [r.setting_key, r.setting_value]));
  res.json({
    settings,
    trending: await withFavoriteFlag(trending, userId),
    topCharts: await withFavoriteFlag(topCharts, userId),
    newReleases: await withFavoriteFlag(newReleases, userId),
    recommended: await withFavoriteFlag(recommended, userId),
    // fallback if no featured songs exist yet
    featuredSongs: recommended.length ? recommended : trending.slice(0, 4),
    artists: artists.map((a) => mapArtist(a)),
    genres: genres.map((g) => ({ ...mapGenre(g), songCount: Number(g.song_count || 0) })),
    recentlyPlayed: recentSongs,
    featuredPlaylists: featuredPlaylists.map((p) => ({
      id: Number(p.id), name: p.name, description: p.description, coverUrl: p.cover_url,
      songCount: Number(p.song_count || 0), isFeatured: Boolean(p.is_featured),
    })),
  });
}));

// ---------------------------------------------------------------------------
// Songs
// ---------------------------------------------------------------------------
catalogRouter.get('/songs', asyncHandler(async (req, res) => {
  const { page, limit, offset } = pagination(req, { defaultLimit: 24 });
  const where = ['s.is_published = 1'];
  const params = [];
  if (req.query.genre) { where.push('g.slug = ?'); params.push(req.query.genre); }
  if (req.query.artist) { where.push('ar.slug = ?'); params.push(req.query.artist); }
  if (req.query.album) { where.push('al.slug = ?'); params.push(req.query.album); }
  if (req.query.featured === '1' || req.query.featured === 'true') where.push('s.is_featured = 1');
  if (req.query.ids) {
    const ids = String(req.query.ids).split(',').map((n) => Number(n)).filter((n) => Number.isInteger(n) && n > 0).slice(0, 200);
    if (ids.length) { where.push(`s.id IN (${ids.map(() => '?').join(',')})`); params.push(...ids); }
  }
  const sortMap = {
    trending: 's.plays DESC, s.id DESC',
    newest: 's.release_date DESC, s.id DESC',
    popular: 's.likes_count DESC, s.plays DESC',
    title: 's.title ASC',
    duration: 's.duration_sec ASC',
  };
  const orderBy = sortMap[req.query.sort] || sortMap.trending;
  const [items, total] = await Promise.all([
    listSongs({ where, params, orderBy, limit, offset }),
    countSongs({ where, params }),
  ]);
  res.json(paged(await withFavoriteFlag(items, req.user?.id || null), total, { page, limit }));
}));

catalogRouter.get('/songs/:slug', asyncHandler(async (req, res) => {
  const song = await getSongBySlug(req.params.slug);
  if (!song) throw notFound('SONG_NOT_FOUND', 'Song not found');
  const [lyricsRows, favRows] = await Promise.all([
    query('SELECT language, content FROM song_lyrics WHERE song_id = ?', [song.id]),
    req.user ? queryOne('SELECT 1 AS f FROM favorites WHERE user_id = ? AND song_id = ?', [req.user.id, song.id]) : Promise.resolve(null),
  ]);
  const lyrics = {};
  for (const row of lyricsRows) lyrics[row.language] = parseLyrics(row.content);
  res.json({ ...song, isFavorite: Boolean(favRows), lyrics });
}));

catalogRouter.get('/songs/:slug/lyrics', asyncHandler(async (req, res) => {
  const song = await getSongBySlug(req.params.slug);
  if (!song) throw notFound('SONG_NOT_FOUND', 'Song not found');
  const rows = await query('SELECT language, content FROM song_lyrics WHERE song_id = ?', [song.id]);
  const lyrics = {};
  for (const row of rows) lyrics[row.language] = parseLyrics(row.content);
  res.json({ songId: song.id, slug: song.slug, lyrics });
}));

// ---------------------------------------------------------------------------
// Genres / Artists / Albums
// ---------------------------------------------------------------------------
catalogRouter.get('/genres', asyncHandler(async (_req, res) => {
  const rows = await query(
    `SELECT g.*, (SELECT COUNT(*) FROM songs s WHERE s.genre_id = g.id AND s.is_published = 1) AS song_count
     FROM genres g ORDER BY g.sort_order ASC, g.id ASC`,
  );
  res.json({ items: rows.map((g) => ({ ...mapGenre(g), songCount: Number(g.song_count || 0) })) });
}));

catalogRouter.get('/genres/:slug', asyncHandler(async (req, res) => {
  const g = await queryOne(
    `SELECT g.*, (SELECT COUNT(*) FROM songs s WHERE s.genre_id = g.id AND s.is_published = 1) AS song_count
     FROM genres g WHERE g.slug = ? LIMIT 1`, [req.params.slug],
  );
  if (!g) throw notFound('GENRE_NOT_FOUND', 'Genre not found');
  const songs = await listSongs({ where: ['s.is_published = 1', 's.genre_id = ?'], params: [g.id], orderBy: 's.plays DESC', limit: 60 });
  res.json({ genre: { ...mapGenre(g), songCount: Number(g.song_count || 0) }, songs: await withFavoriteFlag(songs, req.user?.id || null) });
}));

catalogRouter.get('/artists', asyncHandler(async (req, res) => {
  const limit = Math.min(100, Math.max(1, Math.trunc(Number(req.query.limit) || 50)));
  const rows = await query(
    `SELECT ar.*, COUNT(s.id) AS song_count, COALESCE(SUM(s.plays), 0) AS total_plays
     FROM artists ar LEFT JOIN songs s ON s.artist_id = ar.id AND s.is_published = 1
     GROUP BY ar.id ORDER BY ar.is_featured DESC, total_plays DESC LIMIT ${limit}`,
  );
  res.json({ items: rows.map(mapArtist) });
}));

catalogRouter.get('/artists/:slug', asyncHandler(async (req, res) => {
  const a = await queryOne(
    `SELECT ar.*, COUNT(s.id) AS song_count, COALESCE(SUM(s.plays), 0) AS total_plays
     FROM artists ar LEFT JOIN songs s ON s.artist_id = ar.id AND s.is_published = 1
     WHERE ar.slug = ? GROUP BY ar.id LIMIT 1`, [req.params.slug],
  );
  if (!a) throw notFound('ARTIST_NOT_FOUND', 'Artist not found');
  const [songs, albums, topSongs] = await Promise.all([
    listSongs({ where: ['s.is_published = 1', 's.artist_id = ?'], params: [a.id], orderBy: 's.release_date DESC, s.id DESC', limit: 50 }),
    query(
      `SELECT al.*, al.id AS album_id, ar.id AS artist_id, ar.slug AS artist_slug, ar.name AS artist_name, ar.avatar_url AS artist_avatar,
              g.id AS genre_id, g.slug AS genre_slug, g.name_vi AS genre_name_vi, g.name_en AS genre_name_en,
              (SELECT COUNT(*) FROM songs s WHERE s.album_id = al.id AND s.is_published = 1) AS song_count
       FROM albums al JOIN artists ar ON ar.id = al.artist_id LEFT JOIN genres g ON g.id = al.genre_id
       WHERE al.artist_id = ? ORDER BY al.release_year DESC, al.id DESC`, [a.id],
    ),
    listSongs({ where: ['s.is_published = 1', 's.artist_id = ?'], params: [a.id], orderBy: 's.plays DESC', limit: 5 }),
  ]);
  res.json({
    artist: mapArtist(a),
    songs: await withFavoriteFlag(songs, req.user?.id || null),
    topSongs: await withFavoriteFlag(topSongs, req.user?.id || null),
    albums: albums.map(mapAlbum),
  });
}));

catalogRouter.get('/albums', asyncHandler(async (_req, res) => {
  const rows = await query(
    `SELECT al.*, ar.id AS artist_id, ar.slug AS artist_slug, ar.name AS artist_name, ar.avatar_url AS artist_avatar,
            g.id AS genre_id, g.slug AS genre_slug, g.name_vi AS genre_name_vi, g.name_en AS genre_name_en,
            (SELECT COUNT(*) FROM songs s WHERE s.album_id = al.id AND s.is_published = 1) AS song_count
     FROM albums al JOIN artists ar ON ar.id = al.artist_id LEFT JOIN genres g ON g.id = al.genre_id
     ORDER BY al.release_year DESC, al.id DESC LIMIT 100`,
  );
  res.json({ items: rows.map(mapAlbum) });
}));

catalogRouter.get('/albums/:slug', asyncHandler(async (req, res) => {
  const al = await queryOne(
    `SELECT al.*, ar.id AS artist_id, ar.slug AS artist_slug, ar.name AS artist_name, ar.avatar_url AS artist_avatar,
            g.id AS genre_id, g.slug AS genre_slug, g.name_vi AS genre_name_vi, g.name_en AS genre_name_en,
            (SELECT COUNT(*) FROM songs s WHERE s.album_id = al.id AND s.is_published = 1) AS song_count
     FROM albums al JOIN artists ar ON ar.id = al.artist_id LEFT JOIN genres g ON g.id = al.genre_id
     WHERE al.slug = ? LIMIT 1`, [req.params.slug],
  );
  if (!al) throw notFound('ALBUM_NOT_FOUND', 'Album not found');
  const songs = await listSongs({ where: ['s.is_published = 1', 's.album_id = ?'], params: [al.id], orderBy: 's.id ASC', limit: 60 });
  res.json({ album: mapAlbum(al), songs: await withFavoriteFlag(songs, req.user?.id || null) });
}));

// ---------------------------------------------------------------------------
// Featured / public playlists
// ---------------------------------------------------------------------------
catalogRouter.get('/playlists/featured', asyncHandler(async (_req, res) => {
  const rows = await query(
    `SELECT p.*, (SELECT COUNT(*) FROM playlist_songs ps WHERE ps.playlist_id = p.id) AS song_count
     FROM playlists p WHERE p.is_featured = 1 ORDER BY p.id ASC LIMIT 12`,
  );
  res.json({
    items: rows.map((p) => ({
      id: Number(p.id), name: p.name, description: p.description, coverUrl: p.cover_url,
      songCount: Number(p.song_count || 0), isFeatured: Boolean(p.is_featured),
    })),
  });
}));

// ---------------------------------------------------------------------------
// Global search
// ---------------------------------------------------------------------------
catalogRouter.get('/search', asyncHandler(async (req, res) => {
  const q = String(req.query.q || '').trim().slice(0, 100);
  if (!q) {
    return res.json({ query: '', songs: [], artists: [], albums: [], genres: [] });
  }
  const like = likePattern(q);
  const [songsRaw, artists, albums, genres] = await Promise.all([
    listSongs({
      where: ['s.is_published = 1', '(s.title LIKE ? OR ar.name LIKE ? OR al.title LIKE ?)'],
      params: [like, like, like], orderBy: 's.plays DESC', limit: 30,
    }),
    query(`SELECT ar.*, COUNT(s.id) AS song_count FROM artists ar LEFT JOIN songs s ON s.artist_id = ar.id AND s.is_published = 1
           WHERE ar.name LIKE ? GROUP BY ar.id ORDER BY song_count DESC LIMIT 10`, [like]),
    query(`SELECT al.*, ar.id AS artist_id, ar.slug AS artist_slug, ar.name AS artist_name, ar.avatar_url AS artist_avatar,
                  g.id AS genre_id, g.slug AS genre_slug, g.name_vi AS genre_name_vi, g.name_en AS genre_name_en,
                  (SELECT COUNT(*) FROM songs s WHERE s.album_id = al.id AND s.is_published = 1) AS song_count
           FROM albums al JOIN artists ar ON ar.id = al.artist_id LEFT JOIN genres g ON g.id = al.genre_id
           WHERE al.title LIKE ? OR ar.name LIKE ? ORDER BY al.release_year DESC LIMIT 10`, [like, like]),
    query('SELECT * FROM genres WHERE name_vi LIKE ? OR name_en LIKE ? OR slug LIKE ? ORDER BY sort_order LIMIT 10', [like, like, like]),
  ]);
  res.json({
    query: q,
    songs: await withFavoriteFlag(songsRaw, req.user?.id || null),
    artists: artists.map(mapArtist),
    albums: albums.map(mapAlbum),
    genres: genres.map(mapGenre),
  });
}));
