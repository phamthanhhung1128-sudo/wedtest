import { Router } from 'express';
import { asyncHandler, badRequest, conflict, notFound } from '../http/errors.js';
import { query, queryOne, withTransaction } from '../db/pool.js';
import { pagination, paged } from '../http/respond.js';
import { requireAuth } from '../auth/middleware.js';
import { getSongById, listSongs, withFavoriteFlag } from '../services/song-service.js';

export const meRouter = Router();
meRouter.use(requireAuth);

// ---------------------------------------------------------------------------
// Favorites
// ---------------------------------------------------------------------------
meRouter.get('/favorites', asyncHandler(async (req, res) => {
  const rows = await query(
    `SELECT s.id FROM favorites f JOIN songs s ON s.id = f.song_id
     WHERE f.user_id = ? AND s.is_published = 1 ORDER BY f.created_at DESC`,
    [req.user.id],
  );
  const ids = rows.map((r) => Number(r.id));
  if (!ids.length) return res.json({ items: [] });
  // Fetch the songs, then restore the "most recently favorited first" ordering in JS.
  const list = await listSongs({
    where: ['s.is_published = 1', `s.id IN (${ids.map(() => '?').join(',')})`],
    params: ids, limit: ids.length,
  });
  const order = new Map(ids.map((id, i) => [id, i]));
  const favorites = list
    .sort((a, b) => order.get(a.id) - order.get(b.id))
    .map((s) => ({ ...s, isFavorite: true }));
  res.json({ items: favorites });
}));

// GET /api/me/favorites/ids – lightweight set of ids for instant UI state
meRouter.get('/favorites/ids', asyncHandler(async (req, res) => {
  const rows = await query('SELECT song_id FROM favorites WHERE user_id = ?', [req.user.id]);
  res.json({ ids: rows.map((r) => Number(r.song_id)) });
}));

meRouter.post('/favorites/:songId', asyncHandler(async (req, res) => {
  const songId = Number(req.params.songId);
  if (!Number.isInteger(songId)) throw badRequest('INVALID_SONG', 'Invalid song id');
  const song = await getSongById(songId);
  if (!song) throw notFound('SONG_NOT_FOUND', 'Song not found');
  const result = await query('INSERT IGNORE INTO favorites (user_id, song_id) VALUES (?, ?)', [req.user.id, songId]);
  if (result.affectedRows > 0) {
    await query('UPDATE songs SET likes_count = likes_count + 1 WHERE id = ?', [songId]);
  }
  res.status(201).json({ ok: true, songId, isFavorite: true });
}));

meRouter.delete('/favorites/:songId', asyncHandler(async (req, res) => {
  const songId = Number(req.params.songId);
  if (!Number.isInteger(songId)) throw badRequest('INVALID_SONG', 'Invalid song id');
  const result = await query('DELETE FROM favorites WHERE user_id = ? AND song_id = ?', [req.user.id, songId]);
  if (result.affectedRows > 0) {
    await query('UPDATE songs SET likes_count = GREATEST(likes_count - 1, 0) WHERE id = ?', [songId]);
  }
  res.json({ ok: true, songId, isFavorite: false });
}));

// ---------------------------------------------------------------------------
// Playlists
// ---------------------------------------------------------------------------
function mapPlaylist(p, songsCount) {
  return {
    id: Number(p.id),
    name: p.name,
    description: p.description,
    coverUrl: p.cover_url,
    isPublic: Boolean(p.is_public),
    isFeatured: Boolean(p.is_featured),
    isOwner: p.user_id !== null && Number(p.user_id) === Number(p.owner_id ?? p.user_id),
    createdAt: p.created_at,
    updatedAt: p.updated_at,
    ...(songsCount !== undefined ? { songCount: Number(songsCount) } : {}),
    ...(p.song_count !== undefined ? { songCount: Number(p.song_count) } : {}),
  };
}

