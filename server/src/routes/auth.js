import { Router } from 'express';
import crypto from 'node:crypto';
import { rateLimit } from 'express-rate-limit';
import { asyncHandler, badRequest, conflict, unauthorized } from '../http/errors.js';
import { query, queryOne } from '../db/pool.js';
import { hashPassword, validatePassword, verifyPassword } from '../auth/passwords.js';
import { clearAuthCookie, setAuthCookie, signAuthToken } from '../auth/tokens.js';
import { requireAuth } from '../auth/middleware.js';
import { config } from '../config.js';

export const authRouter = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Too many attempts, please try again later' } },
});

const USERNAME_RE = /^[a-zA-Z0-9_.-]{3,30}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function publicUser(u) {
  return {
    id: Number(u.id),
    username: u.username,
    email: u.email,
    displayName: u.display_name ?? u.displayName ?? u.username,
    avatarUrl: u.avatar_url ?? u.avatarUrl ?? null,
    role: u.role,
    createdAt: u.created_at ?? u.createdAt ?? null,
  };
}

// POST /api/auth/register
authRouter.post('/register', authLimiter, asyncHandler(async (req, res) => {
  const username = String(req.body?.username || '').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const displayName = String(req.body?.displayName || '').trim().slice(0, 80) || username;

  if (!USERNAME_RE.test(username)) throw badRequest('INVALID_USERNAME', 'Username must be 3-30 characters (letters, numbers, . _ -)');
  if (!EMAIL_RE.test(email)) throw badRequest('INVALID_EMAIL', 'Please enter a valid email address');
  const pwErr = validatePassword(password);
  if (pwErr === 'PASSWORD_TOO_SHORT') throw badRequest('PASSWORD_TOO_SHORT', 'Password must be at least 8 characters');
  if (pwErr) throw badRequest('PASSWORD_TOO_WEAK', 'Password must contain both letters and numbers');

  const existing = await queryOne('SELECT id, username, email FROM users WHERE username = ? OR email = ? LIMIT 1', [username, email]);
  if (existing) {
    if (existing.username.toLowerCase() === username.toLowerCase()) throw conflict('USERNAME_TAKEN', 'This username is already taken');
    throw conflict('EMAIL_TAKEN', 'This email is already registered');
  }

  const result = await query(
    'INSERT INTO users (username, email, password_hash, display_name, role) VALUES (?, ?, ?, ?, ?)',
    [username, email, hashPassword(password), displayName, 'user'],
  );
  const user = await queryOne('SELECT * FROM users WHERE id = ?', [result.insertId]);
  const token = signAuthToken({ id: user.id, role: user.role, username: user.username });
  setAuthCookie(res, token);
  res.status(201).json({ user: publicUser(user), token });
}));

// POST /api/auth/login  (accepts username OR email in `identifier`/`username`/`email`)
authRouter.post('/login', authLimiter, asyncHandler(async (req, res) => {
  const identifier = String(req.body?.identifier || req.body?.username || req.body?.email || '').trim();
  const password = String(req.body?.password || '');
  if (!identifier || !password) throw badRequest('MISSING_CREDENTIALS', 'Please enter your username and password');

  const user = await queryOne('SELECT * FROM users WHERE username = ? OR email = ? LIMIT 1', [identifier, identifier.toLowerCase()]);
  // Always run a hash comparison to keep timing uniform for unknown users.
  const stored = user?.password_hash || 'scrypt$16384$8$1$00000000000000000000000000000000$00';
  const valid = verifyPassword(password, stored);
  if (!user || !valid) throw unauthorized('INVALID_CREDENTIALS', 'Incorrect username or password');
  if (!user.is_active) throw unauthorized('ACCOUNT_DISABLED', 'This account has been disabled');

  const token = signAuthToken({ id: user.id, role: user.role, username: user.username });
  setAuthCookie(res, token);
  res.json({ user: publicUser(user), token });
}));

// POST /api/auth/logout
authRouter.post('/logout', (req, res) => {
  clearAuthCookie(res);
  res.json({ ok: true });
});

// GET /api/auth/me
authRouter.get('/me', requireAuth, asyncHandler(async (req, res) => {
  const u = await queryOne('SELECT * FROM users WHERE id = ?', [req.user.id]);
  if (!u) throw unauthorized();
  const [stats] = await query(
    `SELECT (SELECT COUNT(*) FROM favorites WHERE user_id = ?) AS favorites,
            (SELECT COUNT(*) FROM playlists WHERE user_id = ?) AS playlists,
            (SELECT COUNT(*) FROM listening_history WHERE user_id = ?) AS history`,
    [u.id, u.id, u.id],
  );
  res.json({
    user: publicUser(u),
    stats: { favorites: Number(stats.favorites), playlists: Number(stats.playlists), history: Number(stats.history) },
  });
}));

