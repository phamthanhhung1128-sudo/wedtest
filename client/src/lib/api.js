/**
 * Thin fetch wrapper for the MUSICVERSE API.
 * - Uses same-origin relative URLs (Vite proxies /api in dev, Express serves the SPA in prod)
 * - Sends the httpOnly session cookie via `credentials: 'include'`
 * - Normalises errors into `ApiError { status, code, message }`
 */

export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message || code || 'Request failed');
    this.name = 'ApiError';
    this.status = status;
    this.code = code || 'ERROR';
    this.details = details;
  }
}

const DEFAULT_TIMEOUT = 20000;

async function request(method, path, { body, signal, timeout = DEFAULT_TIMEOUT, isForm = false, headers = {} } = {}) {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeout);
  const onAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener('abort', onAbort, { once: true });
  }

  const opts = {
    method,
    credentials: 'include',
    signal: controller.signal,
    headers: { Accept: 'application/json', ...headers },
  };
  if (body !== undefined) {
    if (isForm) {
      opts.body = body; // FormData – let the browser set Content-Type
    } else {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
  }

  let res;
  try {
    res = await fetch(`/api${path}`, opts);
  } catch (err) {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', onAbort);
    if (signal?.aborted) {
      const e = new Error('Aborted');
      e.name = 'AbortError';
      throw e;
    }
    if (timedOut) throw new ApiError(0, 'TIMEOUT', 'Request timed out');
    throw new ApiError(0, 'NETWORK_ERROR', 'Network error');
  }
  clearTimeout(timer);
  if (signal) signal.removeEventListener('abort', onAbort);

  if (res.status === 204) return null;
  const contentType = res.headers.get('content-type') || '';
  let data = null;
  if (contentType.includes('application/json')) {
    try { data = await res.json(); } catch { data = null; }
  } else {
    const text = await res.text();
    data = text || null;
  }
  if (!res.ok) {
    const err = data && typeof data === 'object' ? data.error : null;
    throw new ApiError(res.status, err?.code || `HTTP_${res.status}`, err?.message || res.statusText || 'Request failed', err?.details);
  }
  return data;
}

const enc = encodeURIComponent;
const qs = (params) => {
  if (!params) return '';
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') sp.set(k, v);
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
};

