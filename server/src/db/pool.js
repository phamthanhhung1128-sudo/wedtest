import mysql from 'mysql2/promise';
import { config } from '../config.js';

/**
 * Shared MySQL connection pool.
 *
 * `dateStrings` keeps DATETIME values as ISO-ish strings instead of JS Dates so
 * the API always serialises them deterministically. `namedPlaceholders` is
 * disabled to keep queries explicit (`?` placeholders).
 */
export const pool = mysql.createPool({
  host: config.db.host,
  port: config.db.port,
  user: config.db.user,
  password: config.db.password,
  database: config.db.database,
  socketPath: config.db.socketPath,
  waitForConnections: true,
  connectionLimit: config.db.poolSize,
  queueLimit: 0,
  charset: 'utf8mb4_unicode_ci',
  timezone: 'Z',
  dateStrings: true,
  supportBigNumbers: true,
  bigNumberStrings: false,
  multipleStatements: false,
});

export async function query(sql, params = [], conn = pool) {
  if (config.db.debug) {
    // eslint-disable-next-line no-console
    console.log('[sql]', sql.replace(/\s+/g, ' ').trim(), params.length ? params : '');
  }
  const [rows] = await conn.execute(sql, params);
  return rows;
}

export async function queryOne(sql, params = [], conn = pool) {
  const rows = await query(sql, params, conn);
  return rows.length ? rows[0] : null;
}

export async function withTransaction(fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    try {
      await conn.rollback();
    } catch {
      /* rollback failure is non-fatal */
    }
    throw err;
  } finally {
    conn.release();
  }
}

export async function ping() {
  const conn = await pool.getConnection();
  try {
    await conn.ping();
    return true;
  } finally {
    conn.release();
  }
}

export async function closePool() {
  await pool.end();
}
