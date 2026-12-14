import crypto from 'node:crypto';

/**
 * Password hashing with scrypt (built into Node – no native deps).
 * Format: scrypt$N$r$p$saltHex$hashHex
 */
const N = 16384;
const R = 8;
const P = 1;
const KEYLEN = 64;

export function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(String(password), salt, KEYLEN, { N, r: R, p: P });
  return `scrypt$${N}$${R}$${P}$${salt.toString('hex')}$${hash.toString('hex')}`;
}

export function verifyPassword(password, stored) {
  try {
    const parts = String(stored || '').split('$');
    if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
    const [, nStr, rStr, pStr, saltHex, hashHex] = parts;
    const salt = Buffer.from(saltHex, 'hex');
    const expected = Buffer.from(hashHex, 'hex');
    const actual = crypto.scryptSync(String(password), salt, expected.length, {
      N: Number(nStr), r: Number(rStr), p: Number(pStr),
    });
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

/** Password policy: >= 8 chars, at least one letter and one number. */
export function validatePassword(password) {
  const p = String(password || '');
  if (p.length < 8) return 'PASSWORD_TOO_SHORT';
  if (!/[A-Za-z]/.test(p) || !/[0-9]/.test(p)) return 'PASSWORD_TOO_WEAK';
  if (p.length > 128) return 'PASSWORD_TOO_LONG';
  return null;
}
