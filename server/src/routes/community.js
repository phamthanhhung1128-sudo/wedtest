import { Router } from 'express';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { config } from '../config.js';
import { query, queryOne } from '../db/pool.js';
import { requireAuth, requireAdmin } from '../auth/middleware.js';
import { asyncHandler as wrap, badRequest, notFound } from '../http/errors.js';

export const communityRouter = Router();
const text = (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const url = (value) => {
  const v = text(value, 1000);
  if (!v) return '';
  if (/^\/uploads\/(images|video)\/[a-zA-Z0-9._-]+$/.test(v)) return v;
  try { const u = new URL(v); if (['http:', 'https:'].includes(u.protocol)) return v; } catch { /* invalid */ }
  throw badRequest('INVALID_URL', 'Đường dẫn không hợp lệ');
};
const movieFields = (body) => {
  const title = text(body.title, 200), video = url(body.videoUrl), poster = url(body.posterUrl);
  const year = body.releaseYear ? Number(body.releaseYear) : null;
  if (!title || !video || (year !== null && (!Number.isInteger(year) || year < 1888 || year > 2100))) throw badRequest('INVALID_MOVIE', 'Vui lòng nhập tên, video và năm hợp lệ');
  return [title, text(body.description, 10000), poster || null, video, year];
};
const movieSelect = 'SELECT id,title,description,poster_url AS posterUrl,video_url AS videoUrl,release_year AS releaseYear,created_at AS createdAt FROM movies';
communityRouter.get('/movies', wrap(async (_req, res) => res.json({ items: await query(`${movieSelect} ORDER BY id DESC LIMIT 200`) })));
communityRouter.get('/movies/:id', wrap(async (req, res) => {
  const movie = await queryOne(`${movieSelect} WHERE id = ?`, [req.params.id]);
  if (!movie) throw notFound('NOT_FOUND', 'Không tìm thấy phim');
  res.json({ movie });
}));
communityRouter.post('/movies', requireAdmin, wrap(async (req, res) => {
  const result = await query('INSERT INTO movies (title,description,poster_url,video_url,release_year) VALUES (?,?,?,?,?)', movieFields(req.body));
  res.status(201).json({ id: result.insertId });
}));
communityRouter.put('/movies/:id', requireAdmin, wrap(async (req, res) => {
  const result = await query('UPDATE movies SET title=?,description=?,poster_url=?,video_url=?,release_year=? WHERE id=?', [...movieFields(req.body), req.params.id]);
  if (!result.affectedRows) throw notFound();
  res.json({ ok: true });
}));
communityRouter.delete('/movies/:id', requireAdmin, wrap(async (req, res) => {
  const result = await query('DELETE FROM movies WHERE id=?', [req.params.id]);
  if (!result.affectedRows) throw notFound();
  res.status(204).end();
}));

const videoDir = path.join(config.uploads.dir, 'video');
fs.mkdirSync(videoDir, { recursive: true });
const upload = multer({
  storage: multer.diskStorage({ destination: videoDir, filename: (_req, file, cb) => cb(null, randomUUID() + path.extname(file.originalname).toLowerCase()) }),
  limits: { fileSize: (Number(process.env.VIDEO_UPLOAD_MAX_MB) || 2048) * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!['.mp4', '.webm', '.ogv'].includes(ext) || !['video/mp4', 'video/webm', 'video/ogg'].includes(file.mimetype)) return cb(badRequest('INVALID_VIDEO', 'Chỉ hỗ trợ MP4, WebM hoặc OGV'));
    return cb(null, true);
  },
});
communityRouter.post('/movies/upload', requireAdmin, (req, res, next) => {
  upload.single('file')(req, res, (err) => {
    if (err) return next(err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE' ? badRequest('FILE_TOO_LARGE', 'Video vượt quá giới hạn tải lên') : err);
    if (!req.file) return next(badRequest('NO_FILE', 'Chưa chọn video'));
    return res.status(201).json({ url: `/uploads/video/${req.file.filename}` });
  });
});

communityRouter.get('/forum/posts', wrap(async (_req, res) => res.json({ items: await query(`SELECT p.id,p.title,p.body,p.created_at AS createdAt,u.display_name AS author,(SELECT COUNT(*) FROM forum_comments c WHERE c.post_id=p.id) AS commentCount FROM forum_posts p JOIN users u ON u.id=p.user_id ORDER BY p.id DESC LIMIT 100`) })));
communityRouter.post('/forum/posts', requireAuth, wrap(async (req, res) => {
  const title = text(req.body.title, 200), body = text(req.body.body, 10000);
  if (!title || !body) throw badRequest('INVALID_POST', 'Vui lòng nhập tiêu đề và nội dung');
  const result = await query('INSERT INTO forum_posts (user_id,title,body) VALUES (?,?,?)', [req.user.id, title, body]);
  res.status(201).json({ id: result.insertId });
}));
communityRouter.get('/forum/posts/:id', wrap(async (req, res) => {
  const post = await queryOne('SELECT p.id,p.title,p.body,p.created_at AS createdAt,u.display_name AS author FROM forum_posts p JOIN users u ON u.id=p.user_id WHERE p.id=?', [req.params.id]);
  if (!post) throw notFound();
  const comments = await query('SELECT c.id,c.body,c.created_at AS createdAt,u.display_name AS author FROM forum_comments c JOIN users u ON u.id=c.user_id WHERE c.post_id=? ORDER BY c.id ASC LIMIT 500', [req.params.id]);
  res.json({ post, comments });
}));
communityRouter.post('/forum/posts/:id/comments', requireAuth, wrap(async (req, res) => {
  const body = text(req.body.body, 5000);
  if (!body) throw badRequest('INVALID_COMMENT', 'Vui lòng nhập bình luận');
  if (!await queryOne('SELECT id FROM forum_posts WHERE id=?', [req.params.id])) throw notFound();
  const result = await query('INSERT INTO forum_comments (post_id,user_id,body) VALUES (?,?,?)', [req.params.id, req.user.id, body]);
  res.status(201).json({ id: result.insertId });
}));
communityRouter.delete('/forum/posts/:id', requireAdmin, wrap(async (req, res) => {
  const result = await query('DELETE FROM forum_posts WHERE id=?', [req.params.id]);
  if (!result.affectedRows) throw notFound();
  res.status(204).end();
}));
communityRouter.delete('/forum/comments/:id', requireAdmin, wrap(async (req, res) => {
  const result = await query('DELETE FROM forum_comments WHERE id=?', [req.params.id]);
  if (!result.affectedRows) throw notFound();
  res.status(204).end();
}));
