/**
 * Error helpers. Every API error is returned as:
 *   { error: { code, message, details? } }
 * `code` is a stable machine key used by the frontend for i18n.
 */
export class AppError extends Error {
  constructor(status, code, message, details = undefined) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.expose = true;
  }
}

export const badRequest = (code = 'BAD_REQUEST', message = 'Invalid request', details) => new AppError(400, code, message, details);
export const unauthorized = (code = 'UNAUTHORIZED', message = 'Authentication required') => new AppError(401, code, message);
export const forbidden = (code = 'FORBIDDEN', message = 'You do not have permission to perform this action') => new AppError(403, code, message);
export const notFound = (code = 'NOT_FOUND', message = 'Resource not found') => new AppError(404, code, message);
export const conflict = (code = 'CONFLICT', message = 'Resource already exists') => new AppError(409, code, message);
export const tooMany = (code = 'RATE_LIMITED', message = 'Too many requests') => new AppError(429, code, message);

/** Wrap an async route handler so rejected promises reach the error middleware. */
export const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/** Express error-handling middleware (must keep 4 args). */
export function errorHandler(err, req, res, _next) {
  if (res.headersSent) return;
  // mysql2 unique constraint -> conflict, FK constraint -> bad request
  if (err && err.code === 'ER_DUP_ENTRY') {
    const msg = String(err.sqlMessage || '');
    const field = /for key '([^']+)'/.exec(msg)?.[1] || '';
    const key = field.includes('email') ? 'EMAIL_TAKEN' : field.includes('username') ? 'USERNAME_TAKEN' : field.includes('slug') ? 'SLUG_TAKEN' : 'DUPLICATE';
    return res.status(409).json({ error: { code: key, message: 'Resource already exists' } });
  }
  if (err && (err.code === 'ER_NO_REFERENCED_ROW_2' || err.code === 'ER_ROW_IS_REFERENCED_2')) {
    return res.status(400).json({ error: { code: 'REFERENCE_ERROR', message: 'Referenced resource does not exist or is still in use' } });
  }
  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({ error: { code: 'PAYLOAD_TOO_LARGE', message: 'Request payload is too large' } });
  }
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ error: { code: 'INVALID_JSON', message: 'Request body is not valid JSON' } });
  }
  const status = Number(err?.status) || 500;
  const expose = err?.expose === true;
  if (!expose) {
    // eslint-disable-next-line no-console
    console.error('[error]', req.method, req.originalUrl, err);
  }
  res.status(status).json({
    error: {
      code: expose ? err.code || 'ERROR' : 'INTERNAL_ERROR',
      message: expose ? err.message : 'Unexpected server error',
      ...(expose && err.details ? { details: err.details } : {}),
    },
  });
}

export function notFoundHandler(req, res) {
  res.status(404).json({ error: { code: 'ROUTE_NOT_FOUND', message: `Route not found: ${req.method} ${req.originalUrl}` } });
}
