import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { asyncHandler, notFound } from '../http/errors.js';
import { queryOne, query } from '../db/pool.js';
import { getSongById } from '../services/song-service.js';

export const tracksRouter = Router();

const playLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 240,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Too many play events' } },
});

/**
 * POST /api/tracks/:id/play
 * Public play counter used for anonymous listeners (logged-in users also get
 * a history row via POST /api/me/history).
 */
tracksRouter.post('/:id/play', playLimiter, asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) throw notFound('SONG_NOT_FOUND', 'Song not found');
  const song = await getSongById(id);
  if (!song) throw notFound('SONG_NOT_FOUND', 'Song not found');
  await query('UPDATE songs SET plays = plays + 1 WHERE id = ?', [id]);
  const row = await queryOne('SELECT plays FROM songs WHERE id = ?', [id]);
  res.json({ ok: true, songId: id, plays: Number(row?.plays || 0) });
}));
