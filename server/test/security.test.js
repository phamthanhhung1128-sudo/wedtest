import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { closePool } from '../src/db/pool.js';

let server, base;
before(async () => {
  server = createApp().listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  await new Promise(resolve => server.close(resolve));
  await closePool();
});

test('protected content creation rejects anonymous requests', async () => {
  for (const path of ['/api/forum/posts', '/api/forum/posts/1/comments', '/api/movies', '/api/movies/upload', '/api/admin/songs']) {
    const response = await fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    assert.equal(response.status, 401, path);
    assert.equal((await response.json()).error.code, 'AUTH_REQUIRED');
  }
});

test('admin-only deletion requires a session', async () => {
  for (const path of ['/api/forum/posts/1', '/api/forum/comments/1', '/api/movies/1']) {
    const response = await fetch(base + path, { method: 'DELETE' });
    assert.equal(response.status, 401, path);
  }
});

test('unknown API paths return JSON 404 rather than the SPA', async () => {
  const response = await fetch(base + '/api/nonexistent-route');
  assert.equal(response.status, 404);
  assert.equal((await response.json()).error.code, 'ROUTE_NOT_FOUND');
});