// PATCH /api/auth/me – update profile
authRouter.patch('/me', requireAuth, asyncHandler(async (req, res) => {
  const displayName = req.body?.displayName !== undefined ? String(req.body.displayName).trim().slice(0, 80) : undefined;
  const avatarUrl = req.body?.avatarUrl !== undefined ? (req.body.avatarUrl ? String(req.body.avatarUrl).trim().slice(0, 500) : null) : undefined;
  if (displayName !== undefined && !displayName) throw badRequest('INVALID_DISPLAY_NAME', 'Display name cannot be empty');
  if (avatarUrl !== undefined && avatarUrl !== null && !/^(\/uploads\/|\/avatars\/|https?:\/\/)/.test(avatarUrl)) {
    throw badRequest('INVALID_AVATAR', 'Avatar URL must be an uploaded file or a valid URL');
  }
  const sets = [];
  const params = [];
  if (displayName !== undefined) { sets.push('display_name = ?'); params.push(displayName); }
  if (avatarUrl !== undefined) { sets.push('avatar_url = ?'); params.push(avatarUrl); }
  if (sets.length) {
    params.push(req.user.id);
    await query(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`, params);
  }
  const u = await queryOne('SELECT * FROM users WHERE id = ?', [req.user.id]);
  res.json({ user: publicUser(u) });
}));

// POST /api/auth/me/password – change password
authRouter.post('/me/password', requireAuth, authLimiter, asyncHandler(async (req, res) => {
  const currentPassword = String(req.body?.currentPassword || '');
  const newPassword = String(req.body?.newPassword || '');
  const u = await queryOne('SELECT * FROM users WHERE id = ?', [req.user.id]);
  if (!u?.password_hash || !verifyPassword(currentPassword, u.password_hash)) {
    throw badRequest('WRONG_PASSWORD', 'Current password is incorrect');
  }
  const pwErr = validatePassword(newPassword);
  if (pwErr === 'PASSWORD_TOO_SHORT') throw badRequest('PASSWORD_TOO_SHORT', 'Password must be at least 8 characters');
  if (pwErr) throw badRequest('PASSWORD_TOO_WEAK', 'Password must contain both letters and numbers');
  await query('UPDATE users SET password_hash = ? WHERE id = ?', [hashPassword(newPassword), req.user.id]);
  res.json({ ok: true });
}));

// ---------------------------------------------------------------------------
// Optional Google OAuth (enabled when GOOGLE_CLIENT_ID/SECRET are configured)
// ---------------------------------------------------------------------------
function googleConfigured() {
  return config.google.enabled;
}

authRouter.get('/google/status', (_req, res) => {
  res.json({ enabled: googleConfigured() });
});

authRouter.get('/google', (req, res) => {
  if (!googleConfigured()) {
    return res.status(503).json({ error: { code: 'GOOGLE_NOT_CONFIGURED', message: 'Google sign-in is not configured on this server' } });
  }
  const state = crypto.randomBytes(16).toString('hex');
  res.cookie('mv_oauth_state', state, { httpOnly: true, sameSite: 'lax', secure: config.auth.cookieSecure, maxAge: 10 * 60 * 1000, path: '/' });
  const params = new URLSearchParams({
    client_id: config.google.clientId,
    redirect_uri: config.google.redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  });
  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
});

authRouter.get('/google/callback', asyncHandler(async (req, res) => {
  if (!googleConfigured()) return res.redirect(`${config.clientOrigin}/login?error=google_not_configured`);
  const { code, state } = req.query;
  const expected = req.cookies?.mv_oauth_state;
  res.clearCookie('mv_oauth_state', { path: '/' });
  if (!code || !state || state !== expected) return res.redirect(`${config.clientOrigin}/login?error=google_state`);

  try {
    // 1) exchange code for tokens
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: String(code),
        client_id: config.google.clientId,
        client_secret: config.google.clientSecret,
        redirect_uri: config.google.redirectUri,
        grant_type: 'authorization_code',
      }),
    });
    if (!tokenRes.ok) throw new Error(`token exchange failed (${tokenRes.status})`);
    const tokens = await tokenRes.json();
    // 2) fetch profile
    const infoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    if (!infoRes.ok) throw new Error(`userinfo failed (${infoRes.status})`);
    const info = await infoRes.json();
    if (!info.sub || !info.email) throw new Error('missing profile fields');

    // 3) find or create user
    let user = await queryOne('SELECT * FROM users WHERE google_id = ? OR email = ? LIMIT 1', [info.sub, String(info.email).toLowerCase()]);
    if (!user) {
      let username = String(info.email).split('@')[0].replace(/[^a-zA-Z0-9_.-]/g, '').slice(0, 24) || 'listener';
      // ensure unique username
      const clash = await queryOne('SELECT id FROM users WHERE username = ?', [username]);
      if (clash) username = `${username}_${crypto.randomBytes(2).toString('hex')}`;
      const result = await query(
        'INSERT INTO users (username, email, password_hash, display_name, avatar_url, auth_provider, google_id) VALUES (?,?,?,?,?,?,?)',
        [username, String(info.email).toLowerCase(), null, info.name || username, info.picture || null, 'google', info.sub],
      );
      user = await queryOne('SELECT * FROM users WHERE id = ?', [result.insertId]);
    } else if (!user.google_id) {
      await query('UPDATE users SET google_id = ?, auth_provider = ? WHERE id = ?', [info.sub, user.auth_provider === 'local' ? 'local+google' : user.auth_provider, user.id]);
    }
    if (!user.is_active) return res.redirect(`${config.clientOrigin}/login?error=account_disabled`);
    const token = signAuthToken({ id: user.id, role: user.role, username: user.username });
    setAuthCookie(res, token);
    return res.redirect(`${config.clientOrigin}/auth/callback?token=${encodeURIComponent(token)}`);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[google oauth]', err.message);
    return res.redirect(`${config.clientOrigin}/login?error=google_failed`);
  }
}));
