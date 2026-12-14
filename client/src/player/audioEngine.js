/**
 * MUSICVERSE audio engine.
 *
 * Wraps a single HTMLAudioElement (persists across SPA route changes) and
 * connects it to a Web Audio graph for REAL audio analysis:
 *
 *   <audio> ──▶ MediaElementAudioSourceNode ──▶ AnalyserNode ──▶ destination
 *
 * The visualizer reads `getFrequencyData()` / `getLevel()` / `beat` from here.
 * If the Web Audio API is unavailable (or the source cannot be connected),
 * playback still works through the plain audio element and `supported` is false.
 */

const FFT_SIZE = 2048;
const SMOOTHING = 0.82;

class AudioEngine {
  constructor() {
    this.audio = null;
    this.ctx = null;
    this.sourceNode = null;
    this.analyser = null;
    this.freqData = null;       // Uint8Array(frequencyBinCount)
    this.timeData = null;       // Uint8Array(fftSize)
    this.supported = typeof window !== 'undefined' && Boolean(window.AudioContext || window.webkitAudioContext);
    this.connected = false;
    this.beat = 0;              // 0..1 pulse that spikes on detected beats, decays each frame
    this.level = 0;             // smoothed RMS level 0..1
    this.bass = 0;
    this.treble = 0;

    // beat detection state
    this._energyHistory = [];
    this._lastBeatAt = 0;
    this._lastFrameAt = 0;

    // listeners for lifecycle events (audio element events are re-dispatched)
    this._listeners = new Map();

    if (typeof document !== 'undefined') {
      this.audio = this._createAudio();
    }
  }

  _createAudio() {
    const a = new Audio();
    a.preload = 'metadata';
    a.crossOrigin = 'anonymous';
    a.setAttribute('playsinline', '');
    return a;
  }

  on(event, cb) {
    if (!this._listeners.has(event)) this._listeners.set(event, new Set());
    this._listeners.get(event).add(cb);
    return () => this._listeners.get(event)?.delete(cb);
  }

  emit(event, payload) {
    const set = this._listeners.get(event);
    if (!set) return;
    for (const cb of set) {
      try { cb(payload); } catch (err) { console.error('[engine] listener error', err); }
    }
  }

  /** Lazily build the Web Audio graph (must run inside a user gesture on some browsers). */
  ensureGraph() {
    if (this.connected || !this.audio) return this.connected;
    if (!this.supported) return false;
    try {
      if (!this.ctx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        this.ctx = new Ctx({ latencyHint: 'playback' });
      }
      if (!this.sourceNode) {
        this.sourceNode = this.ctx.createMediaElementSource(this.audio);
      }
      if (!this.analyser) {
        this.analyser = this.ctx.createAnalyser();
        this.analyser.fftSize = FFT_SIZE;
        this.analyser.smoothingTimeConstant = SMOOTHING;
        this.analyser.minDecibels = -95;
        this.analyser.maxDecibels = -12;
        this.freqData = new Uint8Array(this.analyser.frequencyBinCount);
        this.timeData = new Uint8Array(this.analyser.fftSize);
        this.sourceNode.connect(this.analyser);
        this.analyser.connect(this.ctx.destination);
      }
      this.connected = true;
      this.emit('graph', true);
    } catch (err) {
      // e.g. SecurityError on tainted media – fall back to element playback
      console.warn('[engine] Web Audio graph unavailable:', err?.message);
      this.connected = false;
      this.supported = false;
    }
    return this.connected;
  }

  /** Resume the AudioContext (browsers start it suspended until a gesture). */
  async resumeContext() {
    if (!this.ensureGraph()) return;
    if (this.ctx.state === 'suspended') {
      try { await this.ctx.resume(); } catch { /* ignore */ }
    }
  }

