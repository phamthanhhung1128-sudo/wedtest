#!/usr/bin/env node
/**
 * Create database + schema.
 *
 *   node src/db/init.js            (uses DB_* from server/.env)
 *
 * Safe to run repeatedly: every statement is CREATE TABLE IF NOT EXISTS.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import { config } from '../config.js';
import { schemaStatements } from './schema.js';

export async function ensureDatabase({ silent = false } = {}) {
  const log = (...a) => { if (!silent) console.log(...a); };
  const dbName = config.db.database;
  if (!/^[A-Za-z0-9_]+$/.test(dbName)) throw new Error(`Invalid DB_NAME: ${dbName}`);
  const baseOpts = {
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    socketPath: config.db.socketPath,
    multipleStatements: false,
  };
  // 1) connect without a database and create it
  const admin = await mysql.createConnection(baseOpts);
  try {
    await admin.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    log(`✓ database ready: ${dbName}`);
  } finally {
    await admin.end();
  }
  // 2) apply the schema on a fresh connection bound to the database
  //    (re-using changeUser() can drop credentials on some MySQL 5.7 setups)
  const conn = await mysql.createConnection({ ...baseOpts, database: dbName });
  try {
    for (const stmt of schemaStatements()) {
      await conn.query(stmt);
    }
    log('✓ schema applied');
  } finally {
    await conn.end();
  }
}

// Only run the CLI when executed directly (not when imported by seed.js).
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  ensureDatabase().catch((err) => {
    console.error('✗ database init failed:', err.message);
    if (err.code === 'ECONNREFUSED') {
      console.error('  → Is MySQL running? Check DB_HOST / DB_PORT in server/.env');
    }
    if (err.code === 'ER_ACCESS_DENIED_ERROR') {
      console.error('  → Check DB_USER / DB_PASSWORD in server/.env');
    }
    process.exit(1);
  });
}
