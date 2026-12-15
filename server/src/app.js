import express from 'express';
import helmet from 'helmet';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import { rateLimit } from 'express-rate-limit';
import path from 'node:path';
import fs from 'node:fs';
import { config } from './config.js';
import { attachUser } from './auth/middleware.js';
import { errorHandler, notFoundHandler } from './http/errors.js';
import { catalogRouter } from './routes/catalog.js';
import { authRouter } from './routes/auth.js';
import { meRouter } from './routes/me.js';
import { tracksRouter } from './routes/tracks.js';
import { statsRouter } from './routes/stats.js';
import { adminRouter } from './routes/admin.js';
import { listsRouter } from './routes/lists.js';
import { communityRouter } from './routes/community.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // ---- Security headers ------------------------------------------------
  app.use(helmet({
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        'default-src': ["'self'"],
        'script-src': ["'self'", "'unsafe-inline'"],
        'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        'font-src': ["'self'", 'data:', 'https://fonts.gstatic.com'],
        'img-src': ["'self'", 'data:', 'blob:', 'https:'],
        'media-src': ["'self'", 'blob:', 'data:', 'https:', 'http:'],
        'connect-src': ["'self'"],
        'frame-ancestors': ["'self'", 'https://*.e2b.app', 'https://*.arena.ai', 'https://arena.ai'],
      },
    },
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    crossOriginEmbedderPolicy: false,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  }));

  app.use(compression());
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));
  app.use(cookieParser());

  // ---- CORS (only needed when the web app is served from another origin) --
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    const allowed = new Set([config.clientOrigin, 'http://localhost:5173', 'http://127.0.0.1:5173'].filter(Boolean));
    // Allow the sandbox preview host (https://<port>-<id>.e2b.app) and arena.ai origins.
    const isPreviewHost = origin && /^https:\/\/[a-z0-9-]+\.e2b\.app$/i.test(origin);
    if (origin && (allowed.has(origin) || isPreviewHost || origin.endsWith('.arena.ai'))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    }
    if (req.method === 'OPTIONS') return res.status(204).end();
    return next();
  });

  // ---- Rate limiting on /api -------------------------------------------
  app.use('/api', rateLimit({
    windowMs: 60 * 1000,
    limit: 600,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: { code: 'RATE_LIMITED', message: 'Too many requests, please slow down' } },
  }));

  // ---- Static assets -----------------------------------------------------
  // Long-lived caching for bundled artwork / audio (content is versioned by filename).
  app.use('/covers', express.static(path.join(config.publicDir, 'covers'), { maxAge: config.isProd ? '30d' : 0, immutable: config.isProd }));
  app.use('/avatars', express.static(path.join(config.publicDir, 'avatars'), { maxAge: config.isProd ? '30d' : 0, immutable: config.isProd }));
  // Audio: supports HTTP Range requests automatically (needed for seeking).
  app.use('/audio', express.static(path.join(config.publicDir, 'audio'), {
    maxAge: config.isProd ? '30d' : 0,
    acceptRanges: true,
    setHeaders: (res) => res.setHeader('Accept-Ranges', 'bytes'),
  }));
  // Admin uploads
  app.use('/uploads/images', express.static(config.uploads.imageDir, { maxAge: '7d' }));
  app.use('/uploads/audio', express.static(config.uploads.audioDir, { maxAge: '7d', acceptRanges: true }));

  app.use('/uploads/video', express.static(path.join(config.uploads.dir, 'video'), { maxAge: '7d', acceptRanges: true }));

  // ---- API routes --------------------------------------------------------
  app.use(attachUser);

  app.get('/api/health', async (_req, res) => {
    let db = 'down';
    try {
      const { ping } = await import('./db/pool.js');
      await ping();
      db = 'up';
    } catch { /* db down */ }
    res.status(db === 'up' ? 200 : 503).json({ ok: db === 'up', db, uptime: Math.round(process.uptime()), env: config.env });
  });

  app.use('/api', communityRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/me', meRouter);
  app.use('/api/tracks', tracksRouter);
  app.use('/api/stats', statsRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api', catalogRouter);
  app.use('/api/playlists', listsRouter);

  app.use('/api', notFoundHandler);

  // ---- Production: serve the built SPA ------------------------------------
  const clientDist = path.resolve(config.publicDir, '..', '..', 'client', 'dist');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist, { maxAge: '1h', index: false }));
    app.get(/^\/(?!api|uploads|covers|avatars|audio).*/, (req, res, next) => {
      if (req.method !== 'GET') return next();
      res.setHeader('Cache-Control', 'no-cache');
      return res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  app.use(errorHandler);
  return app;
}
