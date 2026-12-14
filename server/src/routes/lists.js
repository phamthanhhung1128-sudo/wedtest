import { Router } from 'express';
import { asyncHandler } from '../http/errors.js';
import { query } from '../db/pool.js';

export const listsRouter = Router();

/**
 * GET /api/playlists/featured/:id – public view of an admin-curated playlist
 * (non-featured / private playlists are never exposed here).
 */
listsRouter.get('/featured/:id', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const rows = await query(
    `SELECT p.*, (SELECT COUNT(*) FROM playlist_songs ps WHERE ps.playlist_id = p.id) AS song_count
     FROM playlists p WHERE p.id = ? AND p.is_featured = 1 AND p.is_public = 1 LIMIT 1`,
    [id],
  );
  if (!rows.length) {
    return res.status(404).json({ error: { code: 'PLAYLIST_NOT_FOUND', message: 'Playlist not found' } });
  }
  const p = rows[0];
  const { listSongs, withFavoriteFlag } = await import('../services/song-service.js');
  const entryRows = await query(
    `SELECT ps.song_id, ps.position FROM playlist_songs ps JOIN songs s ON s.id = ps.song_id
     WHERE ps.playlist_id = ? AND s.is_published = 1 ORDER BY ps.position ASC, ps.id ASC`,
    [id],
  );
  const ids = entryRows.map((r) => Number(r.song_id));
  let songs = [];
  if (ids.length) {
    const list = await listSongs({ where: ['s.is_published = 1', `s.id IN (${ids.map(() => '?').join(',')})`], params: ids, limit: ids.length });
    const byId = new Map(list.map((s) => [s.id, s]));
    songs = entryRows.map((r) => byId.get(Number(r.song_id))).filter(Boolean);
    songs = await withFavoriteFlag(songs, req.user?.id || null);
  }
  res.json({
    playlist: {
      id: Number(p.id), name: p.name, description: p.description, coverUrl: p.cover_url,
      isFeatured: Boolean(p.is_featured), isPublic: Boolean(p.is_public), songCount: songs.length,
    },
    songs,
  });
}));
