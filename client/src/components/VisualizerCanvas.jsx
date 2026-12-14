import { useEffect, useRef } from 'react';
import { audioEngine } from '../player/audioEngine.js';
import { useSettings } from '../context/SettingsContext.jsx';

/**
 * Real-time audio visualizer rendered on a <canvas>.
 * Reads frequency data from the shared AnalyserNode every frame — the shapes
 * are driven by the actual spectrum, not by random animation.
 *
 * Styles:
 *  - flow  : mirrored spectrum "mountains" with a reflected glow + particles
 *  - pulse : radial rings pulsing with bass energy and beat detection
 *  - react : circular spectrum bars + beat-reactive particles
 *
 * Performance: one requestAnimationFrame loop per mounted canvas; devicePixelRatio
 * capped at 2; the loop pauses when the tab is hidden or the canvas is offscreen.
 */
export default function VisualizerCanvas({ style: styleProp = 'flow', playing = false, height = 220, className = '', variant = 'bar' }) {
  const canvasRef = useRef(null);
  const wrapRef = useRef(null);
  const { settings, motionLevel, visualizerEnabled } = useSettings();
  const style = styleProp || settings.visualizerStyle;

  // refs read by the animation loop so it doesn't need to restart on prop changes
  const styleRef = useRef(style);
  const playingRef = useRef(playing);
  const motionRef = useRef(motionLevel);
  const enabledRef = useRef(visualizerEnabled);
  const visibleRef = useRef(true);
  useEffect(() => { styleRef.current = style; }, [style]);
  useEffect(() => { playingRef.current = playing; }, [playing]);
  useEffect(() => { motionRef.current = motionLevel; }, [motionLevel]);
  useEffect(() => { enabledRef.current = visualizerEnabled; }, [visualizerEnabled]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return undefined;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return undefined;

    let width = 0;
    let heightPx = 0;
    let dpr = 1;
    let raf = 0;
    let lastTime = performance.now();
    let running = true;

    // particle field (deterministic seed so it doesn't jitter on resize)
    const particles = Array.from({ length: 46 }, (_, i) => ({
      seed: i * 197.3,
      x: Math.random(),
      y: Math.random(),
      r: 0.6 + Math.random() * 1.8,
      speed: 0.2 + Math.random() * 0.8,
    }));

    // smoothed spectrum buffers
    const BARS = 72;
    const spectrum = new Float32Array(BARS);
    const peaks = new Float32Array(BARS);
    const freqBuf = new Uint8Array(1024);

    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      const rect = wrap.getBoundingClientRect();
      width = Math.max(10, Math.floor(rect.width));
      heightPx = Math.max(10, Math.floor(rect.height));
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(heightPx * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${heightPx}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);

    // pause when offscreen
    const io = new IntersectionObserver((entries) => {
      visibleRef.current = entries[0]?.isIntersecting ?? true;
    }, { threshold: 0.01 });
    io.observe(wrap);

    const onVisibility = () => {
      if (!document.hidden) lastTime = performance.now();
    };
    document.addEventListener('visibilitychange', onVisibility);

    const accent = () => {
      const cs = getComputedStyle(document.documentElement);
      const a = cs.getPropertyValue('--accent-from').trim() || '139, 92, 246';
      const b = cs.getPropertyValue('--accent-to').trim() || '56, 189, 248';
      return { a, b };
    };
    let colors = accent();
    let colorTick = 0;

    /** Read log-spaced spectrum from the analyser into `spectrum` with smoothing. */
    const sampleSpectrum = (isActive) => {
      const got = isActive && audioEngine.readFrequency(freqBuf);
      const binHz = 22050 / freqBuf.length; // approximate; visual only
      const minHz = 32;
      const maxHz = 15000;
      for (let i = 0; i < BARS; i += 1) {
        let value = 0;
        if (got) {
          const f0 = minHz * ((maxHz / minHz) ** (i / BARS));
          const f1 = minHz * ((maxHz / minHz) ** ((i + 1) / BARS));
          const i0 = Math.max(0, Math.floor(f0 / binHz));
          const i1 = Math.min(freqBuf.length - 1, Math.max(i0, Math.ceil(f1 / binHz) - 1));
          let sum = 0; let count = 0;
          for (let k = i0; k <= i1; k += 1) { sum += freqBuf[k]; count += 1; }
          const avg = count ? sum / count : 0;
          // blend in a little of the neighbours for smoothness on small screens
          value = Math.pow(avg / 255, 1.35);
          // gentle high-frequency emphasis so the top end is visible
          value *= 0.72 + 0.5 * (i / BARS);
        }
        const target = Math.min(1, value);
        // fast attack, slower release → lively but smooth
        spectrum[i] = target > spectrum[i] ? spectrum[i] + (target - spectrum[i]) * 0.55 : spectrum[i] + (target - spectrum[i]) * 0.10;
        peaks[i] = Math.max(spectrum[i], peaks[i] - 0.012);
      }
    };

    const fillGradient = (from, to, vertical = true) => {
      const g = vertical ? ctx.createLinearGradient(0, heightPx, 0, 0) : ctx.createLinearGradient(0, 0, width, 0);
      g.addColorStop(0, `rgba(${from}, 0.95)`);
      g.addColorStop(0.55, `rgba(${to}, 0.9)`);
      g.addColorStop(1, `rgba(240, 171, 252, 0.95)`);
      return g;
    };

    // ---- style renderers --------------------------------------------------
    const drawFlow = (t, dt) => {
      const active = playingRef.current;
      const energy = audioEngine.level;
      const beat = audioEngine.beat;
      const baseline = heightPx * 0.62;
      const amp = heightPx * 0.52;

      // background halo
      const halo = ctx.createRadialGradient(width / 2, baseline, 10, width / 2, baseline, width * 0.55);
      halo.addColorStop(0, `rgba(${colors.a}, ${0.10 + energy * 0.22 + beat * 0.12})`);
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, width, heightPx);

      const step = width / (BARS - 1);
      const points = [];
      for (let i = 0; i < BARS; i += 1) {
        const idle = 0.05 + 0.035 * Math.sin(t * 1.4 + i * 0.35) + 0.02 * Math.sin(t * 2.3 + i * 0.9);
        const v = active ? spectrum[i] : Math.max(0, idle * (motionRef.current === 'off' ? 0.4 : 1));
        points.push({ x: i * step, y: baseline - v * amp });
      }
      // mirror for symmetric waves
      const left = points.map((p) => ({ x: width - p.x, y: p.y }));

      const trace = (pts) => {
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i += 1) {
          const prev = pts[i - 1]; const cur = pts[i];
          const cx = (prev.x + cur.x) / 2;
          ctx.quadraticCurveTo(prev.x, prev.y, cx, (prev.y + cur.y) / 2);
        }
        ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
      };

      // mirrored left half
      ctx.save();
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      // build a full symmetric polygon
      const all = [...left, ...points.slice().reverse()];
      ctx.moveTo(all[0].x, all[0].y);
      for (let i = 1; i < all.length; i += 1) ctx.lineTo(all[i].x, all[i].y);
      ctx.closePath();
      const fill = ctx.createLinearGradient(0, baseline - amp, 0, baseline + amp * 0.25);
      fill.addColorStop(0, `rgba(${colors.b}, 0.55)`);
      fill.addColorStop(0.5, `rgba(${colors.a}, 0.5)`);
      fill.addColorStop(1, `rgba(${colors.a}, 0.04)`);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.restore();

      // glowing top stroke
      ctx.save();
      ctx.lineWidth = 2;
      ctx.strokeStyle = fillGradient(colors.a, colors.b);
      ctx.shadowColor = `rgba(${colors.a}, 0.85)`;
      ctx.shadowBlur = 16 + beat * 22;
      trace(points);
      ctx.stroke();
      ctx.restore();

      // mirrored reflection line
      ctx.save();
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = `rgba(${colors.b}, 0.8)`;
      trace(left);
      ctx.stroke();
      ctx.restore();

      // peaks
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = `rgba(255,255,255,${0.5 + beat * 0.4})`;
      for (let i = 0; i < BARS; i += 2) {
        const v = active ? peaks[i] : 0;
        if (v < 0.04) continue;
        const x = i * step; const y = baseline - v * amp;
        ctx.beginPath(); ctx.arc(x, y, 1.3, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(width - x, y, 1.3, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();

      // floating particles, lifted by beat
      if (motionRef.current !== 'off') {
        ctx.save();
        for (const p of particles) {
          p.y -= (0.0006 + energy * 0.0025 + beat * 0.004) * p.speed * dt;
          if (p.y < -0.05) { p.y = 1.05; p.x = Math.random(); }
          const px = (p.x + 0.02 * Math.sin(t * 0.5 + p.seed)) * width;
          const py = p.y * heightPx;
          ctx.globalAlpha = 0.25 + 0.5 * energy * (0.5 + 0.5 * Math.sin(p.seed));
          ctx.fillStyle = p.seed % 2 > 1 ? `rgb(${colors.b})` : `rgb(${colors.a})`;
          ctx.beginPath(); ctx.arc(px, py, p.r * (0.8 + beat * 0.6), 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      }
    };

    const drawPulse = (t) => {
      const active = playingRef.current;
      const beat = audioEngine.beat;
      const energy = audioEngine.level;
      const bass = audioEngine.bass;
      const cx = width / 2; const cy = heightPx / 2;
      const baseR = Math.min(width, heightPx) * 0.26;

      // core glow
      const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, baseR * 1.9);
      core.addColorStop(0, `rgba(${colors.a}, ${0.5 + beat * 0.35})`);
      core.addColorStop(0.5, `rgba(${colors.b}, ${0.18 + energy * 0.25})`);
      core.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = core;
      ctx.fillRect(0, 0, width, heightPx);

      // concentric rings driven by bass + mid energy
      const rings = 7;
      for (let r = 0; r < rings; r += 1) {
        const bandIdx = Math.floor((r / rings) * (BARS * 0.55));
        const v = active ? (spectrum[bandIdx] * 0.6 + bass * 0.4) : 0.05 + 0.03 * Math.sin(t * 1.2 + r);
        const radius = baseR * (0.55 + r * 0.24) + v * baseR * 0.75 + beat * 6 * (1 - r / rings);
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(4, radius), 0, Math.PI * 2);
        ctx.lineWidth = 1.2 + (rings - r) * 0.3 + beat * 1.2;
        const alpha = 0.22 + (1 - r / rings) * 0.45 + v * 0.3;
        ctx.strokeStyle = r % 2 === 0 ? `rgba(${colors.a}, ${alpha})` : `rgba(${colors.b}, ${alpha})`;
        ctx.shadowColor = `rgba(${colors.a}, 0.75)`;
        ctx.shadowBlur = 10 + beat * 18;
        ctx.stroke();
      }
      ctx.shadowBlur = 0;

      // radial tick marks reacting to individual bands
      const ticks = 64;
      for (let i = 0; i < ticks; i += 1) {
        const a = (i / ticks) * Math.PI * 2 - Math.PI / 2 + t * 0.05;
        const band = Math.floor((i / ticks) * BARS);
        const v = active ? spectrum[band] : 0.06;
        const len = 4 + v * baseR * 0.9;
        const r0 = baseR * 1.9 + beat * 4;
        const x0 = cx + Math.cos(a) * r0; const y0 = cy + Math.sin(a) * r0;
        const x1 = cx + Math.cos(a) * (r0 + len); const y1 = cy + Math.sin(a) * (r0 + len);
        ctx.beginPath();
        ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = i % 2 === 0 ? `rgba(${colors.b}, ${0.3 + v * 0.7})` : `rgba(${colors.a}, ${0.3 + v * 0.7})`;
        ctx.stroke();
      }

      // orbiting particles
      if (motionRef.current !== 'off') {
        for (const p of particles.slice(0, 26)) {
          const a = (p.x * Math.PI * 2) + t * 0.12 * p.speed;
          const rr = baseR * (1.2 + p.y * 1.6) + Math.sin(t * p.speed + p.seed) * 5 + beat * 8;
          const px = cx + Math.cos(a) * rr; const py = cy + Math.sin(a) * rr * 0.82;
          ctx.globalAlpha = 0.3 + energy * 0.5;
          ctx.fillStyle = p.seed % 2 > 1 ? `rgb(${colors.b})` : `rgb(${colors.a})`;
          ctx.beginPath(); ctx.arc(px, py, p.r * 0.8, 0, Math.PI * 2); ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
    };

    const drawReact = (t) => {
      const active = playingRef.current;
      const beat = audioEngine.beat;
      const energy = audioEngine.level;
      const cx = width / 2; const cy = heightPx / 2;
      const innerR = Math.min(width, heightPx) * 0.2;
      const maxLen = Math.min(width, heightPx) * 0.30;

      // center disc
      const disc = ctx.createRadialGradient(cx, cy, 0, cx, cy, innerR * 1.3);
      disc.addColorStop(0, `rgba(255,255,255,${0.16 + beat * 0.2})`);
      disc.addColorStop(0.45, `rgba(${colors.a}, ${0.36 + energy * 0.3})`);
      disc.addColorStop(1, `rgba(${colors.a}, 0)`);
      ctx.fillStyle = disc;
      ctx.beginPath(); ctx.arc(cx, cy, innerR * (1 + beat * 0.12), 0, Math.PI * 2); ctx.fill();

      // circular bars
      const bars = BARS;
      for (let i = 0; i < bars; i += 1) {
        const angle = (i / bars) * Math.PI * 2 - Math.PI / 2;
        const v = active ? spectrum[i] : 0.05 + 0.03 * Math.sin(t * 1.6 + i * 0.4);
        const len = 6 + v * maxLen;
        const r0 = innerR + 6 + beat * 5;
        const r1 = r0 + len;
        const x0 = cx + Math.cos(angle) * r0; const y0 = cy + Math.sin(angle) * r0;
        const x1 = cx + Math.cos(angle) * r1; const y1 = cy + Math.sin(angle) * r1;
        const grad = ctx.createLinearGradient(x0, y0, x1, y1);
        grad.addColorStop(0, `rgba(${colors.a}, 0.95)`);
        grad.addColorStop(1, `rgba(${colors.b}, 0.95)`);
        ctx.strokeStyle = grad;
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.shadowColor = `rgba(${colors.a}, 0.8)`;
        ctx.shadowBlur = 8 + beat * 14;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      }
      ctx.shadowBlur = 0;

      // beat shockwave ring
      if (beat > 0.08) {
        ctx.beginPath();
        ctx.arc(cx, cy, innerR + (1 - beat) * maxLen * 0.9, 0, Math.PI * 2);
        ctx.lineWidth = 2;
        ctx.strokeStyle = `rgba(${colors.b}, ${beat * 0.55})`;
        ctx.stroke();
      }

      // sparks
      if (motionRef.current !== 'off') {
        for (const p of particles) {
          const a = p.x * Math.PI * 2 + p.seed;
          const dist = innerR + (0.3 + p.y) * maxLen * (1.1 + energy * 0.6 + beat * 0.5);
          const px = cx + Math.cos(a + t * 0.08 * p.speed) * dist;
          const py = cy + Math.sin(a + t * 0.08 * p.speed) * dist;
          ctx.globalAlpha = 0.2 + energy * 0.55;
          ctx.fillStyle = p.seed % 2 > 1 ? `rgb(${colors.b})` : `rgb(${colors.a})`;
          ctx.beginPath(); ctx.arc(px, py, p.r * 0.75, 0, Math.PI * 2); ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
    };

    const frame = (now) => {
      if (!running) return;
      raf = requestAnimationFrame(frame);
      const dt = Math.min(64, now - lastTime);
      lastTime = now;
      if (document.hidden || !visibleRef.current) return;
      if (!enabledRef.current) return;
      const t = now / 1000;

      // refresh theme accent colours periodically
      colorTick += 1;
      if (colorTick % 30 === 0) colors = accent();

      const active = playingRef.current && audioEngine.connected;
      sampleSpectrum(active);

      ctx.clearRect(0, 0, width, heightPx);
      const s = styleRef.current;
      if (s === 'pulse') drawPulse(t);
      else if (s === 'react') drawReact(t);
      else drawFlow(t, dt);
    };

    raf = requestAnimationFrame(frame);
    return () => {
      running = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return (
    <div ref={wrapRef} className={`viz-wrap viz-${variant} ${className}`} style={{ height }} aria-hidden="true">
      <canvas ref={canvasRef} className="viz-canvas" />
    </div>
  );
}
