import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
} from 'react';
import { audioEngine } from '../player/audioEngine.js';
import { api } from '../lib/api.js';
import { readJSON, writeJSON } from '../lib/storage.js';
import { useToast } from './ToastContext.jsx';
import { useLibrary } from './LibraryContext.jsx';
import { useSettings } from './SettingsContext.jsx';
import { getLang, translate } from '../i18n/index.js';

const PlayerContext = createContext(null);

const STORAGE_KEY = 'player';
/** Keep the persisted queue small so localStorage stays light. */
function slimSong(s) {
  if (!s) return null;
  return {
    id: s.id, slug: s.slug, title: s.title, audioUrl: s.audioUrl, coverUrl: s.coverUrl,
    durationSec: s.durationSec, bpm: s.bpm, language: s.language, plays: s.plays,
    likesCount: s.likesCount, releaseDate: s.releaseDate, isFeatured: s.isFeatured,
    artist: s.artist ? { id: s.artist.id, slug: s.artist.slug, name: s.artist.name, avatarUrl: s.artist.avatarUrl } : null,
    album: s.album ? { id: s.album.id, slug: s.album.slug, title: s.album.title, coverUrl: s.album.coverUrl } : null,
    genre: s.genre ? { id: s.genre.id, slug: s.genre.slug, nameVi: s.genre.nameVi, nameEn: s.genre.nameEn, colorFrom: s.genre.colorFrom, colorTo: s.genre.colorTo } : null,
  };
}

function shuffleIndices(n, first = 0) {
  const arr = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  if (n > 0 && arr[0] !== first) {
    const k = arr.indexOf(first);
    if (k > 0) { [arr[0], arr[k]] = [arr[k], arr[0]]; }
  }
  return arr;
}

function loadPersisted() {
  const p = readJSON(STORAGE_KEY, null);
  if (!p || typeof p !== 'object') return null;
  return {
    queue: Array.isArray(p.queue) ? p.queue.filter(Boolean) : [],
    index: Number.isInteger(p.index) ? p.index : 0,
    time: Number(p.time) || 0,
    shuffle: Boolean(p.shuffle),
    repeat: ['off', 'all', 'one'].includes(p.repeat) ? p.repeat : 'off',
    volume: typeof p.volume === 'number' ? p.volume : null,
    muted: Boolean(p.muted),
    context: p.context && typeof p.context === 'object' ? p.context : null,
  };
}

