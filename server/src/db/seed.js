#!/usr/bin/env node
/**
 * Seed the MUSICVERSE database with the original catalogue, demo accounts,
 * featured playlists and home-page content.
 *
 *   node src/db/seed.js           # idempotent upsert
 *   node src/db/seed.js --reset   # wipe content tables first (keeps users)
 */
import { config } from '../config.js';
import { pool, withTransaction, closePool } from './pool.js';
import { ensureDatabase } from './init.js';
import { hashPassword } from '../auth/passwords.js';
import { ALBUMS, ARTISTS, FEATURED_PLAYLISTS, GENRES, HOME_CONTENT, SONGS } from './seed-data.js';

const args = new Set(process.argv.slice(2));
const RESET = args.has('--reset');

function lyricsToText(lines) {
  return Array.isArray(lines) ? lines.join('\n') : null;
}

async function upsertUser(conn, { username, email, password, displayName, role }) {
  const [rows] = await conn.execute('SELECT id FROM users WHERE username = ? OR email = ? LIMIT 1', [username, email]);
  if (rows.length) {
    return Number(rows[0].id);
  }
  const [res] = await conn.execute(
    'INSERT INTO users (username, email, password_hash, display_name, role, auth_provider) VALUES (?, ?, ?, ?, ?, ?)',
    [username, email, hashPassword(password), displayName, role, 'local'],
  );
  return Number(res.insertId);
}