meRouter.get('/playlists', asyncHandler(async (req, res) => {
  const rows = await query(
    `SELECT p.*, (SELECT COUNT(*) FROM playlist_songs ps WHERE ps.playlist_id = p.id) AS song_count
     FROM playlists p WHERE p.user_id = ? ORDER BY p.updated_at DESC, p.id DESC`,
    [req.user.id],
  );
  res.json({ items: rows.map((p) => mapPlaylist(p)) });
}));

meRouter.post('/playlists', asyncHandler(async (req, res) => {
  const name = String(req.body?.name || '').trim().slice(0, 160);
  const description = req.body?.description ? String(req.body.description).trim().slice(0, 500) : null;
  if (!name) throw badRequest('PLAYLIST_NAME_REQUIRED', 'Playlist name is required');
  const result = await query('INSERT INTO playlists (user_id, name, description, is_public) VALUES (?, ?, ?, ?)',
    [req.user.id, name, description, req.body?.isPublic ? 1 : 0]);
  const p = await queryOne('SELECT * FROM playlists WHERE id = ?', [result.insertId]);
  res.status(201).json({ playlist: mapPlaylist(p, 0) });
}));

async function loadOwnedPlaylist(userId, playlistId) {
  const p = await queryOne('SELECT * FROM playlists WHERE id = ? LIMIT 1', [playlistId]);
  if (!p) throw notFound('PLAYLIST_NOT_FOUND', 'Playlist not found');
  if (p.user_id === null || Number(p.user_id) !== Number(userId)) {
    // Don't leak existence of other users' playlists.
    throw notFound('PLAYLIST_NOT_FOUND', 'Playlist not found');
  }
  return p;
}

meRouter.get('/playlists/:id', asyncHandler(async (req, res) => {
  const p = await loadOwnedPlaylist(req.user.id, Number(req.params.id));
  const rows = await query(
    `SELECT ps.id AS entry_id, ps.position, ps.added_at, s.id FROM playlist_songs ps JOIN songs s ON s.id = ps.song_id
     WHERE ps.playlist_id = ? AND s.is_published = 1 ORDER BY ps.position ASC, ps.id ASC`,
    [p.id],
  );
  const ids = rows.map((r) => Number(r.id));
  let songs = [];
  if (ids.length) {
    const list = await listSongs({
      where: [`s.is_published = 1`, `s.id IN (${ids.map(() => '?').join(',')})`], params: ids, limit: ids.length,
    });
    const byId = new Map(list.map((s) => [s.id, s]));
    songs = rows.map((r) => {
      const s = byId.get(Number(r.id));
      return s ? { ...s, isFavorite: false, playlistEntryId: Number(r.entry_id), position: Number(r.position), addedAt: r.added_at } : null;
    }).filter(Boolean);
    songs = await withFavoriteFlag(songs, req.user.id);
  }
  res.json({ playlist: mapPlaylist(p, songs.length), songs });
}));

meRouter.patch('/playlists/:id', asyncHandler(async (req, res) => {
  const p = await loadOwnedPlaylist(req.user.id, Number(req.params.id));
  const sets = [];
  const params = [];
  if (req.body?.name !== undefined) {
    const name = String(req.body.name).trim().slice(0, 160);
    if (!name) throw badRequest('PLAYLIST_NAME_REQUIRED', 'Playlist name is required');
    sets.push('name = ?'); params.push(name);
  }
  if (req.body?.description !== undefined) {
    sets.push('description = ?'); params.push(req.body.description ? String(req.body.description).trim().slice(0, 500) : null);
  }
  if (req.body?.isPublic !== undefined) { sets.push('is_public = ?'); params.push(req.body.isPublic ? 1 : 0); }
  if (req.body?.coverUrl !== undefined) {
    const cover = req.body.coverUrl ? String(req.body.coverUrl).trim().slice(0, 500) : null;
    if (cover && !/^(\/uploads\/|\/covers\/|https?:\/\/)/.test(cover)) throw badRequest('INVALID_COVER', 'Invalid cover URL');
    sets.push('cover_url = ?'); params.push(cover);
  }
  if (sets.length) {
    params.push(p.id);
    await query(`UPDATE playlists SET ${sets.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`, params);
  }
  const updated = await queryOne('SELECT * FROM playlists WHERE id = ?', [p.id]);
  res.json({ playlist: mapPlaylist(updated) });
}));

