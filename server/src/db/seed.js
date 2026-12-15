#!/usr/bin/env node
// Create the initial administrator only. Existing content is never modified.
import { config } from '../config.js';
import { pool, closePool } from './pool.js';
import { ensureDatabase } from './init.js';
import { hashPassword } from '../auth/passwords.js';

try {
  if (process.argv.includes('--reset')) throw new Error('Reset is disabled to protect administrator uploads.');
  await ensureDatabase();
  const [rows] = await pool.execute('SELECT id FROM users WHERE username = ? OR email = ? LIMIT 1', [config.seed.adminUsername, config.seed.adminEmail]);
  if (!rows.length) {
    await pool.execute('INSERT INTO users (username,email,password_hash,display_name,role,auth_provider) VALUES (?,?,?,?,?,?)',
      [config.seed.adminUsername, config.seed.adminEmail, hashPassword(config.seed.adminPassword), 'Administrator', 'admin', 'local']);
    console.log('Administrator created. Change the password after first login.');
  } else console.log('Administrator account already exists; no changes made.');
} catch (err) {
  console.error('Seed failed:', err.message);
  process.exitCode = 1;
} finally { await closePool(); }