  /**
   * Load a track URL without starting playback.
   * Returns a promise that resolves on `loadedmetadata` or rejects on error.
   */
  load(url, { autoplay = false } = {}) {
    if (!this.audio) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const a = this.audio;
      const onLoaded = () => { cleanup(); resolve(); };
      const onError = () => {
        cleanup();
        const code = a.error?.code;
        const err = new Error(code === 4 ? 'UNSUPPORTED_SOURCE' : 'MEDIA_ERROR');
        err.code = code;
        reject(err);
      };
      const cleanup = () => {
        a.removeEventListener('loadedmetadata', onLoaded);
        a.removeEventListener('error', onError);
      };
      a.addEventListener('loadedmetadata', onLoaded, { once: true });
      a.addEventListener('error', onError, { once: true });
      a.src = url;
      try { a.load(); } catch { /* ignore */ }
      if (autoplay) {
        // play() will wait for data; caller handles the promise
        this.resumeContext();
      }
    });
  }

  async play() {
    if (!this.audio) return;
    await this.resumeContext();
    return this.audio.play();
  }

  pause() {
    this.audio?.pause();
  }

  seek(seconds) {
    if (!this.audio) return;
    const d = this.duration;
    const t = Math.max(0, Math.min(Number.isFinite(d) ? d : seconds, Number(seconds) || 0));
    try { this.audio.currentTime = t; } catch { /* ignore */ }
  }

  setVolume(v) {
    if (!this.audio) return;
    const vol = Math.max(0, Math.min(1, Number(v) || 0));
    this.audio.volume = vol;
  }

  setMuted(m) {
    if (!this.audio) return;
    this.audio.muted = Boolean(m);
  }

  setPreload(mode) {
    if (!this.audio) return;
    const allowed = ['none', 'metadata', 'auto'];
    this.audio.preload = allowed.includes(mode) ? mode : 'metadata';
  }

  get currentTime() { return this.audio?.currentTime || 0; }
  get duration() {
    const d = this.audio?.duration;
    return Number.isFinite(d) && d > 0 ? d : 0;
  }
  get paused() { return this.audio ? this.audio.paused : true; }
  get ended() { return this.audio ? this.audio.ended : false; }
  get src() { return this.audio?.src || ''; }

  /**
   * Read the analyser (call once per animation frame from a single consumer
   * and share the results through getters).
   */
  sample(now = performance.now()) {
    if (!this.connected || !this.analyser) {
      // decay without analyser
      this.beat *= 0.9;
      this.level *= 0.9;
      this.bass *= 0.9;
      this.treble *= 0.9;
      return;
    }
    const a = this.analyser;
    a.getByteFrequencyData(this.freqData);
    a.getByteTimeDomainData(this.timeData);

    const bins = this.freqData.length; // 1024 for fftSize 2048
    const nyquist = this.ctx.sampleRate / 2;
    const binHz = nyquist / bins;

    // ---- RMS level from time-domain data
    let sum = 0;
    const td = this.timeData;
    for (let i = 0; i < td.length; i += 4) {
      const v = (td[i] - 128) / 128;
      sum += v * v;
    }
    const rms = Math.sqrt(sum / (td.length / 4));
    this.level = this.level * 0.72 + Math.min(1, rms * 2.4) * 0.28;

    // ---- band energies (normalised 0..1)
    const avgRange = (hzA, hzB) => {
      const i0 = Math.max(0, Math.floor(hzA / binHz));
      const i1 = Math.min(bins - 1, Math.ceil(hzB / binHz));
      let s = 0; let c = 0;
      for (let i = i0; i <= i1; i += 1) { s += this.freqData[i]; c += 1; }
      return c ? s / c / 255 : 0;
    };
    const bassNow = avgRange(30, 160);
    const trebleNow = avgRange(2500, 9000);
    this.bass = this.bass * 0.6 + bassNow * 0.4;
    this.treble = this.treble * 0.6 + trebleNow * 0.4;

    // ---- beat detection on bass energy with adaptive threshold
    const history = this._energyHistory;
    history.push(bassNow);
    if (history.length > 43) history.shift(); // ~0.7 s at 60fps
    const avg = history.reduce((s, v) => s + v, 0) / history.length;
    const nowMs = now;
    if (bassNow > avg * 1.32 && bassNow > 0.28 && nowMs - this._lastBeatAt > 190) {
      this._lastBeatAt = nowMs;
      this.beat = 1;
    }
    this.beat *= 0.90;
    this._lastFrameAt = now;
  }

  /** Copy current frequency bytes into a target array (dB-mapped 0..255). */
  readFrequency(target) {
    if (this.freqData && target && this.connected) {
      target.set(this.freqData.subarray(0, Math.min(target.length, this.freqData.length)));
      return true;
    }
    return false;
  }

  /** Media Session metadata for OS-level controls (lock screen / notification). */
  setMediaSession({ title, artist, album, artwork } = {}) {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      const M = window.MediaMetadata;
      if (!M) return;
      navigator.mediaSession.metadata = new M({
        title: title || '',
        artist: artist || '',
        album: album || '',
        artwork: artwork ? [{ src: artwork, sizes: '512x512', type: 'image/jpeg' }] : [],
      });
    } catch { /* ignore */ }
  }

  setMediaSessionHandlers(handlers = {}) {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      const actions = ['play', 'pause', 'previoustrack', 'nexttrack', 'seekto', 'seekforward', 'seekbackward', 'stop'];
      for (const action of actions) {
        try {
          navigator.mediaSession.setActionHandler(action, handlers[action] || null);
        } catch { /* action not supported */ }
      }
    } catch { /* ignore */ }
  }

  setPlaybackState(state) {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try { navigator.mediaSession.playbackState = state; } catch { /* ignore */ }
  }

  destroy() {
    try { this.audio?.pause(); } catch { /* ignore */ }
    try { this.sourceNode?.disconnect(); this.analyser?.disconnect(); } catch { /* ignore */ }
    try { this.ctx?.close(); } catch { /* ignore */ }
    this.connected = false;
    this.ctx = null;
    this.analyser = null;
    this.sourceNode = null;
  }
}

export const audioEngine = new AudioEngine();
export { FFT_SIZE };