meRouter.delete('/playlists/:id', asyncHandler(async (req, res) => {
  const p = await loadOwnedPlaylist(req.user.id, Number(req.params.id));
  await query('DELETE FROM playlists WHERE id = ?', [p.id]);
  res.json({ ok: true });
}));

meRouter.post('/playlists/:id/songs', asyncHandler(async (req, res) => {
  const p = await loadOwnedPlaylist(req.user.id, Number(req.params.id));
  const songId = Number(req.body?.songId);
  if (!Number.isInteger(songId)) throw badRequest('INVALID_SONG', 'Invalid song id');
  const song = await getSongById(songId);
  if (!song) throw notFound('SONG_NOT_FOUND', 'Song not found');
  const existing = await queryOne('SELECT id FROM playlist_songs WHERE playlist_id = ? AND song_id = ?', [p.id, songId]);
  if (existing) throw conflict('SONG_ALREADY_IN_PLAYLIST', 'This song is already in the playlist');
  const maxRow = await queryOne('SELECT COALESCE(MAX(position), -1) AS m FROM playlist_songs WHERE playlist_id = ?', [p.id]);
  const position = Number(maxRow?.m ?? -1) + 1;
  await query('INSERT INTO playlist_songs (playlist_id, song_id, position) VALUES (?, ?, ?)', [p.id, songId, position]);
  await query('UPDATE playlists SET updated_at = CURRENT_TIMESTAMP WHERE id = ?', [p.id]);
  res.status(201).json({ ok: true, songId, position });
}));

meRouter.delete('/playlists/:id/songs/:songId', asyncHandler(async (req, res) => {
  const p = await loadOwnedPlaylist(req.user.id, Number(req.params.id));
  const songId = Number(req.params.songId);
  const result = await query('DELETE FROM playlist_songs WHERE playlist_id = ? AND song_id = ?', [p.id, songId]);
  if (result.affectedRows === 0) throw notFound('SONG_NOT_IN_PLAYLIST', 'Song is not in this playlist');
  await query('UPDATE playlists SET updated_at = CURRENT_TIMESTAMP WHERE id = ?', [p.id]);
  res.json({ ok: true, songId });
}));

// PUT /api/me/playlists/:id/order  { songIds: [..] }
meRouter.put('/playlists/:id/order', asyncHandler(async (req, res) => {
  const p = await loadOwnedPlaylist(req.user.id, Number(req.params.id));
  const songIds = Array.isArray(req.body?.songIds) ? req.body.songIds.map(Number) : null;
  if (!songIds || !songIds.every(Number.isInteger)) throw badRequest('INVALID_ORDER', 'songIds must be an array of song ids');
  await withTransaction(async (conn) => {
    const rows = await query('SELECT song_id FROM playlist_songs WHERE playlist_id = ?', [p.id], conn);
    const current = new Set(rows.map((r) => Number(r.song_id)));
    if (songIds.length !== current.size || !songIds.every((id) => current.has(id))) {
      throw badRequest('INVALID_ORDER', 'songIds must contain every song in the playlist exactly once');
    }
    // Two-phase update to avoid transient (playlist_id, song_id) issues: update positions only.
    for (let i = 0; i < songIds.length; i += 1) {
      await query('UPDATE playlist_songs SET position = ? WHERE playlist_id = ? AND song_id = ?', [i, p.id, songIds[i]], conn);
    }
    await query('UPDATE playlists SET updated_at = CURRENT_TIMESTAMP WHERE id = ?', [p.id], conn);
  });
  res.json({ ok: true });
}));