export const api = {
  get: (path, opts) => request('GET', path, opts),
  post: (path, body, opts) => request('POST', path, { ...opts, body }),
  put: (path, body, opts) => request('PUT', path, { ...opts, body }),
  patch: (path, body, opts) => request('PATCH', path, { ...opts, body }),
  del: (path, body, opts) => request('DELETE', path, { ...opts, body }),
  postForm: (path, formData, opts) => request('POST', path, { ...opts, body: formData, isForm: true, timeout: 120000 }),

  // ---- Catalog ----
  home: (opts) => request('GET', '/home', opts),
  stats: (opts) => request('GET', '/stats/public', opts),
  songs: (params, opts) => request('GET', `/songs${qs(params)}`, opts),
  song: (slug, opts) => request('GET', `/songs/${enc(slug)}`, opts),
  lyrics: (slug, opts) => request('GET', `/songs/${enc(slug)}/lyrics`, opts),
  genres: (opts) => request('GET', '/genres', opts),
  genre: (slug, opts) => request('GET', `/genres/${enc(slug)}`, opts),
  artists: (params, opts) => request('GET', `/artists${qs(params)}`, opts),
  artist: (slug, opts) => request('GET', `/artists/${enc(slug)}`, opts),
  albums: (opts) => request('GET', '/albums', opts),
  album: (slug, opts) => request('GET', `/albums/${enc(slug)}`, opts),
  featuredPlaylists: (opts) => request('GET', '/playlists/featured', opts),
  featuredPlaylist: (id, opts) => request('GET', `/playlists/featured/${enc(id)}`, opts),
  search: (q, opts) => request('GET', `/search${qs({ q })}`, opts),
  trackPlay: (id, opts) => request('POST', `/tracks/${enc(id)}/play`, undefined, opts),

  // ---- Auth ----
  register: (payload, opts) => request('POST', '/auth/register', { ...opts, body: payload }),
  login: (payload, opts) => request('POST', '/auth/login', { ...opts, body: payload }),
  logout: (opts) => request('POST', '/auth/logout', undefined, opts),
  me: (opts) => request('GET', '/auth/me', opts),
  updateMe: (payload, opts) => request('PATCH', '/auth/me', { ...opts, body: payload }),
  changePassword: (payload, opts) => request('POST', '/auth/me/password', { ...opts, body: payload }),
  googleStatus: (opts) => request('GET', '/auth/google/status', opts),

  // ---- Personal library (signed in) ----
  favorites: (opts) => request('GET', '/me/favorites', opts),
  favoriteIds: (opts) => request('GET', '/me/favorites/ids', opts),
  addFavorite: (songId, opts) => request('POST', `/me/favorites/${enc(songId)}`, undefined, opts),
  removeFavorite: (songId, opts) => request('DELETE', `/me/favorites/${enc(songId)}`, undefined, opts),
  myPlaylists: (opts) => request('GET', '/me/playlists', opts),
  myPlaylist: (id, opts) => request('GET', `/me/playlists/${enc(id)}`, opts),
  createPlaylist: (payload, opts) => request('POST', '/me/playlists', { ...opts, body: payload }),
  updatePlaylist: (id, payload, opts) => request('PATCH', `/me/playlists/${enc(id)}`, { ...opts, body: payload }),
  deletePlaylist: (id, opts) => request('DELETE', `/me/playlists/${enc(id)}`, undefined, opts),
  addPlaylistSong: (id, songId, opts) => request('POST', `/me/playlists/${enc(id)}/songs`, { ...opts, body: { songId } }),
  removePlaylistSong: (id, songId, opts) => request('DELETE', `/me/playlists/${enc(id)}/songs/${enc(songId)}`, undefined, opts),
  reorderPlaylist: (id, songIds, opts) => request('PUT', `/me/playlists/${enc(id)}/order`, { ...opts, body: { songIds } }),
  history: (params, opts) => request('GET', `/me/history${qs(params)}`, opts),
  addHistory: (payload, opts) => request('POST', '/me/history', { ...opts, body: payload }),
  clearHistory: (opts) => request('DELETE', '/me/history', undefined, opts),
  deletePersonalData: (opts) => request('DELETE', '/me', { ...opts, body: { confirm: 'DELETE' } }),

  // ---- Admin ----
  adminStats: (opts) => request('GET', '/admin/stats', opts),
  adminSongs: (params, opts) => request('GET', `/admin/songs${qs(params)}`, opts),
  adminSong: (id, opts) => request('GET', `/admin/songs/${enc(id)}`, opts),
  adminCreateSong: (payload, opts) => request('POST', '/admin/songs', { ...opts, body: payload }),
  adminUpdateSong: (id, payload, opts) => request('PATCH', `/admin/songs/${enc(id)}`, { ...opts, body: payload }),
  adminDeleteSong: (id, opts) => request('DELETE', `/admin/songs/${enc(id)}`, undefined, opts),
  adminSetLyrics: (id, payload, opts) => request('PUT', `/admin/songs/${enc(id)}/lyrics`, { ...opts, body: payload }),
  adminGenres: (opts) => request('GET', '/admin/genres', opts),
  adminCreateGenre: (payload, opts) => request('POST', '/admin/genres', { ...opts, body: payload }),
  adminUpdateGenre: (id, payload, opts) => request('PATCH', `/admin/genres/${enc(id)}`, { ...opts, body: payload }),
  adminDeleteGenre: (id, opts) => request('DELETE', `/admin/genres/${enc(id)}`, undefined, opts),
  adminArtists: (opts) => request('GET', '/admin/artists', opts),
  adminCreateArtist: (payload, opts) => request('POST', '/admin/artists', { ...opts, body: payload }),
  adminUpdateArtist: (id, payload, opts) => request('PATCH', `/admin/artists/${enc(id)}`, { ...opts, body: payload }),
  adminDeleteArtist: (id, opts) => request('DELETE', `/admin/artists/${enc(id)}`, undefined, opts),
  adminAlbums: (opts) => request('GET', '/admin/albums', opts),
  adminCreateAlbum: (payload, opts) => request('POST', '/admin/albums', { ...opts, body: payload }),
  adminUpdateAlbum: (id, payload, opts) => request('PATCH', `/admin/albums/${enc(id)}`, { ...opts, body: payload }),
  adminDeleteAlbum: (id, opts) => request('DELETE', `/admin/albums/${enc(id)}`, undefined, opts),
  adminUsers: (params, opts) => request('GET', `/admin/users${qs(params)}`, opts),
  adminUpdateUser: (id, payload, opts) => request('PATCH', `/admin/users/${enc(id)}`, { ...opts, body: payload }),
  adminDeleteUser: (id, opts) => request('DELETE', `/admin/users/${enc(id)}`, undefined, opts),
  adminPlaylists: (opts) => request('GET', '/admin/playlists', opts),
  adminCreatePlaylist: (payload, opts) => request('POST', '/admin/playlists', { ...opts, body: payload }),
  adminUpdatePlaylist: (id, payload, opts) => request('PATCH', `/admin/playlists/${enc(id)}`, { ...opts, body: payload }),
  adminDeletePlaylist: (id, opts) => request('DELETE', `/admin/playlists/${enc(id)}`, undefined, opts),
  adminPlaylistSongs: (id, opts) => request('GET', `/admin/playlists/${enc(id)}/songs`, opts),
  adminAddPlaylistSong: (id, songId, opts) => request('POST', `/admin/playlists/${enc(id)}/songs`, { ...opts, body: { songId } }),
  adminRemovePlaylistSong: (id, songId, opts) => request('DELETE', `/admin/playlists/${enc(id)}/songs/${enc(songId)}`, undefined, opts),
  adminReorderPlaylist: (id, songIds, opts) => request('PUT', `/admin/playlists/${enc(id)}/order`, { ...opts, body: { songIds } }),
  adminContent: (opts) => request('GET', '/admin/content', opts),
  adminUpdateContent: (payload, opts) => request('PUT', '/admin/content', { ...opts, body: payload }),

  // ---- Uploads ----
  uploadImage: (file, onProgress, opts) => uploadWithProgress('/admin/upload/image', file, onProgress, opts),
  uploadAudio: (file, onProgress, opts) => uploadWithProgress('/admin/upload/audio', file, onProgress, opts),
};

/** XHR-based upload so we can report progress (fetch has no upload progress). */
function uploadWithProgress(path, file, onProgress, { signal } = {}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `/api${path}`);
    xhr.withCredentials = true;
    xhr.responseType = 'json';
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      const data = xhr.response;
      if (xhr.status >= 200 && xhr.status < 300) resolve(data);
      else {
        const err = data && data.error;
        reject(new ApiError(xhr.status, err?.code || `HTTP_${xhr.status}`, err?.message || 'Upload failed'));
      }
    };
    xhr.onerror = () => reject(new ApiError(0, 'NETWORK_ERROR', 'Network error during upload'));
    xhr.onabort = () => reject(new ApiError(0, 'ABORTED', 'Upload cancelled'));
    if (signal) signal.addEventListener('abort', () => xhr.abort(), { once: true });
    const fd = new FormData();
    fd.append('file', file);
    xhr.send(fd);
  });
}