export function PlayerProvider({ children }) {
  const toast = useToast();
  const library = useLibrary();
  const { settings, update: updateSettings } = useSettings();

  const persistedRef = useRef(loadPersisted());
  const persisted = persistedRef.current;

  const initialVolume = persisted?.volume ?? settings.volume ?? 0.8;

  const [queue, setQueue] = useState(() => (persisted?.queue || []).map(slimSong).filter(Boolean));
  const [index, setIndex] = useState(() => {
    if (!persisted?.queue?.length) return -1;
    return Math.min(Math.max(0, persisted.index), persisted.queue.length - 1);
  });
  const [context, setContext] = useState(persisted?.context || null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [currentTime, setCurrentTime] = useState(() => persisted?.time || 0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [shuffle, setShuffle] = useState(Boolean(persisted?.shuffle));
  const [repeat, setRepeat] = useState(persisted?.repeat || 'off');
  const [volume, setVolumeState] = useState(initialVolume);
  const [muted, setMutedState] = useState(Boolean(persisted?.muted));
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [error, setError] = useState(null);
  const [shuffleOrder, setShuffleOrder] = useState([]);
  const [lyrics, setLyrics] = useState({ loading: false, data: null, slug: null });
  const [needsGesture, setNeedsGesture] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);

  // refs mirroring state for event handlers
  const queueRef = useRef(queue);
  const indexRef = useRef(index);
  const shuffleRef = useRef(shuffle);
  const repeatRef = useRef(repeat);
  const orderRef = useRef(shuffleOrder);
  const volumeRef = useRef(volume);
  const mutedRef = useRef(muted);
  const loadedSrcRef = useRef('');
  const playRecordedRef = useRef(null); // song id for which a play was already recorded
  const loadTokenRef = useRef(0);
  const pendingSeekRef = useRef(null);
  const historyRecordedRef = useRef(null);

  useEffect(() => { queueRef.current = queue; }, [queue]);
  useEffect(() => { indexRef.current = index; }, [index]);
  useEffect(() => { shuffleRef.current = shuffle; }, [shuffle]);
  useEffect(() => { repeatRef.current = repeat; }, [repeat]);
  useEffect(() => { orderRef.current = shuffleOrder; }, [shuffleOrder]);
  useEffect(() => { volumeRef.current = volume; }, [volume]);
  useEffect(() => { mutedRef.current = muted; }, [muted]);

  const currentSong = index >= 0 && index < queue.length ? queue[index] : null;

  // ---------------------------------------------------------------------
  // Persist player state (queue, position, modes) so a reload restores it
  // ---------------------------------------------------------------------
  const persist = useCallback(() => {
    writeJSON(STORAGE_KEY, {
      queue: queueRef.current.map(slimSong),
      index: indexRef.current,
      time: audioEngine.currentTime || 0,
      shuffle: shuffleRef.current,
      repeat: repeatRef.current,
      volume: volumeRef.current,
      muted: mutedRef.current,
      context: context || null,
    });
  }, [context]);

  useEffect(() => {
    // save on any meaningful change
    persist();
  }, [queue, index, shuffle, repeat, volume, muted, context, persist]);

  useEffect(() => {
    // save position periodically + when leaving the page
    const saveTime = () => persist();
    const id = setInterval(() => { if (!audioEngine.paused) saveTime(); }, 3000);
    window.addEventListener('pagehide', saveTime);
    document.addEventListener('visibilitychange', saveTime);
    return () => {
      clearInterval(id);
      window.removeEventListener('pagehide', saveTime);
      document.removeEventListener('visibilitychange', saveTime);
      saveTime();
    };
  }, [persist]);

  // ---------------------------------------------------------------------
  // Audio element wiring
  // ---------------------------------------------------------------------
  useEffect(() => {
    const a = audioEngine.audio;
    if (!a) return undefined;

    const onPlay = () => { setIsPlaying(true); setError(null); setNeedsGesture(false); audioEngine.setPlaybackState('playing'); };
    const onPause = () => { setIsPlaying(false); audioEngine.setPlaybackState('paused'); persist(); };
    const onWaiting = () => setIsLoading(true);
    const onCanPlay = () => setIsLoading(false);
    const onPlaying = () => { setIsLoading(false); setIsPlaying(true); };
    const onLoadedMetadata = () => {
      setDuration(audioEngine.duration);
      setIsLoading(false);
      if (pendingSeekRef.current !== null) {
        const t = pendingSeekRef.current;
        pendingSeekRef.current = null;
        audioEngine.seek(t);
        setCurrentTime(t);
      }
    };
    const onDurationChange = () => setDuration(audioEngine.duration);
    const onProgress = () => {
      try {
        if (a.buffered.length) setBuffered(a.buffered.end(a.buffered.length - 1));
      } catch { /* ignore */ }
    };
    const onEnded = () => { handleEndedRef.current?.(); };
    const onError = () => {
      setIsLoading(false);
      setIsPlaying(false);
      const code = a.error?.code;
      const err = { code: code === 4 ? 'UNSUPPORTED_SOURCE' : 'MEDIA_ERROR' };
      setError(err);
      const lang = getLang();
      toast.error(err.code === 'UNSUPPORTED_SOURCE' ? translate(lang, 'player.playbackError') : translate(lang, 'player.networkError'));
    };
    const onVolumeChange = () => {
      setMutedState(a.muted);
    };

    a.addEventListener('play', onPlay);
    a.addEventListener('pause', onPause);
    a.addEventListener('waiting', onWaiting);
    a.addEventListener('canplay', onCanPlay);
    a.addEventListener('playing', onPlaying);
    a.addEventListener('loadedmetadata', onLoadedMetadata);
    a.addEventListener('durationchange', onDurationChange);
    a.addEventListener('progress', onProgress);
    a.addEventListener('ended', onEnded);
    a.addEventListener('error', onError);
    a.addEventListener('volumechange', onVolumeChange);
    return () => {
      a.removeEventListener('play', onPlay);
      a.removeEventListener('pause', onPause);
      a.removeEventListener('waiting', onWaiting);
      a.removeEventListener('canplay', onCanPlay);
      a.removeEventListener('playing', onPlaying);
      a.removeEventListener('loadedmetadata', onLoadedMetadata);
      a.removeEventListener('durationchange', onDurationChange);
      a.removeEventListener('progress', onProgress);
      a.removeEventListener('ended', onEnded);
      a.removeEventListener('error', onError);
      a.removeEventListener('volumechange', onVolumeChange);
    };
  }, [persist, toast]);

  // Smooth progress updates (4 Hz via timeupdate + 250 ms timer while playing)
  useEffect(() => {
    const a = audioEngine.audio;
    if (!a) return undefined;
    const onTime = () => setCurrentTime(a.currentTime || 0);
    a.addEventListener('timeupdate', onTime);
    a.addEventListener('seeked', onTime);
    const id = setInterval(() => {
      if (!a.paused) setCurrentTime(a.currentTime || 0);
    }, 250);
    return () => {
      a.removeEventListener('timeupdate', onTime);
      a.removeEventListener('seeked', onTime);
      clearInterval(id);
    };
  }, []);

  // Apply volume / mute / preload from settings
  useEffect(() => {
    audioEngine.setVolume(volume);
    audioEngine.setMuted(muted);
  }, [volume, muted]);

  useEffect(() => {
    const preload = settings.quality === 'saver' ? 'none' : settings.quality === 'high' ? 'auto' : 'metadata';
    audioEngine.setPreload(preload);
  }, [settings.quality]);

  // initial volume from persisted state (apply once on mount)
  useEffect(() => {
    audioEngine.setVolume(volumeRef.current);
    audioEngine.setMuted(mutedRef.current);
  }, []);

  // ---------------------------------------------------------------------
  // Loading + playing a queue item
  // ---------------------------------------------------------------------
  const loadAndPlay = useCallback(async (song, { startAt = 0, autoplay = true } = {}) => {
    if (!song?.audioUrl) return;
    const token = ++loadTokenRef.current;
    setError(null);
    setNeedsGesture(false);
    setIsLoading(true);
    setBuffered(0);
    pendingSeekRef.current = startAt > 0.5 ? startAt : null;
    try {
      if (loadedSrcRef.current !== song.audioUrl) {
        loadedSrcRef.current = song.audioUrl;
        await audioEngine.load(song.audioUrl, { autoplay: false });
      }
      if (token !== loadTokenRef.current) return; // superseded by a newer load
      setDuration(audioEngine.duration || song.durationSec || 0);
      audioEngine.setVolume(volumeRef.current);
      audioEngine.setMuted(mutedRef.current);
      if (startAt > 0.5 && pendingSeekRef.current === null) {
        audioEngine.seek(startAt);
        setCurrentTime(startAt);
      }
      if (autoplay) {
        try {
          await audioEngine.play();
        } catch (err) {
          if (token !== loadTokenRef.current) return;
          if (err?.name === 'NotAllowedError') {
            setNeedsGesture(true);
            setIsPlaying(false);
            toast.info(translate(getLang(), 'player.autoplayBlocked'));
          } else if (err?.name !== 'AbortError') {
            throw err;
          }
        }
      }
    } catch (err) {
      if (token !== loadTokenRef.current) return;
      setIsLoading(false);
      setIsPlaying(false);
      setError({ code: err?.message === 'UNSUPPORTED_SOURCE' ? 'UNSUPPORTED_SOURCE' : 'MEDIA_ERROR' });
      toast.error(translate(getLang(), 'player.playbackError'));
      if (autoplay) {
        // try to skip to the next playable track after a short delay
        setTimeout(() => { skipAfterErrorRef.current?.(); }, 700);
      }
    }
  }, [toast]);

  // Record play count + history when a track actually starts
  const recordPlayOnce = useCallback((song) => {
    if (!song) return;
    if (playRecordedRef.current === song.id) return;
    playRecordedRef.current = song.id;
    api.trackPlay(song.id).catch(() => {});
    library.recordPlay(song).catch(() => {});
  }, [library]);

  const handleEndedRef = useRef(null);
  const skipAfterErrorRef = useRef(null);

  // Keep index ref updated and react to song/index changes
  const prevIndexRef = useRef(index);
  useEffect(() => {
    if (index < 0 || !queue[index]) return;
    const song = queue[index];
    const indexChanged = prevIndexRef.current !== index;
    prevIndexRef.current = index;
    if (!indexChanged && loadedSrcRef.current === song.audioUrl) return;
    // A new track was selected.
    playRecordedRef.current = null;
    historyRecordedRef.current = null;
    setCurrentTime(0);
    setLyrics({ loading: true, data: null, slug: song.slug });
    // fetch lyrics for the lyrics panel (detailed endpoint)
    api.lyrics(song.slug).then((res) => {
      setLyrics((cur) => (cur.slug === song.slug ? { loading: false, data: res?.lyrics || {}, slug: song.slug } : cur));
    }).catch(() => {
      setLyrics((cur) => (cur.slug === song.slug ? { loading: false, data: null, slug: song.slug } : cur));
    });
    loadAndPlay(song, { autoplay: true });
  }, [index, queue, loadAndPlay]);

  // Also refetch lyrics when language switches and lyrics were not loaded
  useEffect(() => {
    if (!currentSong || lyrics.slug === currentSong.slug) return;
    if (loadedSrcRef.current !== currentSong.audioUrl) return;
    setLyrics({ loading: true, data: null, slug: currentSong.slug });
    api.lyrics(currentSong.slug).then((res) => {
      setLyrics((cur) => (cur.slug === currentSong.slug ? { loading: false, data: res?.lyrics || {}, slug: currentSong.slug } : cur));
    }).catch(() => {
      setLyrics((cur) => (cur.slug === currentSong.slug ? { loading: false, data: null, slug: currentSong.slug } : cur));
    });
  }, [currentSong, lyrics.slug]);

  // When the track is playing, record the play once
  useEffect(() => {
    if (isPlaying && currentSong) recordPlayOnce(currentSong);
  }, [isPlaying, currentSong, recordPlayOnce]);

  // Media Session metadata + handlers
  useEffect(() => {
    if (!currentSong) return;
    const artwork = currentSong.coverUrl ? `${window.location.origin}${currentSong.coverUrl.startsWith('/') ? '' : '/'}${currentSong.coverUrl}` : undefined;
    audioEngine.setMediaSession({
      title: currentSong.title,
      artist: currentSong.artist?.name || '',
      album: currentSong.album?.title || 'MUSICVERSE',
      artwork,
    });
  }, [currentSong]);

  // ---------------------------------------------------------------------
  // Navigation
  // ---------------------------------------------------------------------
  const computeNextIndex = useCallback(({ auto = false } = {}) => {
    const q = queueRef.current;
    const n = q.length;
    if (!n) return -1;
    const cur = indexRef.current;
    const rep = repeatRef.current;
    const shuf = shuffleRef.current;
    if (shuf && orderRef.current.length === n) {
      const pos = orderRef.current.indexOf(cur);
      if (pos < orderRef.current.length - 1) return orderRef.current[pos + 1];
      // end of shuffled order
      if (rep === 'all' || !auto) {
        const fresh = shuffleIndices(n, cur);
        orderRef.current = fresh;
        return fresh[0];
      }
      return -1;
    }
    if (cur < n - 1) return cur + 1;
    if (rep === 'all' || !auto) return 0;
    return -1;
  }, []);

  const computePrevIndex = useCallback(() => {
    const q = queueRef.current;
    const n = q.length;
    if (!n) return -1;
    const cur = indexRef.current;
    if (shuffleRef.current && orderRef.current.length === n) {
      const pos = orderRef.current.indexOf(cur);
      if (pos > 0) return orderRef.current[pos - 1];
      return orderRef.current[orderRef.current.length - 1];
    }
    if (cur > 0) return cur - 1;
    return n - 1;
  }, []);

  const next = useCallback(() => {
    const nextIdx = computeNextIndex({ auto: false });
    if (nextIdx < 0) return;
    setIndex(nextIdx);
    // if the same index (single-track queue), force reload/restart
    if (nextIdx === indexRef.current) {
      const song = queueRef.current[nextIdx];
      audioEngine.seek(0);
      playRecordedRef.current = null;
      loadAndPlay(song, { autoplay: true });
    }
  }, [computeNextIndex, loadAndPlay]);

  const prev = useCallback(() => {
    // restart current track if we're more than 3 s in
    if (audioEngine.currentTime > 3 && !audioEngine.paused) {
      audioEngine.seek(0);
      setCurrentTime(0);
      return;
    }
    if (audioEngine.currentTime > 3) {
      audioEngine.seek(0);
      setCurrentTime(0);
      return;
    }
    const prevIdx = computePrevIndex();
    if (prevIdx < 0) return;
    if (prevIdx === indexRef.current) {
      audioEngine.seek(0);
      setCurrentTime(0);
      if (audioEngine.paused) audioEngine.play().catch(() => {});
      return;
    }
    setIndex(prevIdx);
  }, [computePrevIndex]);

  handleEndedRef.current = () => {
    if (repeatRef.current === 'one') {
      audioEngine.seek(0);
      setCurrentTime(0);
      audioEngine.play().catch(() => {});
      return;
    }
    const nextIdx = computeNextIndex({ auto: true });
    if (nextIdx < 0) {
      // end of queue: stay on last track, reset to start
      setIsPlaying(false);
      setCurrentTime(0);
      try { audioEngine.seek(0); } catch { /* ignore */ }
      return;
    }
    if (nextIdx === indexRef.current) {
      audioEngine.seek(0);
      setCurrentTime(0);
      audioEngine.play().catch(() => {});
      return;
    }
    setIndex(nextIdx);
  };

  skipAfterErrorRef.current = () => {
    const q = queueRef.current;
    if (q.length <= 1) return;
    const nextIdx = computeNextIndex({ auto: true });
    if (nextIdx < 0 || nextIdx === indexRef.current) return;
    setIndex(nextIdx);
  };

  // ---------------------------------------------------------------------
  // Public actions
  // ---------------------------------------------------------------------
  const togglePlay = useCallback(async () => {
    if (!currentSong) return;
    if (audioEngine.paused) {
      try {
        // Load the track if nothing was ever loaded (e.g. restored session or first play)
        if (loadedSrcRef.current !== currentSong.audioUrl) {
          await loadAndPlay(currentSong, { autoplay: true, startAt: currentTime > 0.5 ? currentTime : 0 });
        } else {
          await audioEngine.play();
        }
      } catch (err) {
        if (err?.name === 'NotAllowedError') setNeedsGesture(true);
        else if (err?.name !== 'AbortError') toast.error(translate(getLang(), 'player.playbackError'));
      }
    } else {
      audioEngine.pause();
    }
  }, [currentSong, currentTime, loadAndPlay, toast]);

  const seek = useCallback((t) => {
    const target = Math.max(0, Math.min(duration || audioEngine.duration || 0, Number(t) || 0));
    audioEngine.seek(target);
    setCurrentTime(target);
  }, [duration]);

  const seekBy = useCallback((delta) => {
    seek((audioEngine.currentTime || 0) + delta);
  }, [seek]);

  /**
   * Start playing a list of songs from `startIndex`. The list becomes the queue.
   * Loading is performed by the effect watching [index, queue], which also
   * handles the "same index, new queue" case because the queue identity changes.
   */
  const playQueue = useCallback((songs, startIndex = 0, ctx = null) => {
    const list = (songs || []).filter(Boolean).map(slimSong);
    if (!list.length) return;
    audioEngine.ensureGraph();
    audioEngine.resumeContext();
    const idx = Math.max(0, Math.min(list.length - 1, startIndex));
    const sameList = list.length === queueRef.current.length && list.every((s, i) => s.id === queueRef.current[i]?.id);
    setContext(ctx);
    setShuffleOrder(shuffleRef.current ? shuffleIndices(list.length, idx) : []);
    if (sameList) {
      if (idx === indexRef.current) {
        const song = list[idx];
        if (loadedSrcRef.current === song.audioUrl) {
          if (audioEngine.paused) {
            if (audioEngine.currentTime > 0.5) { audioEngine.seek(0); setCurrentTime(0); }
            audioEngine.play().catch(() => {});
          } else {
            audioEngine.seek(0);
            setCurrentTime(0);
          }
        } else {
          // metadata not loaded yet (e.g. restored session) → let the [index, queue] effect load it
          prevIndexRef.current = -999;
          setIndex(idx);
        }
      } else {
        setIndex(idx);
      }
      return;
    }
    // New queue: update refs synchronously, then state. The [index, queue] effect loads the track
    // whenever either the index changed or the URL is not the one currently loaded.
    queueRef.current = list;
    indexRef.current = idx;
    setQueue(list);
    setIndex(idx);
  }, [loadAndPlay]);

  /** Play a single song, optionally with a surrounding list (queue). */
  const playSong = useCallback((song, list = null, startIndex = 0) => {
    if (!song) return;
    if (list && list.length) return playQueue(list, startIndex);
    return playQueue([song], 0);
  }, [playQueue]);

  const playNextInQueue = useCallback((song) => {
    if (!song) return;
    const s = slimSong(song);
    const q = [...queueRef.current];
    if (indexRef.current < 0) {
      setQueue([s]);
      setIndex(0);
      return;
    }
    if (q.some((x) => x.id === s.id)) {
      // move existing occurrence to next position
      const existing = q.findIndex((x) => x.id === s.id);
      q.splice(existing, 1);
      const cur = indexRef.current > existing ? indexRef.current - 1 : indexRef.current;
      q.splice(cur + 1, 0, s);
      setQueue(q);
      setIndex(cur);
      return;
    }
    q.splice(indexRef.current + 1, 0, s);
    setQueue(q);
  }, []);

  const addToQueue = useCallback((song) => {
    if (!song) return;
    const s = slimSong(song);
    const q = [...queueRef.current];
    if (q.some((x) => x.id === s.id)) {
      toast.info(translate(getLang(), 'player.addedToQueue'));
      return;
    }
    q.push(s);
    setQueue(q);
    toast.success(translate(getLang(), 'player.addedToQueue'));
  }, [toast]);

  const removeFromQueue = useCallback((qIndex) => {
    const q = [...queueRef.current];
    if (qIndex < 0 || qIndex >= q.length) return;
    if (qIndex === indexRef.current) {
      // removing the currently playing track
      if (q.length === 1) {
        audioEngine.pause();
        setQueue([]);
        setIndex(-1);
        loadedSrcRef.current = '';
        setCurrentTime(0);
        return;
      }
      q.splice(qIndex, 1);
      const newIdx = Math.min(qIndex, q.length - 1);
      queueRef.current = q;
      indexRef.current = newIdx;
      setQueue(q);
      setIndex(newIdx);
      return;
    }
    q.splice(qIndex, 1);
    const newIdx = qIndex < indexRef.current ? indexRef.current - 1 : indexRef.current;
    setQueue(q);
    if (newIdx !== indexRef.current) {
      indexRef.current = newIdx;
      prevIndexRef.current = newIdx;
      setIndex(newIdx);
    }
    toast.info(translate(getLang(), 'player.removedFromQueue'));
  }, [loadAndPlay, toast]);

  const clearQueue = useCallback(() => {
    // keep the currently playing song only
    if (indexRef.current >= 0 && queueRef.current[indexRef.current]) {
      const cur = queueRef.current[indexRef.current];
      queueRef.current = [cur];
      indexRef.current = 0;
      prevIndexRef.current = 0;
      setQueue([cur]);
      setIndex(0);
    } else {
      setQueue([]);
      setIndex(-1);
    }
    setShuffleOrder([]);
    toast.info(translate(getLang(), 'player.queueCleared'));
  }, [toast]);

  const toggleShuffle = useCallback(() => {
    const nextVal = !shuffleRef.current;
    shuffleRef.current = nextVal;
    setShuffle(nextVal);
    setShuffleOrder(nextVal ? shuffleIndices(queueRef.current.length, Math.max(0, indexRef.current)) : []);
  }, []);

  const cycleRepeat = useCallback(() => {
    setRepeat((prev) => (prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off'));
  }, []);

  const setVolume = useCallback((v) => {
    const vol = Math.max(0, Math.min(1, Number(v) || 0));
    setVolumeState(vol);
    setMutedState((m) => (vol === 0 ? m : false));
  }, []);

  const toggleMute = useCallback(() => {
    setMutedState((m) => !m);
  }, []);

  const toggleFullscreen = useCallback(() => setIsFullscreen((f) => !f), []);
  const openFullscreen = useCallback(() => setIsFullscreen(true), []);
  const closeFullscreen = useCallback(() => setIsFullscreen(false), []);

  // Keep shuffle order in sync when the queue changes size
  useEffect(() => {
    if (shuffle && queue.length && shuffleOrder.length !== queue.length) {
      setShuffleOrder(shuffleIndices(queue.length, Math.max(0, index)));
    }
    if (!shuffle && shuffleOrder.length) setShuffleOrder([]);
  }, [queue.length, shuffle, shuffleOrder.length, index]);

  // ---------------------------------------------------------------------
  // Restore previous session on first load (metadata only, no autoplay)
  // ---------------------------------------------------------------------
  const restoredRef = useRef(false);
  useEffect(() => {
    if (restoredRef.current) return;
    restoredRef.current = true;
    const p = persistedRef.current;
    if (!p || !p.queue.length) return;
    // Re-validate the queue against the server (songs may have been removed)
    const ids = p.queue.map((s) => s.id).filter(Boolean).slice(0, 100);
    if (!ids.length) return;
    api.songs({ ids: ids.join(','), limit: Math.min(100, ids.length) }).then((res) => {
      const byId = new Map((res.items || []).map((s) => [s.id, s]));
      const valid = p.queue.map((s) => byId.get(Number(s.id))).filter(Boolean);
      if (!valid.length) return;
      const targetId = p.queue[p.index]?.id;
      let idx = valid.findIndex((s) => s.id === targetId);
      if (idx < 0) idx = 0;
      const target = slimSong(valid[idx]);
      setQueue(valid.map(slimSong));
      setContext(p.context || null);
      setDuration(target.durationSec || 0);
      // load metadata into the audio element without playing
      audioEngine.load(target.audioUrl, { autoplay: false }).then(() => {
        if (p.time > 0.5) {
          const t = Math.min(p.time, audioEngine.duration || p.time);
          audioEngine.seek(t);
          setCurrentTime(t);
        }
      }).catch(() => {});
      loadedSrcRef.current = target.audioUrl;
      prevIndexRef.current = idx;
      indexRef.current = idx;
      setIndex(idx);
      // fetch lyrics for the restored song
      setLyrics({ loading: true, data: null, slug: target.slug });
      api.lyrics(target.slug).then((res) => {
        setLyrics((cur) => (cur.slug === target.slug ? { loading: false, data: res?.lyrics || {}, slug: target.slug } : cur));
      }).catch(() => {});
      if (p.time > 5) toast.info(translate(getLang(), 'player.restored'));
    }).catch(() => {});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Media Session transport handlers (lock screen / hardware keys)
  useEffect(() => {
    audioEngine.setMediaSessionHandlers({
      play: () => { audioEngine.play().catch(() => {}); },
      pause: () => { audioEngine.pause(); },
      previoustrack: () => prev(),
      nexttrack: () => next(),
      seekto: (d) => { if (d && typeof d.seekTime === 'number') seek(d.seekTime); },
      seekforward: () => seekBy(10),
      seekbackward: () => seekBy(-10),
      stop: () => { audioEngine.pause(); audioEngine.seek(0); },
    });
    return () => audioEngine.setMediaSessionHandlers({});
  }, [prev, next, seek, seekBy]);

  // ---------------------------------------------------------------------
  // Global keyboard shortcuts
  // ---------------------------------------------------------------------
  const isFullscreenRef = useRef(isFullscreen);
  useEffect(() => { isFullscreenRef.current = isFullscreen; }, [isFullscreen]);

  useEffect(() => {
    const isEditable = (el) => el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
    const onKey = (e) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      if (isEditable(e.target)) return;
      if (!queueRef.current.length) return;
      switch (e.code) {
        case 'Space':
          if (e.target?.closest?.('button, a, [role="button"]')) return; // let buttons handle their own space
          e.preventDefault(); togglePlay(); break;
        case 'ArrowRight':
          if (e.shiftKey) { next(); e.preventDefault(); }
          else if (e.target === document.body || e.target?.closest?.('[data-player-area]')) { seekBy(5); e.preventDefault(); }
          break;
        case 'ArrowLeft':
          if (e.shiftKey) { prev(); e.preventDefault(); }
          else if (e.target === document.body || e.target?.closest?.('[data-player-area]')) { seekBy(-5); e.preventDefault(); }
          break;
        case 'KeyN': next(); break;
        case 'KeyP': prev(); break;
        case 'KeyS': toggleShuffle(); break;
        case 'KeyR': cycleRepeat(); break;
        case 'KeyF': toggleFullscreen(); break;
        case 'KeyM': toggleMute(); break;
        case 'Escape': if (isFullscreenRef.current) { setIsFullscreen(false); e.preventDefault(); } break;
        default: break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [togglePlay, next, prev, seekBy, toggleShuffle, cycleRepeat, toggleFullscreen, toggleMute]);

  // Esc closes fullscreen even when focus is inside an input/button
  useEffect(() => {
    if (!isFullscreen) return undefined;
    const onEsc = (e) => { if (e.key === 'Escape') setIsFullscreen(false); };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [isFullscreen]);

  // Default volume from settings: apply on first mount only if nothing persisted
  useEffect(() => {
    if (persistedRef.current?.volume === null || persistedRef.current?.volume === undefined) {
      setVolumeState(settings.volume);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const value = useMemo(() => ({
    queue,
    index,
    currentSong,
    context,
    isPlaying,
    isLoading,
    currentTime,
    duration: duration || currentSong?.durationSec || 0,
    buffered,
    shuffle,
    repeat,
    volume,
    muted,
    isFullscreen,
    error,
    lyrics,
    needsGesture,
    queueOpen,
    hasQueue: queue.length > 0,
    setQueueOpen,
    playSong,
    playQueue,
    togglePlay,
    next,
    prev,
    seek,
    seekBy,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeat,
    addToQueue,
    playNextInQueue,
    removeFromQueue,
    clearQueue,
    toggleFullscreen,
    openFullscreen,
    closeFullscreen,
  }), [
    queue, index, currentSong, context, isPlaying, isLoading, currentTime, duration, buffered, shuffle, repeat, volume,
    muted, isFullscreen, error, lyrics, needsGesture, queueOpen, playSong, playQueue, togglePlay, next, prev, seek,
    seekBy, setVolume, toggleMute, toggleShuffle, cycleRepeat, addToQueue, playNextInQueue, removeFromQueue, clearQueue,
    toggleFullscreen, openFullscreen, closeFullscreen,
  ]);

  // Keep original settings volume in sync when the user changes default volume in settings
  const lastSettingsVolume = useRef(settings.volume);
  useEffect(() => {
    if (settings.volume !== lastSettingsVolume.current) {
      lastSettingsVolume.current = settings.volume;
      if (!isPlaying) setVolumeState(settings.volume);
    }
  }, [settings.volume, isPlaying]);

  return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>;
}

export function usePlayer() {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error('usePlayer must be used inside PlayerProvider');
  return ctx;
}