// ---------------------------------------------------------------------------
// Listening history + play tracking
// ---------------------------------------------------------------------------
meRouter.get('/history', asyncHandler(async (req, res) => {
  const { page, limit, offset } = pagination(req, { defaultLimit: 40 });
  const [rows, countRow] = await Promise.all([
    query(
      `SELECT h.id AS history_id, h.played_at, h.ms_played, h.completed, s.id, s.slug, s.title, s.audio_url, s.cover_url, s.duration_sec,
              s.bpm, s.language, s.likes_count, s.plays, s.is_featured,
              ar.id AS artist_id, ar.slug AS artist_slug, ar.name AS artist_name, ar.avatar_url AS artist_avatar,
              al.id AS album_id, al.slug AS album_slug, al.title AS album_title, al.cover_url AS album_cover,
              g.id AS genre_id, g.slug AS genre_slug, g.name_vi AS genre_name_vi, g.name_en AS genre_name_en,
              g.color_from AS genre_color_from, g.color_to AS genre_color_to, s.is_published
       FROM listening_history h JOIN songs s ON s.id = h.song_id JOIN artists ar ON ar.id = s.artist_id
       LEFT JOIN albums al ON al.id = s.album_id LEFT JOIN genres g ON g.id = s.genre_id
       WHERE h.user_id = ? AND s.is_published = 1 ORDER BY h.played_at DESC, h.id DESC LIMIT ${limit} OFFSET ${offset}`,
      [req.user.id],
    ),
    queryOne('SELECT COUNT(*) AS n FROM listening_history h JOIN songs s ON s.id = h.song_id WHERE h.user_id = ? AND s.is_published = 1', [req.user.id]),
  ]);
  const { mapSong } = await import('../services/song-service.js');
  const items = rows.map((r) => ({ ...mapSong(r), isFavorite: false, historyId: Number(r.history_id), playedAt: r.played_at, msPlayed: Number(r.ms_played || 0), completed: Boolean(r.completed) }));
  const withFav = await withFavoriteFlag(items, req.user.id);
  res.json(paged(withFav, Number(countRow?.n || 0), { page, limit }));
}));

meRouter.delete('/history', asyncHandler(async (req, res) => {
  await query('DELETE FROM listening_history WHERE user_id = ?', [req.user.id]);
  res.json({ ok: true });
}));

// POST /api/me/history  { songId, msPlayed, completed, anonymousId? }
// Records a play (and bumps the song's play counter once started).
meRouter.post('/history', asyncHandler(async (req, res) => {
  const songId = Number(req.body?.songId);
  if (!Number.isInteger(songId)) throw badRequest('INVALID_SONG', 'Invalid song id');
  const song = await getSongById(songId);
  if (!song) throw notFound('SONG_NOT_FOUND', 'Song not found');
  const msPlayed = Math.max(0, Math.min(24 * 60 * 60 * 1000, Number(req.body?.msPlayed) || 0));
  const completed = req.body?.completed ? 1 : 0;
  const existing = await queryOne(
    'SELECT id FROM listening_history WHERE user_id = ? AND song_id = ? AND played_at > (NOW() - INTERVAL 2 MINUTE) ORDER BY id DESC LIMIT 1',
    [req.user.id, songId],
  );
  if (existing) {
    await query(
      'UPDATE listening_history SET ms_played = GREATEST(ms_played, ?), completed = GREATEST(completed, ?), played_at = NOW() WHERE id = ?',
      [msPlayed, completed, existing.id],
    );
  } else {
    await query('INSERT INTO listening_history (user_id, song_id, ms_played, completed) VALUES (?, ?, ?, ?)',
      [req.user.id, songId, msPlayed, completed]);
  }
  res.status(201).json({ ok: true });
}));

// DELETE /api/me  – wipe the user's personal data (favorites, playlists, history)
meRouter.delete('/', asyncHandler(async (req, res) => {
  const { confirm } = req.body || {};
  if (confirm !== 'DELETE') throw badRequest('CONFIRMATION_REQUIRED', 'Send { "confirm": "DELETE" } to erase personal data');
  await withTransaction(async (conn) => {
    await query('DELETE FROM favorites WHERE user_id = ?', [req.user.id], conn);
    await query('DELETE FROM playlists WHERE user_id = ?', [req.user.id], conn);
    await query('DELETE FROM listening_history WHERE user_id = ?', [req.user.id], conn);
  });
  res.json({ ok: true });
}));