async function main() {
  await ensureDatabase();
  const started = Date.now();
  await withTransaction(async (conn) => {
    if (RESET) {
      await conn.query('SET FOREIGN_KEY_CHECKS = 0');
      for (const t of ['song_lyrics', 'playlist_songs', 'playlists', 'favorites', 'listening_history', 'songs', 'albums', 'artists', 'genres', 'site_settings']) {
        await conn.query(`TRUNCATE TABLE \`${t}\``);
      }
      await conn.query('SET FOREIGN_KEY_CHECKS = 1');
    }

    // ---- accounts
    const adminId = await upsertUser(conn, {
      username: config.seed.adminUsername, email: config.seed.adminEmail, password: config.seed.adminPassword,
      displayName: 'MUSICVERSE Admin', role: 'admin',
    });
    const demoId = await upsertUser(conn, {
      username: config.seed.demoUsername, email: config.seed.demoEmail, password: config.seed.demoPassword,
      displayName: 'Demo Listener', role: 'user',
    });

    // ---- genres
    const genreIds = {};
    for (const g of GENRES) {
      const [existing] = await conn.execute('SELECT id FROM genres WHERE slug = ?', [g.slug]);
      if (existing.length) {
        genreIds[g.slug] = Number(existing[0].id);
        await conn.execute(
          `UPDATE genres SET name_vi=?, name_en=?, description_vi=?, description_en=?, color_from=?, color_to=?, icon=?, sort_order=? WHERE id=?`,
          [g.name_vi, g.name_en, g.description_vi, g.description_en, g.color_from, g.color_to, g.icon, g.sort_order, genreIds[g.slug]],
        );
      } else {
        const [res] = await conn.execute(
          `INSERT INTO genres (slug, name_vi, name_en, description_vi, description_en, color_from, color_to, icon, sort_order) VALUES (?,?,?,?,?,?,?,?,?)`,
          [g.slug, g.name_vi, g.name_en, g.description_vi, g.description_en, g.color_from, g.color_to, g.icon, g.sort_order],
        );
        genreIds[g.slug] = Number(res.insertId);
      }
    }

    // ---- artists
    const artistIds = {};
    for (const a of ARTISTS) {
      const [existing] = await conn.execute('SELECT id FROM artists WHERE slug = ?', [a.slug]);
      const avatarUrl = `/avatars/${a.avatar}`;
      if (existing.length) {
        artistIds[a.slug] = Number(existing[0].id);
        await conn.execute('UPDATE artists SET name=?, bio_vi=?, bio_en=?, avatar_url=?, is_featured=? WHERE id=?',
          [a.name, a.bio_vi, a.bio_en, avatarUrl, a.is_featured, artistIds[a.slug]]);
      } else {
        const [res] = await conn.execute(
          'INSERT INTO artists (slug, name, bio_vi, bio_en, avatar_url, is_featured) VALUES (?,?,?,?,?,?)',
          [a.slug, a.name, a.bio_vi, a.bio_en, avatarUrl, a.is_featured],
        );
        artistIds[a.slug] = Number(res.insertId);
      }
    }

    // ---- albums
    const albumIds = {};
    for (const al of ALBUMS) {
      const [existing] = await conn.execute('SELECT id FROM albums WHERE slug = ?', [al.slug]);
      const coverUrl = `/covers/${al.cover}`;
      if (existing.length) {
        albumIds[al.slug] = Number(existing[0].id);
        await conn.execute('UPDATE albums SET title=?, artist_id=?, genre_id=?, cover_url=?, release_year=?, album_type=? WHERE id=?',
          [al.title, artistIds[al.artist], genreIds[al.genre], coverUrl, al.release_year, al.album_type, albumIds[al.slug]]);
      } else {
        const [res] = await conn.execute(
          'INSERT INTO albums (slug, title, artist_id, genre_id, cover_url, release_year, album_type) VALUES (?,?,?,?,?,?,?)',
          [al.slug, al.title, artistIds[al.artist], genreIds[al.genre], coverUrl, al.release_year, al.album_type],
        );
        albumIds[al.slug] = Number(res.insertId);
      }
    }

    // ---- songs + lyrics
    const songIds = {};
    for (const s of SONGS) {
      const [existing] = await conn.execute('SELECT id FROM songs WHERE slug = ?', [s.slug]);
      const row = [
        s.title, artistIds[s.artist], albumIds[s.album], genreIds[s.genre], `/audio/${s.audio}`, `/covers/${s.cover}`,
        s.duration, s.bpm, s.key, s.language, s.release_date, s.plays || 0, s.likes || 0, s.is_featured ? 1 : 0, 1, 'original',
        'Original composition produced for MUSICVERSE',
      ];
      if (existing.length) {
        songIds[s.slug] = Number(existing[0].id);
        // keep live play counters from being overwritten on re-seed
        await conn.execute(
          `UPDATE songs SET title=?, artist_id=?, album_id=?, genre_id=?, audio_url=?, cover_url=?, duration_sec=?, bpm=?, musical_key=?, language=?, release_date=?, is_featured=?, is_published=?, license_type=?, license_note=? WHERE id=?`,
          [row[0], row[1], row[2], row[3], row[4], row[5], row[6], row[7], row[8], row[9], row[10], row[13], row[14], row[15], row[16], songIds[s.slug]],
        );
      } else {
        const [res] = await conn.execute(
          `INSERT INTO songs (slug, title, artist_id, album_id, genre_id, audio_url, cover_url, duration_sec, bpm, musical_key, language, release_date, plays, likes_count, is_featured, is_published, license_type, license_note) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          [s.slug, ...row],
        );
        songIds[s.slug] = Number(res.insertId);
      }
      for (const lang of ['vi', 'en']) {
        const text = lyricsToText(s.lyrics?.[lang]);
        if (text) {
          await conn.execute(
            `INSERT INTO song_lyrics (song_id, language, content, source) VALUES (?,?,?,?)
             ON DUPLICATE KEY UPDATE content = VALUES(content), source = VALUES(source)`,
            [songIds[s.slug], lang, text, 'original'],
          );
        } else {
          await conn.execute('DELETE FROM song_lyrics WHERE song_id = ? AND language = ?', [songIds[s.slug], lang]);
        }
      }
    }

    // ---- featured playlists (system-owned, user_id NULL)
    await conn.execute('DELETE FROM playlists WHERE is_featured = 1 AND user_id IS NULL');
    for (const p of FEATURED_PLAYLISTS) {
      const [res] = await conn.execute(
        'INSERT INTO playlists (user_id, name, description, is_public, is_featured) VALUES (NULL, ?, ?, 1, 1)',
        [p.name, p.description_en],
      );
      const pid = Number(res.insertId);
      let pos = 0;
      for (const slug of p.songs) {
        if (!songIds[slug]) continue;
        await conn.execute('INSERT INTO playlist_songs (playlist_id, song_id, position) VALUES (?,?,?)', [pid, songIds[slug], pos++]);
      }
    }

    // ---- demo user's personal data (so the logged-in demo feels alive)
    // default "Liked Songs" style playlist is created lazily by the UI instead;
    // here we only seed a starter playlist + a few history rows on first run.
    const [existingPlaylists] = await conn.execute('SELECT COUNT(*) AS n FROM playlists WHERE user_id = ?', [demoId]);
    if (Number(existingPlaylists[0].n) === 0) {
      const [res] = await conn.execute(
        'INSERT INTO playlists (user_id, name, description, is_public) VALUES (?,?,?,0)',
        [demoId, 'Thư giãn buổi tối', 'Danh sách phát khởi tạo cho tài khoản demo.'],
      );
      const pid = Number(res.insertId);
      let pos = 0;
      for (const slug of ['midnight-milk-tea', 'rain-window', 'silver-linings', 'cosmic-resonance']) {
        await conn.execute('INSERT INTO playlist_songs (playlist_id, song_id, position) VALUES (?,?,?)', [pid, songIds[slug], pos++]);
      }
    }
    const [existingFav] = await conn.execute('SELECT COUNT(*) AS n FROM favorites WHERE user_id = ?', [demoId]);
    if (Number(existingFav[0].n) === 0) {
      for (const slug of ['cosmic-resonance', 'neon-horizons', 'midnight-milk-tea', 'pulse-theory']) {
        await conn.execute('INSERT IGNORE INTO favorites (user_id, song_id) VALUES (?,?)', [demoId, songIds[slug]]);
      }
    }

    // ---- site settings (home page content)
    for (const [k, v] of Object.entries(HOME_CONTENT)) {
      await conn.execute(
        'INSERT INTO site_settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)',
        [k, String(v)],
      );
    }
    console.log('✓ seed complete: admins, demo user, catalogue, playlists, settings');
  });

  const [counts] = await pool.query(
    `SELECT (SELECT COUNT(*) FROM songs) AS songs, (SELECT COUNT(*) FROM artists) AS artists,
            (SELECT COUNT(*) FROM albums) AS albums, (SELECT COUNT(*) FROM genres) AS genres,
            (SELECT COUNT(*) FROM users) AS users, (SELECT COUNT(*) FROM playlists) AS playlists`,
  );
  console.log('📊', counts[0]);
  console.log(`⏱  done in ${Date.now() - started} ms`);
  console.log(`\nAdmin login : ${config.seed.adminUsername} / ${config.seed.adminPassword}`);
  console.log(`Demo login  : ${config.seed.demoUsername} / ${config.seed.demoPassword}`);
}

main()
  .catch((err) => {
    console.error('✗ seed failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePool().catch(() => {});
  });
