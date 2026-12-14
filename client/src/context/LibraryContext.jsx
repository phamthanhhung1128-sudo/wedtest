import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
} from 'react';
import { api } from '../lib/api.js';
import { readJSON, writeJSON, getDeviceId } from '../lib/storage.js';
import { useAuth } from './AuthContext.jsx';
import { useToast } from './ToastContext.jsx';

const LibraryContext = createContext(null);

const GUEST_KEY = 'guestLibrary';
const EMPTY_GUEST = { favorites: [], playlists: [], history: [] };

function loadGuest() {
  const g = readJSON(GUEST_KEY, null);
  if (!g || typeof g !== 'object') return { ...EMPTY_GUEST };
  return {
    favorites: Array.isArray(g.favorites) ? g.favorites : [],
    playlists: Array.isArray(g.playlists) ? g.playlists : [],
    history: Array.isArray(g.history) ? g.history.slice(0, 200) : [],
  };
}

function saveGuest(g) {
  writeJSON(GUEST_KEY, g);
}

/**
 * Library = favorites + playlists + listening history.
 * - Signed in  → stored on the server (MySQL)
 * - Guest      → stored in localStorage on this device (persistent across reloads)
 * The public API of this context is identical for both modes so components
 * don't need to care which backend is active.
 */
export function LibraryProvider({ children }) {
  const { user, isAuthenticated, refreshMe, logout } = useAuth();
  const toast = useToast();

  const [favIds, setFavIds] = useState(() => new Set());
  const [favSongs, setFavSongs] = useState([]);
  const [playlists, setPlaylists] = useState([]);
  const [history, setHistory] = useState([]);
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState({ favorites: false, playlists: false, history: false });

  const guestRef = useRef(loadGuest());
  const wasAuthed = useRef(false);

  // ---------------------------------------------------------------------
  // Load library whenever auth state changes
  // ---------------------------------------------------------------------
  const loadAll = useCallback(async () => {
    if (isAuthenticated) {
      setLoading({ favorites: true, playlists: true, history: true });
      try {
        const [idsRes, favRes, plRes, histRes] = await Promise.all([
          api.favoriteIds().catch(() => ({ ids: [] })),
          api.favorites().catch(() => ({ items: [] })),
          api.myPlaylists().catch(() => ({ items: [] })),
          api.history({ limit: 100 }).catch(() => ({ items: [] })),
        ]);
        setFavIds(new Set(idsRes.ids || []));
        setFavSongs(favRes.items || []);
        setPlaylists(plRes.items || []);
        setHistory(histRes.items || []);
      } finally {
        setLoading({ favorites: false, playlists: false, history: false });
      }
    } else {
      const g = guestRef.current;
      setFavIds(new Set(g.favorites));
      setPlaylists(g.playlists);
      setHistory(g.history);
    }
    setReady(true);
  }, [isAuthenticated]);

  useEffect(() => {
    wasAuthed.current = isAuthenticated;
    loadAll();
  }, [isAuthenticated, loadAll]);

  const persistGuest = useCallback(() => {
    saveGuest(guestRef.current);
  }, []);

  // Re-fetch favorites list when auth user changes (for the favorites page)
  const refreshFavorites = useCallback(async () => {
    if (isAuthenticated) {
      const res = await api.favorites();
      setFavSongs(res.items || []);
      setFavIds(new Set((res.items || []).map((s) => s.id)));
      return res.items || [];
    }
    return null;
  }, [isAuthenticated]);

  // ---------------------------------------------------------------------
  // Favorites
  // ---------------------------------------------------------------------
  const isFavorite = useCallback((songId) => favIds.has(Number(songId)), [favIds]);

  const toggleFavorite = useCallback(async (song) => {
    const id = Number(song.id);
    const currently = favIds.has(id);
    if (isAuthenticated) {
      // optimistic update
      setFavIds((prev) => {
        const next = new Set(prev);
        if (currently) next.delete(id); else next.add(id);
        return next;
      });
      setFavSongs((list) => (currently ? list.filter((s) => s.id !== id) : [{ ...song, isFavorite: true }, ...list]));
      try {
        if (currently) await api.removeFavorite(id);
        else await api.addFavorite(id);
        refreshMe().catch(() => {});
        return !currently;
      } catch (err) {
        // rollback
        setFavIds((prev) => {
          const next = new Set(prev);
          if (currently) next.add(id); else next.delete(id);
          return next;
        });
        setFavSongs((list) => (currently ? [{ ...song, isFavorite: true }, ...list] : list.filter((s) => s.id !== id)));
        toast.apiError(err);
        throw err;
      }
    }
    // guest mode
    const g = guestRef.current;
    if (currently) {
      g.favorites = g.favorites.filter((x) => x !== id);
    } else {
      g.favorites = [id, ...g.favorites.filter((x) => x !== id)];
    }
    persistGuest();
    setFavIds(new Set(g.favorites));
    return !currently;
  }, [favIds, isAuthenticated, persistGuest, refreshMe, toast]);

  // ---------------------------------------------------------------------
  // Playlists
  // ---------------------------------------------------------------------
  const createPlaylist = useCallback(async ({ name, description = '', isPublic = false }) => {
    if (isAuthenticated) {
      const res = await api.createPlaylist({ name, description, isPublic });
      setPlaylists((list) => [res.playlist, ...list]);
      return { ...res.playlist, songs: [] };
    }
    const p = {
      id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name,
      description,
      isPublic: Boolean(isPublic),
      isFeatured: false,
      isOwner: true,
      songCount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      songs: [],
    };
    const g = guestRef.current;
    g.playlists = [p, ...g.playlists];
    persistGuest();
    setPlaylists(g.playlists.map(({ songs, ...rest }) => ({ ...rest, songCount: songs.length })));
    return p;
  }, [isAuthenticated, persistGuest]);

  const updatePlaylist = useCallback(async (id, patch) => {
    if (isAuthenticated) {
      const res = await api.updatePlaylist(id, patch);
      setPlaylists((list) => list.map((p) => (p.id === Number(id) ? { ...p, ...res.playlist, songCount: p.songCount } : p)));
      return res.playlist;
    }
    const g = guestRef.current;
    g.playlists = g.playlists.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: new Date().toISOString() } : p));
    persistGuest();
    setPlaylists(g.playlists.map(({ songs, ...rest }) => ({ ...rest, songCount: songs.length })));
    return g.playlists.find((p) => p.id === id);
  }, [isAuthenticated, persistGuest]);

  const deletePlaylist = useCallback(async (id) => {
    if (isAuthenticated) {
      await api.deletePlaylist(id);
      setPlaylists((list) => list.filter((p) => p.id !== Number(id)));
      return;
    }
    const g = guestRef.current;
    g.playlists = g.playlists.filter((p) => p.id !== id);
    persistGuest();
    setPlaylists(g.playlists.map(({ songs, ...rest }) => ({ ...rest, songCount: songs.length })));
  }, [isAuthenticated, persistGuest]);

  const getPlaylist = useCallback(async (id) => {
    if (isAuthenticated) {
      const res = await api.myPlaylist(id);
      return { ...res.playlist, songs: res.songs || [] };
    }
    const p = guestRef.current.playlists.find((x) => x.id === id);
    if (!p) return null;
    return { ...p, songCount: (p.songs || []).length };
  }, [isAuthenticated]);

  // Fetch full song objects for guest playlist entries
  const hydrateGuestSongs = useCallback(async (songs) => {
    if (!songs.length) return [];
    const ids = songs.map((s) => s.id);
    // fetch missing ones in one request
    const res = await api.songs({ ids: ids.join(','), limit: Math.min(100, ids.length) });
    const byId = new Map((res.items || []).map((s) => [s.id, s]));
    return songs.map((s) => byId.get(s.id)).filter(Boolean);
  }, []);

  const addSongToPlaylist = useCallback(async (playlistId, song) => {
    if (isAuthenticated) {
      await api.addPlaylistSong(playlistId, song.id);
      setPlaylists((list) => list.map((p) => (p.id === Number(playlistId) ? { ...p, songCount: (p.songCount || 0) + 1 } : p)));
      return;
    }
    const g = guestRef.current;
    g.playlists = g.playlists.map((p) => {
      if (p.id !== playlistId) return p;
      const songs = p.songs || [];
      if (songs.some((s) => Number(s.id) === Number(song.id))) {
        const err = new Error('SONG_ALREADY_IN_PLAYLIST');
        err.code = 'SONG_ALREADY_IN_PLAYLIST';
        throw err;
      }
      const entry = {
        id: song.id, slug: song.slug, title: song.title, coverUrl: song.coverUrl, audioUrl: song.audioUrl,
        durationSec: song.durationSec, bpm: song.bpm, language: song.language, plays: song.plays,
        likesCount: song.likesCount, releaseDate: song.releaseDate, isFeatured: song.isFeatured,
        artist: song.artist, album: song.album, genre: song.genre,
      };
      return { ...p, songs: [...songs, entry], updatedAt: new Date().toISOString() };
    });
    persistGuest();
    setPlaylists(g.playlists.map(({ songs, ...rest }) => ({ ...rest, songCount: songs.length })));
  }, [isAuthenticated, persistGuest]);

  const removeSongFromPlaylist = useCallback(async (playlistId, songId) => {
    if (isAuthenticated) {
      await api.removePlaylistSong(playlistId, songId);
      setPlaylists((list) => list.map((p) => (p.id === Number(playlistId) ? { ...p, songCount: Math.max(0, (p.songCount || 1) - 1) } : p)));
      return;
    }
    const g = guestRef.current;
    g.playlists = g.playlists.map((p) => (p.id === playlistId ? { ...p, songs: (p.songs || []).filter((s) => Number(s.id) !== Number(songId)), updatedAt: new Date().toISOString() } : p));
    persistGuest();
    setPlaylists(g.playlists.map(({ songs, ...rest }) => ({ ...rest, songCount: songs.length })));
  }, [isAuthenticated, persistGuest]);

  const reorderPlaylist = useCallback(async (playlistId, songIds) => {
    if (isAuthenticated) {
      await api.reorderPlaylist(playlistId, songIds);
      return;
    }
    const g = guestRef.current;
    g.playlists = g.playlists.map((p) => {
      if (p.id !== playlistId) return p;
      const byId = new Map((p.songs || []).map((s) => [Number(s.id), s]));
      const songs = songIds.map((id) => byId.get(Number(id))).filter(Boolean);
      return { ...p, songs, updatedAt: new Date().toISOString() };
    });
    persistGuest();
  }, [isAuthenticated, persistGuest]);

  const addSongsToPlaylist = useCallback(async (playlistId, songs) => {
    let added = 0;
    for (const song of songs) {
      try {
        // eslint-disable-next-line no-await-in-loop
        await addSongToPlaylist(playlistId, song);
        added += 1;
      } catch (err) {
        if (err?.code !== 'SONG_ALREADY_IN_PLAYLIST' && err?.status !== 409) throw err;
      }
    }
    return added;
  }, [addSongToPlaylist]);

  // ---------------------------------------------------------------------
  // History
  // ---------------------------------------------------------------------
  const recordPlay = useCallback(async (song, { msPlayed = 0, completed = false } = {}) => {
    if (isAuthenticated) {
      try {
        await api.addHistory({ songId: song.id, msPlayed, completed });
        // update local history list for instant display
        setHistory((list) => {
          const entry = { ...song, historyId: `tmp-${Date.now()}`, playedAt: new Date().toISOString(), isFavorite: favIds.has(Number(song.id)) };
          const rest = list.filter((s) => s.id !== song.id);
          return [entry, ...rest].slice(0, 100);
        });
      } catch { /* history is best-effort */ }
      return;
    }
    const g = guestRef.current;
    const entry = {
      id: song.id, slug: song.slug, title: song.title, coverUrl: song.coverUrl, audioUrl: song.audioUrl,
      durationSec: song.durationSec, bpm: song.bpm, language: song.language, plays: song.plays,
      likesCount: song.likesCount, releaseDate: song.releaseDate, isFeatured: song.isFeatured,
      artist: song.artist, album: song.album, genre: song.genre,
      playedAt: new Date().toISOString(), msPlayed,
    };
    g.history = [entry, ...g.history.filter((s) => Number(s.id) !== Number(song.id))].slice(0, 200);
    persistGuest();
    setHistory(g.history);
  }, [isAuthenticated, persistGuest, favIds]);

  const clearHistory = useCallback(async () => {
    if (isAuthenticated) {
      await api.clearHistory();
      setHistory([]);
      return;
    }
    const g = guestRef.current;
    g.history = [];
    persistGuest();
    setHistory([]);
  }, [isAuthenticated, persistGuest]);

  // ---------------------------------------------------------------------
  // Data export / deletion (settings & profile pages)
  // ---------------------------------------------------------------------
  const erasePersonalData = useCallback(async () => {
    if (isAuthenticated) {
      await api.deletePersonalData();
      setFavIds(new Set());
      setFavSongs([]);
      setPlaylists([]);
      setHistory([]);
      refreshMe().catch(() => {});
      return;
    }
    const g = guestRef.current;
    g.favorites = [];
    g.playlists = [];
    g.history = [];
    persistGuest();
    setFavIds(new Set());
    setFavSongs([]);
    setPlaylists([]);
    setHistory([]);
  }, [isAuthenticated, persistGuest, refreshMe]);

  const exportLibrary = useCallback(async () => {
    const base = {
      exportedAt: new Date().toISOString(),
      account: user ? { username: user.username, email: user.email, displayName: user.displayName } : null,
      deviceId: getDeviceId(),
    };
    if (isAuthenticated) {
      const fav = favSongs.length ? favSongs : (await api.favorites().catch(() => ({ items: [] }))).items || [];
      const pls = [];
      for (const p of playlists) {
        try {
          // eslint-disable-next-line no-await-in-loop
          const full = await api.myPlaylist(p.id);
          pls.push({ ...full.playlist, songs: full.songs });
        } catch { pls.push(p); }
      }
      return { ...base, favorites: fav, playlists: pls, history };
    }
    const favSongsGuest = await hydrateGuestSongs(guestRef.current.favorites.map((id) => ({ id }))).catch(() => []);
    const otherIds = new Set();
    guestRef.current.playlists.forEach((p) => (p.songs || []).forEach((s) => otherIds.add(Number(s.id))));
    const extra = await hydrateGuestSongs([...otherIds].map((id) => ({ id }))).catch(() => []);
    const byId = new Map(extra.map((s) => [s.id, s]));
    return {
      ...base,
      favorites: favSongsGuest,
      playlists: guestRef.current.playlists.map((p) => ({ ...p, songs: (p.songs || []).map((s) => byId.get(Number(s.id)) || s) })),
      history: guestRef.current.history,
    };
  }, [isAuthenticated, user, favSongs, playlists, history, hydrateGuestSongs]);

  // Called right after a login/register: move guest data up to the account (best-effort).
  const mergeGuestIntoAccount = useCallback(async () => {
    const g = guestRef.current;
    if (!g.favorites.length && !g.playlists.length) return;
    try {
      for (const id of g.favorites) {
        // eslint-disable-next-line no-await-in-loop
        await api.addFavorite(id).catch(() => {});
      }
      for (const p of g.playlists) {
        // eslint-disable-next-line no-await-in-loop
        const created = await api.createPlaylist({ name: p.name, description: p.description || '', isPublic: false }).catch(() => null);
        if (created?.playlist?.id) {
          for (const s of p.songs || []) {
            // eslint-disable-next-line no-await-in-loop
            await api.addPlaylistSong(created.playlist.id, s.id).catch(() => {});
          }
        }
      }
      guestRef.current = { favorites: [], playlists: [], history: [] };
      persistGuest();
      await loadAll();
      refreshMe().catch(() => {});
    } catch { /* merging is best effort */ }
  }, [loadAll, persistGuest, refreshMe]);

  const value = useMemo(() => ({
    ready,
    loading,
    isSignedIn: isAuthenticated,
    favIds,
    favSongs,
    playlists,
    history,
    isFavorite,
    toggleFavorite,
    refreshFavorites,
    createPlaylist,
    updatePlaylist,
    deletePlaylist,
    getPlaylist,
    addSongToPlaylist,
    addSongsToPlaylist,
    removeSongFromPlaylist,
    reorderPlaylist,
    recordPlay,
    clearHistory,
    erasePersonalData,
    exportLibrary,
    mergeGuestIntoAccount,
    hydrateGuestSongs,
    reload: loadAll,
  }), [
    ready, loading, isAuthenticated, favIds, favSongs, playlists, history, isFavorite, toggleFavorite, refreshFavorites,
    createPlaylist, updatePlaylist, deletePlaylist, getPlaylist, addSongToPlaylist, addSongsToPlaylist, removeSongFromPlaylist,
    reorderPlaylist, recordPlay, clearHistory, erasePersonalData, exportLibrary, mergeGuestIntoAccount, hydrateGuestSongs, loadAll,
  ]);

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>;
}

export function useLibrary() {
  const ctx = useContext(LibraryContext);
  if (!ctx) throw new Error('useLibrary must be used inside LibraryProvider');
  return ctx;
}
