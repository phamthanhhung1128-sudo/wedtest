import { unauthorized, forbidden } from '../http/errors.js';
import { queryOne } from '../db/pool.js';
import { readToken, verifyAuthToken } from './tokens.js';

/**
 * Attach `req.user` (public fields) when a valid session exists.
 * Never throws – use `requireAuth` for protected routes.
 */
export async function attachUser(req, _res, next) {
  req.user = null;
  const token = readToken(req);
  if (!token) return next();
  try {
    const payload = verifyAuthToken(token);
    const user = await queryOne(
      'SELECT id, username, email, display_name, avatar_url, role, is_active, created_at FROM users WHERE id = ? LIMIT 1',
      [payload.sub],
    );
    if (user && user.is_active) {
      req.user = {
        id: Number(user.id),
        username: user.username,
        email: user.email,
        displayName: user.display_name,
        avatarUrl: user.avatar_url,
        role: user.role,
        createdAt: user.created_at,
      };
    }
  } catch {
    // invalid / expired token -> treated as anonymous
  }
  return next();
}

export function requireAuth(req, _res, next) {
  if (!req.user) return next(unauthorized('AUTH_REQUIRED', 'Please sign in to continue'));
  return next();
}

export function requireAdmin(req, _res, next) {
  if (!req.user) return next(unauthorized('AUTH_REQUIRED', 'Please sign in to continue'));
  if (req.user.role !== 'admin') return next(forbidden('ADMIN_REQUIRED', 'Administrator access is required'));
  return next();
}
