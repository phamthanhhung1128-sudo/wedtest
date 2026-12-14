import jwt from 'jsonwebtoken';
import { config } from '../config.js';

export function signAuthToken(user) {
  return jwt.sign(
    { sub: user.id, role: user.role, username: user.username },
    config.auth.jwtSecret,
    { expiresIn: config.auth.jwtExpiresIn, issuer: 'musicverse' },
  );
}

export function verifyAuthToken(token) {
  return jwt.verify(token, config.auth.jwtSecret, { issuer: 'musicverse' });
}

export function setAuthCookie(res, token) {
  res.cookie(config.auth.cookieName, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.auth.cookieSecure,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

export function clearAuthCookie(res) {
  res.clearCookie(config.auth.cookieName, { path: '/', httpOnly: true, sameSite: 'lax', secure: config.auth.cookieSecure });
}

/** Extract the token from the Authorization header or the auth cookie. */
export function readToken(req) {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) return header.slice(7).trim();
  if (req.cookies && req.cookies[config.auth.cookieName]) return req.cookies[config.auth.cookieName];
  return null;
}
