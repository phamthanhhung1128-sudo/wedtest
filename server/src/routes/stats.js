import { Router } from 'express';
import { asyncHandler } from '../http/errors.js';
import { queryOne } from '../db/pool.js';

export const statsRouter = Router();

/**
 * GET /api/stats/public – lightweight, cacheable numbers for the landing page.
 */
statsRouter.get('/public', asyncHandler(async (_req, res) => {
  const row = await queryOne(
    `SELECT (SELECT COUNT(*) FROM songs WHERE is_published = 1) AS songs,
            (SELECT COUNT(*) FROM artists) AS artists,
            (SELECT COUNT(*) FROM albums) AS albums,
            (SELECT COUNT(*) FROM genres) AS genres,
            (SELECT COALESCE(SUM(plays), 0) FROM songs) AS total_plays`,
  );
  res.set('Cache-Control', 'public, max-age=30');
  res.json({
    songs: Number(row.songs || 0),
    artists: Number(row.artists || 0),
    albums: Number(row.albums || 0),
    genres: Number(row.genres || 0),
    totalPlays: Number(row.total_plays || 0),
  });
}));
