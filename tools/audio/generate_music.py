#!/usr/bin/env python3
"""
MUSICVERSE – Original soundtrack generator.

Synthesises 12 original instrumental tracks (composed procedurally for this
project, no third-party samples) and encodes them to MP3.

Usage:
    python3 tools/audio/generate_music.py            # generate everything
    python3 tools/audio/generate_music.py neon-horizons cosmic-resonance
    python3 tools/audio/generate_music.py --list

Requirements: numpy, scipy, imageio-ffmpeg (bundled ffmpeg binary) or a
system `ffmpeg` on PATH.
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import tempfile
import wave

import numpy as np
from scipy import signal

SR = 44100
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT_DIR = os.path.join(ROOT, "server", "public", "audio")

# ---------------------------------------------------------------------------
# Track specs. `duration` is the exact length (seconds) of the rendered file.
# ---------------------------------------------------------------------------
TRACKS = [
    {"slug": "cosmic-resonance", "genre": "ambient", "bpm": 76, "root": 52, "scale": "minor", "seed": 11, "duration": 168},
    {"slug": "nebula", "genre": "ambient", "bpm": 68, "root": 48, "scale": "dorian", "seed": 23, "duration": 156},
    {"slug": "neon-horizons", "genre": "synthwave", "bpm": 104, "root": 45, "scale": "minor", "seed": 31, "duration": 176},
    {"slug": "city-lights", "genre": "synthwave", "bpm": 92, "root": 50, "scale": "minor", "seed": 47, "duration": 162},
    {"slug": "midnight-milk-tea", "genre": "lofi", "bpm": 80, "root": 53, "scale": "dorian", "seed": 59, "duration": 158},
    {"slug": "rain-window", "genre": "lofi", "bpm": 72, "root": 48, "scale": "minor", "seed": 67, "duration": 148},
    {"slug": "afternoon-sun", "genre": "acoustic", "bpm": 110, "root": 55, "scale": "major", "seed": 71, "duration": 170},
    {"slug": "paper-planes", "genre": "acoustic", "bpm": 98, "root": 50, "scale": "major", "seed": 83, "duration": 162},
    {"slug": "golden-hour", "genre": "acoustic", "bpm": 86, "root": 57, "scale": "major", "seed": 97, "duration": 154},
    {"slug": "pulse-theory", "genre": "edm", "bpm": 124, "root": 48, "scale": "minor", "seed": 101, "duration": 172},
    {"slug": "rooftop-motion", "genre": "edm", "bpm": 120, "root": 50, "scale": "dorian", "seed": 113, "duration": 166},
    {"slug": "silver-linings", "genre": "dreampop", "bpm": 88, "root": 52, "scale": "major", "seed": 127, "duration": 164},
]

SCALES = {
    "major": [0, 2, 4, 5, 7, 9, 11],
    "minor": [0, 2, 3, 5, 7, 8, 10],
    "dorian": [0, 2, 3, 5, 7, 9, 10],
}

# Diatonic chord progressions expressed as (scale-degree root offset, chord quality)
# using a 7-note scale where degree indexes 0..6.
PROGRESSIONS = {
    "major": [
        [(0, "maj7"), (4, "maj"), (5, "min7"), (3, "maj")],      # I  V  vi  IV
        [(5, "min7"), (3, "maj"), (0, "maj7"), (4, "sus")],       # vi IV I  V
        [(0, "maj"), (3, "maj"), (5, "min7"), (4, "maj7")],
        [(3, "maj"), (0, "maj"), (5, "min7"), (4, "sus")],
    ],
    "minor": [
        [(0, "min9"), (5, "min7"), (2, "maj7"), (6, "maj")],      # i  VI III VII
        [(0, "min7"), (3, "min7"), (5, "maj7"), (4, "min")],      # i  iv VI  v
        [(5, "maj7"), (6, "maj"), (0, "min9"), (0, "min7")],
        [(0, "min"), (6, "maj"), (5, "maj7"), (3, "min7")],
    ],
    "dorian": [
        [(0, "min7"), (3, "maj"), (6, "maj7"), (3, "maj")],       # i  IV VII IV
        [(0, "min9"), (1, "maj"), (3, "maj7"), (6, "min7")],
        [(1, "maj7"), (3, "maj"), (0, "min7"), (0, "min7")],
        [(0, "min7"), (6, "maj"), (1, "maj7"), (3, "maj")],
    ],
}

CHORD_INTERVALS = {
    "maj": [0, 4, 7],
    "min": [0, 3, 7],
    "maj7": [0, 4, 7, 11],
    "min7": [0, 3, 7, 10],
    "min9": [0, 3, 7, 10, 14],
    "min6": [0, 3, 7, 9],
    "sus": [0, 5, 7],
    "add9": [0, 4, 7, 14],
    "min11": [0, 3, 7, 10, 17],
    "maj9": [0, 4, 7, 11, 14],
}


# ---------------------------------------------------------------------------
# DSP helpers
# ---------------------------------------------------------------------------
def midi_to_hz(m: float) -> float:
    return 440.0 * (2.0 ** ((m - 69.0) / 12.0))


def t_axis(duration: float, sr: int = SR) -> np.ndarray:
    return np.arange(int(round(duration * sr)), dtype=np.float64) / sr


def fade(sig: np.ndarray, attack: float = 0.005, release: float = 0.02, sr: int = SR) -> np.ndarray:
    n = len(sig)
    if n == 0:
        return sig
    a = min(int(attack * sr), n)
    r = min(int(release * sr), n)
    out = sig.copy()
    if a > 0:
        out[:a] *= np.linspace(0.0, 1.0, a) ** 0.7
    if r > 0:
        out[-r:] *= np.linspace(1.0, 0.0, r) ** 1.4
    return out


def adsr(n: int, a: float, d: float, s: float, r: float, sr: int = SR) -> np.ndarray:
    """Analogue-style ADSR envelope of n samples (times in seconds)."""
    env = np.zeros(n, dtype=np.float64)
    an, dn, rn = int(a * sr), int(d * sr), int(r * sr)
    sn = max(0, n - an - dn - rn)
    i = 0
    if an > 0:
        seg = np.linspace(0.0, 1.0, an, endpoint=False)
        env[i:i + an] = seg ** 0.8
        i += an
    if dn > 0 and i < n:
        seg = np.linspace(1.0, s, dn, endpoint=False) ** 1.6
        env[i:i + dn] = seg
        i += dn
    if sn > 0:
        env[i:i + sn] = s
        i += sn
    if rn > 0 and i < n:
        end = min(n, i + rn)
        env[i:end] = s * (np.linspace(1.0, 0.0, rn, endpoint=False) ** 1.5)[: end - i]
    return env


def butter_filt(sig: np.ndarray, kind: str, cutoff, order: int = 2, sr: int = SR) -> np.ndarray:
    nyq = sr / 2.0
    wn = np.array(cutoff, dtype=np.float64) / nyq if isinstance(cutoff, (tuple, list)) else cutoff / nyq
    wn = np.clip(wn, 1e-4, 0.999)
    sos = signal.butter(order, wn, btype=kind, output="sos")
    return signal.sosfilt(sos, sig, axis=0)


def saw(freq: float, t: np.ndarray, detune: float = 0.0, phase: float = 0.0) -> np.ndarray:
    """Band-limited sawtooth via additive synthesis."""
    f = freq * (2.0 ** (detune / 1200.0))
    max_h = max(1, int((SR * 0.45) / f))
    out = np.zeros_like(t)
    ph = 2 * np.pi * f * t + phase
    for h in range(1, max_h + 1):
        out += ((-1) ** (h + 1)) * np.sin(h * ph) / h
    return out * (2 / np.pi)


def square(freq: float, t: np.ndarray, detune: float = 0.0, duty: float = 0.5) -> np.ndarray:
    f = freq * (2.0 ** (detune / 1200.0))
    max_h = max(1, int((SR * 0.45) / f))
    out = np.zeros_like(t)
    ph = 2 * np.pi * f * t
    for h in range(1, max_h + 1, 2):
        out += np.sin(h * ph) / h
    return out * (4 / np.pi) * duty


def triangle(freq: float, t: np.ndarray, detune: float = 0.0) -> np.ndarray:
    f = freq * (2.0 ** (detune / 1200.0))
    max_h = max(1, int((SR * 0.45) / f))
    out = np.zeros_like(t)
    ph = 2 * np.pi * f * t
    for k in range(0, max_h // 2 + 1):
        h = 2 * k + 1
        out += ((-1) ** k) * np.sin(h * ph) / (h * h)
    return out * (8 / np.pi ** 2)


def sine(freq: float, t: np.ndarray) -> np.ndarray:
    return np.sin(2 * np.pi * freq * t)


def noise(n: int, color: str = "white", rng: np.random.Generator | None = None) -> np.ndarray:
    rng = rng or np.random.default_rng(0)
    w = rng.standard_normal(n)
    if color == "pink":
        # Paul Kellet approximation (filtered white noise)
        b = [0.049922035, -0.095993537, 0.050612699, -0.004408786]
        a = [1, -2.494956002, 2.017265875, -0.522189400]
        w = signal.lfilter(b, a, w)
    elif color == "brown":
        w = signal.lfilter([1], [1, -0.995], w)
    return w / (np.max(np.abs(w)) + 1e-9)


def supersaw(freq: float, t: np.ndarray, voices: int = 5, spread: float = 14.0, rng=None) -> np.ndarray:
    rng = rng or np.random.default_rng(1)
    out = np.zeros_like(t)
    for v in range(voices):
        det = (v - (voices - 1) / 2.0) / max(1, (voices - 1) / 2.0) * spread
        out += saw(freq, t, detune=det, phase=rng.uniform(0, 2 * np.pi))
    return out / voices


def reverb_ir(decay: float = 2.2, pre: float = 0.012, damp: float = 5200.0, length: float | None = None, seed: int = 0) -> np.ndarray:
    """Synthetic stereo impulse response (decorrelated noise with exponential decay)."""
    rng = np.random.default_rng(seed)
    dur = length or decay
    n = int(dur * SR)
    t = np.arange(n) / SR
    env = np.exp(-t * (6.9 / decay))
    ir = np.stack([rng.standard_normal(n) * env, rng.standard_normal(n) * env], axis=1)
    ir = butter_filt(ir, "lowpass", damp, order=2)
    ir = butter_filt(ir, "highpass", 140.0, order=2)
    p = int(pre * SR)
    ir = np.vstack([np.zeros((p, 2)), ir])
    ir /= np.sqrt(np.sum(ir ** 2, axis=0, keepdims=True)) + 1e-9
    return ir


class Mixer:
    """Stereo mixer with a shared convolution reverb send and tempo-synced echo."""

    def __init__(self, duration: float, bpm: float, seed: int = 0):
        self.n = int(round(duration * SR))
        self.duration = duration
        self.bpm = bpm
        self.beat = 60.0 / bpm
        self.dry = np.zeros((self.n, 2), dtype=np.float64)
        self.wet = np.zeros((self.n, 2), dtype=np.float64)
        self.ir = reverb_ir(decay=2.8, seed=seed + 5)

    def add(self, sig: np.ndarray, start: float, gain: float = 1.0, pan: float = 0.0,
            reverb: float = 0.0, echo: tuple | None = None):
        """Place a mono (or stereo) signal on the timeline."""
        if len(sig) == 0:
            return
        if sig.ndim == 1:
            ang = (pan + 1.0) * np.pi / 4.0
            stereo = np.stack([sig * np.cos(ang), sig * np.sin(ang)], axis=1) * np.sqrt(2.0)
        else:
            stereo = sig
        i0 = int(round(start * SR))
        # Clamp negative start offsets (e.g. tiny random humanisation offsets at t=0)
        if i0 < 0:
            stereo = stereo[-i0:]
            i0 = 0
        if i0 >= self.n or len(stereo) == 0:
            return
        i1 = min(self.n, i0 + len(stereo))
        seg = stereo[: i1 - i0] * gain
        self.dry[i0:i1] += seg
        if reverb > 0:
            self.wet[i0:i1] += seg * reverb
        if echo is not None:
            delay, fb, eg = echo
            d = int(delay * SR)
            k = d
            g = eg
            while k + i0 < self.n and g > 0.01:
                j1 = min(self.n, i0 + k + len(seg))
                part = seg[: j1 - (i0 + k)] * g
                self.dry[i0 + k:j1] += part * 0.55
                p2 = 0.0 if k % (2 * d) == 0 else 1.0
                self.wet[i0 + k:j1] += part * (0.8 * p2 + 0.2) * 0.7
                k += d
                g *= fb

    def render(self, target_peak: float = 0.89, fade_in: float = 0.02, fade_out: float = 3.0) -> np.ndarray:
        wet = signal.fftconvolve(self.wet, self.ir, mode="full", axes=0)[: self.n]
        mix = self.dry + wet * 0.9
        mix = butter_filt(mix, "highpass", 26.0, order=2)
        # gentle master saturation + normalisation
        peak = np.max(np.abs(mix)) + 1e-9
        mix = np.tanh(mix / peak * 1.35) / np.tanh(1.35)
        mix *= target_peak / (np.max(np.abs(mix)) + 1e-9)
        fi = int(fade_in * SR)
        fo = int(fade_out * SR)
        if fi > 0:
            mix[:fi] *= np.linspace(0, 1, fi)[:, None] ** 1.5
        if fo > 0:
            mix[-fo:] *= (np.linspace(1, 0, fo)[:, None] ** 1.3)
        return mix.astype(np.float32)


# ---------------------------------------------------------------------------
# Instruments (each returns a mono float64 array)
# ---------------------------------------------------------------------------
def kick(rng, f_start=132.0, f_end=46.0, decay=0.34, click=0.32, drive=1.6, dur=0.55) -> np.ndarray:
    t = t_axis(dur)
    f = f_end + (f_start - f_end) * np.exp(-t / 0.032)
    ph = 2 * np.pi * np.cumsum(f) / SR
    body = np.sin(ph) * np.exp(-t / decay)
    body = np.tanh(body * drive)
    cl = rng.standard_normal(len(t)) * np.exp(-t / 0.004) * click
    cl = butter_filt(cl, "bandpass", (1400.0, 5200.0), order=2)
    return fade(body + cl, 0.001, 0.03)


def snare(rng, tone=196.0, decay=0.17, noise_decay=0.135, bright=1.0, dur=0.45) -> np.ndarray:
    t = t_axis(dur)
    n = rng.standard_normal(len(t))
    n = butter_filt(n, "bandpass", (1100.0, 7200.0 * bright), order=2)
    n = n * np.exp(-t / noise_decay)
    body = np.sin(2 * np.pi * (tone + 60 * np.exp(-t / 0.02)) * t) * np.exp(-t / decay) * 0.55
    return fade(n * 0.95 + body, 0.001, 0.03)


def clap(rng, dur=0.4) -> np.ndarray:
    t = t_axis(dur)
    n = butter_filt(rng.standard_normal(len(t)), "bandpass", (900.0, 4200.0), order=2)
    env = np.zeros_like(t)
    for i, off in enumerate([0.0, 0.011, 0.023, 0.034]):
        mask = t >= off
        env[mask] += np.exp(-(t[mask] - off) / (0.012 if i < 3 else 0.11)) * (0.8 if i < 3 else 1.0)
    return fade(n * env * 0.9, 0.001, 0.03)


def hat(rng, decay=0.032, dur=0.14, tone=8200.0) -> np.ndarray:
    t = t_axis(dur)
    n = rng.standard_normal(len(t))
    n = butter_filt(n, "highpass", tone, order=3)
    env = np.exp(-t / decay)
    return fade(n * env, 0.0005, 0.01)


def rim(rng, dur=0.09) -> np.ndarray:
    t = t_axis(dur)
    n = butter_filt(rng.standard_normal(len(t)), "bandpass", (1500.0, 5200.0), order=2)
    body = np.sin(2 * np.pi * 820 * t) * np.exp(-t / 0.012) * 0.6
    return fade(n * np.exp(-t / 0.011) * 0.8 + body, 0.0005, 0.01)


def crash(rng, dur=2.4, decay=0.75) -> np.ndarray:
    t = t_axis(dur)
    n = butter_filt(rng.standard_normal(len(t)), "highpass", 4200.0, order=2)
    env = np.exp(-t / decay)
    return fade(n * env * 0.7, 0.002, 0.25)


def riser(rng, dur=3.5, f0=300.0, f1=9000.0) -> np.ndarray:
    n = int(dur * SR)
    t = np.arange(n) / SR
    x = rng.standard_normal(n)
    # sweep a resonant bandpass across the noise using overlapping blocks
    out = np.zeros(n)
    blocks = 36
    bl = n // blocks
    for i in range(blocks):
        a = i * bl
        b = n if i == blocks - 1 else (i + 1) * bl
        fc = f0 * (f1 / f0) ** (i / (blocks - 1))
        seg = x[max(0, a - 2200):b]
        seg = butter_filt(seg, "bandpass", (fc * 0.7, min(fc * 1.6, 20000.0)), order=2)
        seg = seg[-(b - a):]
        w = np.ones(b - a)
        k = min(bl // 2, b - a)
        if i > 0:
            w[:k] = np.linspace(0, 1, k)
        if i < blocks - 1:
            w[-k:] = np.linspace(1, 0, k)
        out[a:b] = seg * w
    env = (t / dur) ** 2.2
    return fade(out * env, 0.05, 0.12)


def pluck(freq: float, dur: float, rng, decay: float = 2.4, tone: float = 0.55, bright: float = 0.7) -> np.ndarray:
    """Karplus-Strong plucked string via a feedback comb filter."""
    n = int(dur * SR)
    L = max(2, int(round(SR / freq)))
    exc = rng.standard_normal(L)
    exc = butter_filt(exc, "lowpass", 1200.0 + 5200.0 * bright, order=2)
    exc -= np.mean(exc)
    a = np.zeros(L + 1)
    a[0] = 1.0
    g = np.exp(-6.9 / (decay * freq))  # per-period damping
    a[L] = -g * 0.985
    # damping in the loop: (1-tone) direct + tone delayed by one sample
    b = np.zeros(L + 2)
    b[0] = 1.0 - tone
    b[1] = tone
    y = signal.lfilter(b, a, np.concatenate([exc, np.zeros(n)]))[:n]
    y = fade(y, 0.0015, min(0.12, dur * 0.4))
    return y / (np.max(np.abs(y)) + 1e-9)


def epiano(freq: float, dur: float, rng, vel: float = 1.0) -> np.ndarray:
    """FM electric piano / Rhodes-ish tone."""
    t = t_axis(dur)
    mod_env = np.exp(-t / 0.22) * 1.9 + 0.15
    body = np.sin(2 * np.pi * freq * t + mod_env * np.sin(2 * np.pi * freq * 2.0 * t + 0.3))
    tine = np.sin(2 * np.pi * freq * 7.02 * t) * np.exp(-t / 0.045) * 0.16
    env = np.exp(-t / (0.9 + 0.5 * dur)) * (1 - np.exp(-t / 0.004))
    trem = 1.0 + 0.05 * np.sin(2 * np.pi * 4.8 * t + rng.uniform(0, 6))
    return (body + tine) * env * trem * vel * 0.5


def epiano_chord(notes: list[int], dur: float, rng, strum: float = 0.012) -> np.ndarray:
    n = int((dur + 0.6) * SR)
    out = np.zeros(n)
    for i, m in enumerate(notes):
        s = epiano(midi_to_hz(m), dur + 0.5, rng, vel=1.0 - 0.06 * i)
        i0 = int(i * strum * SR)
        out[i0:i0 + len(s)] += s[: n - i0]
    return out


def bell(freq: float, dur: float, ratio: float = 3.5, index: float = 2.4, decay: float = 0.9) -> np.ndarray:
    t = t_axis(dur)
    mod = np.exp(-t / (decay * 0.35)) * index * np.sin(2 * np.pi * freq * ratio * t)
    s = np.sin(2 * np.pi * freq * t + mod) * np.exp(-t / decay)
    s += 0.25 * np.sin(2 * np.pi * freq * 2.0 * t) * np.exp(-t / (decay * 0.5))
    return fade(s * 0.5, 0.002, 0.05)


def pluck_synth(freq: float, dur: float, cutoff: float = 3200.0, decay: float = 0.22, wave: str = "saw") -> np.ndarray:
    """Short analogue-style synth pluck (filtered saw/square with decaying cutoff)."""
    t = t_axis(dur)
    if wave == "square":
        raw = square(freq, t) * 0.6 + saw(freq, t, detune=7) * 0.4
    else:
        raw = saw(freq, t) * 0.7 + saw(freq, t, detune=-9) * 0.3
    env = np.exp(-t / decay) * (1 - np.exp(-t / 0.003))
    # brightness sweep by blending two low-passed copies
    lo = butter_filt(raw, "lowpass", min(cutoff * 0.35, 8000.0), order=2)
    hi = butter_filt(raw, "lowpass", cutoff, order=2)
    mixf = np.exp(-t / (decay * 0.9))
    return fade((hi * mixf + lo * (1 - mixf)) * env, 0.001, 0.02) * 0.6


def pad_chord(notes: list[int], dur: float, rng, cutoff: float = 1800.0, attack: float = 1.2,
              release: float = 1.8, voices: int = 5, spread: float = 13.0) -> np.ndarray:
    n = int((dur + release) * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    for i, m in enumerate(notes):
        out += supersaw(midi_to_hz(m), t, voices=voices, spread=spread, rng=rng) * (0.9 if i else 1.0)
    out /= len(notes)
    out = butter_filt(out, "lowpass", cutoff, order=2)
    env = np.ones(n)
    an = int(attack * SR)
    rn = int(release * SR)
    env[:an] = np.sin(np.linspace(0, np.pi / 2, an)) ** 1.5
    env[-rn:] = np.linspace(1, 0, rn) ** 1.8
    return out * env


def bass_note(freq: float, dur: float, cutoff: float = 380.0, decay: float = 0.5, sub: float = 0.7, drive: float = 1.2) -> np.ndarray:
    t = t_axis(dur)
    raw = saw(freq, t) * 0.55 + square(freq, t, duty=0.5) * 0.25
    raw = butter_filt(raw, "lowpass", cutoff, order=2)
    env = np.exp(-t / decay) * (1 - np.exp(-t / 0.006))
    s = np.sin(2 * np.pi * freq * t) * sub
    y = fade((raw + s) * env, 0.002, 0.04)
    return np.tanh(y * drive) * 0.62


def lead_voice(freq: float, dur: float, vib: float = 0.22, vib_rate: float = 5.4, cutoff: float = 3600.0,
               wave: str = "saw", attack: float = 0.02, release: float = 0.14) -> np.ndarray:
    t = t_axis(dur)
    vibr = 1.0 + vib * 1e-2 * np.sin(2 * np.pi * vib_rate * t) * np.clip(t / 0.25, 0, 1)
    ph = 2 * np.pi * np.cumsum(freq * vibr) / SR
    if wave == "saw":
        raw = np.zeros_like(t)
        max_h = max(1, int((SR * 0.42) / freq))
        for h in range(1, max_h + 1):
            raw += ((-1) ** (h + 1)) * np.sin(h * ph) / h
        raw *= 2 / np.pi
    elif wave == "tri":
        raw = np.zeros_like(t)
        max_h = max(1, int((SR * 0.42) / freq))
        for k in range(0, max_h // 2 + 1):
            h = 2 * k + 1
            raw += ((-1) ** k) * np.sin(h * ph) / (h * h)
        raw *= 8 / np.pi ** 2
    else:  # soft sine + breath
        raw = np.sin(ph) + 0.18 * np.sin(2 * ph) + 0.06 * np.sin(3 * ph)
    raw = butter_filt(raw, "lowpass", cutoff, order=2)
    env = adsr(len(t), attack, 0.09, 0.78, min(release, dur * 0.6))
    return raw * env * 0.55


def flute(freq: float, dur: float, rng) -> np.ndarray:
    t = t_axis(dur)
    vibr = 1.0 + 0.004 * np.sin(2 * np.pi * 5.1 * t) * np.clip(t / 0.3, 0, 1)
    ph = 2 * np.pi * np.cumsum(freq * vibr) / SR
    tone = np.sin(ph) + 0.22 * np.sin(2 * ph) + 0.07 * np.sin(3 * ph)
    breath = butter_filt(rng.standard_normal(len(t)), "bandpass", (freq * 1.5, min(freq * 5, 9000.0)), order=2) * 0.13
    env = adsr(len(t), 0.06, 0.12, 0.82, min(0.22, dur * 0.5))
    return (tone + breath) * env * np.sin(np.clip(t / 0.05, 0, 1) * np.pi / 2) * 0.42


# ---------------------------------------------------------------------------
# Theory helpers
# ---------------------------------------------------------------------------
def deg_to_midi(root: int, scale: str, degree: int, base_octave: int = 0) -> int:
    sc = SCALES[scale]
    o, d = divmod(degree, 7)
    return root + sc[d] + 12 * (o + base_octave)


def chord_midis(root: int, scale: str, deg: int, quality: str, base_octave: int = 0) -> list[int]:
    d = deg_to_midi(root, scale, deg, base_octave)
    return [d + iv for iv in CHORD_INTERVALS[quality]]


def melody_phrase(root: int, scale: str, bars: int, rng, register: int = 2, density: float = 0.62,
                  steps: int = 8, long_bias: float = 0.18) -> list[tuple[int, int]]:
    """Return list of (step_offset, length_in_steps) with MIDI notes, scale-locked."""
    sc = SCALES[scale]
    lo = register * 7
    seq = []
    pos = 0
    last_idx = rng.integers(2, 6)
    while pos < bars * steps:
        idx = int(np.clip(last_idx + rng.integers(-2, 3), 0, 13))
        ln = 1
        if rng.random() < long_bias:
            ln = 2 if pos % 2 == 0 else 1
        if rng.random() < long_bias * 0.55 and ln == 2 and pos % 4 == 0:
            ln = 4
        ln = min(ln, bars * steps - pos)
        if rng.random() < density:
            o, dd = divmod(lo + idx, 7)
            seq.append((pos, ln, root + sc[dd] + 12 * o))
        last_idx = idx
        pos += ln
    return seq


# ---------------------------------------------------------------------------
# Arrangements
# ---------------------------------------------------------------------------
def arrangement_ambient(spec, rng):
    dur, bpm, root, scale = spec["duration"], spec["bpm"], spec["root"], spec["scale"]
    beat = 60.0 / bpm
    bar = beat * 4
    mx = Mixer(dur, bpm, seed=spec["seed"])
    prog = PROGRESSIONS[scale][spec["seed"] % 4]
    nbars = int(np.ceil(dur / bar)) + 1

    # 1) Evolving pad bed (long chords, slow cutoff motion via layered adds)
    for b in range(0, nbars, 2):
        ch = chord_midis(root, scale, prog[(b // 2) % len(prog)][0], prog[(b // 2) % len(prog)][1], base_octave=1)
        notes = [m + 12 for m in ch[:4]] + [ch[0]]
        p = pad_chord(notes, bar * 2 * 0.98, rng, cutoff=1500.0 + 500 * np.sin(b * 0.35), attack=2.2, release=2.6, voices=7, spread=18)
        mx.add(p, b * bar, gain=0.34, reverb=0.55, pan=0.0)
        # airy high shimmer layer
        top = [m + 24 for m in ch[:3]]
        sh = pad_chord(top, bar * 2 * 0.9, rng, cutoff=4200.0, attack=3.0, release=2.4, voices=5, spread=22)
        mx.add(sh, b * bar + 0.15, gain=0.095, reverb=0.8, pan=0.25 if (b // 2) % 2 else -0.25)

    # 2) Deep sub bass pulses
    for b in range(0, nbars):
        if b % 2 == 0:
            d = chord_midis(root, scale, prog[(b // 2) % len(prog)][0], "maj", base_octave=-1)[0]
            f = midi_to_hz(d - 12 if d - 12 >= 26 else d)
            t = t_axis(bar * 1.85)
            s = (np.sin(2 * np.pi * f * t) + 0.18 * np.sin(4 * np.pi * f * t)) * adsr(len(t), 1.2, 0.6, 0.7, 2.0)
            mx.add(s * 0.5, b * bar, gain=0.36, reverb=0.05)

    # 3) Bell / glass arpeggio (sparse, generative, delay-drenched)
    chord_cache = []
    for b in range(nbars):
        deg, q = prog[(b // 2) % len(prog)]
        chord_cache.append(chord_midis(root, scale, deg, q, base_octave=3))
    step = beat / 2
    density = 0.36
    for i in range(int(dur / step)):
        if rng.random() > density:
            continue
        b = int(i * step / bar)
        ch = chord_cache[min(b, len(chord_cache) - 1)]
        m = ch[int(rng.integers(0, len(ch))) ] + (12 if rng.random() < 0.6 else 0)
        f = midi_to_hz(m)
        s = bell(f, 2.2, ratio=3.5 if rng.random() < 0.75 else 2.0, index=1.8 + rng.random(), decay=0.75 + rng.random() * 0.6)
        mx.add(s, i * step + rng.uniform(-0.01, 0.01), gain=0.2 + 0.12 * rng.random(),
               pan=rng.uniform(-0.55, 0.55), reverb=0.65, echo=(beat * 1.5, 0.42, 0.4))

    # 4) Soft motif lead in the middle section (flute-like)
    start_bar = 8
    end_bar = max(start_bar + 8, nbars - 10)
    for phrase_start in range(start_bar, end_bar, 8):
        deg, q = prog[((phrase_start // 2) % len(prog))]
        ch = chord_midis(root, scale, deg, q, base_octave=3)
        phrase = melody_phrase(root, scale, 8, rng, register=3, density=0.4, steps=4, long_bias=0.45)
        for (pos, ln, m) in phrase:
            d = ln * (bar / 4) * 0.94
            s = flute(midi_to_hz(m), max(0.5, d), rng)
            mx.add(s, phrase_start * bar + pos * (bar / 4), gain=0.34, pan=rng.uniform(-0.2, 0.2), reverb=0.7, echo=(beat * 2, 0.35, 0.32))

    # 5) Cosmic wind texture + distant sub-boom every 8 bars
    t = t_axis(dur)
    wind = butter_filt(rng.standard_normal(len(t)), "bandpass", (350.0, 1900.0), order=2)
    wind_env = (0.5 + 0.5 * np.sin(2 * np.pi * t / (bar * 8) - 1.2)) ** 2
    mx.add(wind * wind_env, 0.0, gain=0.045, reverb=0.4)
    for b in range(0, nbars, 8):
        s = kick(rng, f_start=60, f_end=34, decay=1.1, click=0.0, drive=1.1, dur=2.4)
        mx.add(s, b * bar, gain=0.3, reverb=0.5)
    return mx.render(fade_out=6.0)


def arrangement_lofi(spec, rng):
    dur, bpm, root, scale = spec["duration"], spec["bpm"], spec["root"], spec["scale"]
    beat = 60.0 / bpm
    bar = beat * 4
    mx = Mixer(dur, bpm, seed=spec["seed"])
    prog = PROGRESSIONS[scale][spec["seed"] % 4]
    nbars = int(np.ceil(dur / bar)) + 1
    swing = 0.14  # 16th-note swing amount

    def sw(i16: int) -> float:
        """Position of 16th step i with swing."""
        b, s = divmod(i16, 4)
        off = 0.0
        if s == 2:
            off = swing * beat / 4 * 1.6
        elif s in (1, 3):
            off = (swing * beat / 4 * 1.2) if s == 3 else 0.0
        return b * beat + s * beat / 4 + off

    section = lambda b: "intro" if b < 4 else ("A" if b < 16 else ("B" if b < 28 else ("A2" if b < 40 else "out")))
    total_e = int(nbars * 16)

    for e in range(total_e):
        b, s = divmod(e, 16)
        sec = section(b)
        when = sw(e)
        # ---- drums
        if sec != "out":
            if not (sec == "intro" and b < 2):
                if s in (0, 7, 10) and (not (sec == "B" and s == 7 and b % 2 == 1)):
                    mx.add(kick(rng, f_start=118, f_end=47, decay=0.3, click=0.22, drive=1.4), when, gain=0.82, reverb=0.03)
                if s in (4, 12):
                    mx.add(snare(rng, tone=185, decay=0.13, noise_decay=0.11, bright=0.55), when, gain=0.42, reverb=0.22)
                    if rng.random() < 0.35:
                        mx.add(rim(rng), when + 0.02, gain=0.2, reverb=0.2, pan=0.2)
                if s % 2 == 0 or (sec in ("B",) and s in (3, 11, 15)):
                    g = 0.18 if s % 4 == 0 else 0.11
                    mx.add(hat(rng, decay=0.022 + 0.01 * rng.random(), tone=6800), when, gain=g + 0.03 * rng.random(), pan=0.22, reverb=0.05)
                if s in (2, 9, 14) and rng.random() < 0.4:
                    mx.add(hat(rng, decay=0.016, tone=7600), when + rng.uniform(0.004, 0.02), gain=0.08, pan=-0.25)
        # ---- bass
        deg, q = prog[(b // 2) % len(prog)]
        if sec != "intro" and sec != "out" and s in (0, 6, 10):
            rootm = deg_to_midi(root, scale, deg, base_octave=-1)
            if s == 10 and rng.random() < 0.5:
                rootm += 7
            d = beat * (1.35 if s == 0 else 0.8)
            mx.add(bass_note(midi_to_hz(rootm), d, cutoff=300.0, decay=0.55, sub=0.85, drive=1.3), when, gain=0.6, reverb=0.02)

    # ---- chords (dusty e-piano), 2-bar sustain with re-articulation
    for b in range(0, nbars, 2):
        sec = section(b)
        if sec == "out" and b > nbars - 3:
            pass
        deg, q = prog[(b // 2) % len(prog)]
        ch = chord_midis(root, scale, deg, q, base_octave=1)
        vel = 1.0 if sec in ("A", "B", "A2") else 0.8
        s1 = epiano_chord(ch, bar * 2 * 0.96, rng, strum=0.02)
        mx.add(s1, b * bar, gain=0.34 * vel, reverb=0.35, pan=-0.08, echo=(beat * 1.5, 0.25, 0.22))
        if sec in ("B", "A2"):
            # soft re-hit on beat 3.5 for movement
            s2 = epiano_chord([m + 12 for m in ch[:3]], bar * 0.5, rng, strum=0.015)
            mx.add(s2, b * bar + beat * 2.5, gain=0.15, reverb=0.4, pan=0.2)

    # ---- lead melody (B and A2 sections), mellow triangle/sine with echo
    for b0 in range(16, nbars - 4, 8):
        phrase = melody_phrase(root, scale, 8, rng, register=3, density=0.5, steps=4, long_bias=0.42)
        for (pos, ln, m) in phrase:
            d = ln * beat * 0.92
            s = lead_voice(midi_to_hz(m), max(0.3, d), vib=0.3, cutoff=2100.0, wave="tri", attack=0.03, release=0.2)
            mx.add(s, b0 * bar + pos * beat, gain=0.38, reverb=0.42, pan=0.12, echo=(beat * 1.5, 0.36, 0.36))

    # ---- vinyl crackle + rain-ish warm noise floor
    t = t_axis(dur)
    crackle = np.zeros(len(t))
    n_imp = int(dur * 26)
    idx = rng.integers(0, len(t) - 400, n_imp)
    for i in idx:
        ln = int(rng.integers(12, 70))
        crackle[i:i + ln] += rng.standard_normal(ln) * np.exp(-np.arange(ln) / (ln * 0.25)) * rng.uniform(0.2, 1.0)
    crackle = butter_filt(crackle, "bandpass", (900.0, 5200.0), order=2)
    mx.add(crackle, 0.0, gain=0.05, reverb=0.0)
    hiss = butter_filt(rng.standard_normal(len(t)), "bandpass", (500.0, 3400.0), order=2)
    mx.add(hiss, 0.0, gain=0.014)
    if "rain" in spec["slug"]:
        rain = butter_filt(rng.standard_normal(len(t)), "bandpass", (1400.0, 6200.0), order=2)
        rain *= 0.65 + 0.35 * np.sin(2 * np.pi * t / 17.0) ** 2
        mx.add(rain, 0.0, gain=0.075, reverb=0.25)
        hi_rain = butter_filt(rng.standard_normal(len(t)), "highpass", 5200.0, order=2)
        mx.add(hi_rain * (0.6 + 0.4 * np.sin(2 * np.pi * t / 9.0) ** 2), 0.0, gain=0.028)
    # subtle master low-pass for warmth (applied post-render via separate step)
    out = mx.render(fade_out=4.5)
    return out


def arrangement_synthwave(spec, rng):
    dur, bpm, root, scale = spec["duration"], spec["bpm"], spec["root"], spec["scale"]
    beat = 60.0 / bpm
    bar = beat * 4
    mx = Mixer(dur, bpm, seed=spec["seed"])
    prog = PROGRESSIONS[scale][spec["seed"] % 4]
    nbars = int(np.ceil(dur / bar)) + 1

    def section(b):
        if b < 4: return "intro"
        if b < 12: return "verse"
        if b < 20: return "chorus"
        if b < 28: return "verse2"
        if b < 40: return "chorus2"
        if b < 44: return "break"
        if b < 52: return "chorus3"
        return "outro"

    drums_on = lambda sec: sec in ("verse", "chorus", "verse2", "chorus2", "chorus3", "outro")

    # ---- drums
    for b in range(nbars):
        sec = section(b)
        for s in range(16):
            when = b * bar + s * beat / 4
            if drums_on(sec):
                if s % 4 == 0:
                    mx.add(kick(rng, f_start=150, f_end=48, decay=0.26, click=0.42, drive=1.9), when, gain=0.95, reverb=0.04)
                if s in (4, 12):
                    sn = snare(rng, tone=190, decay=0.16, noise_decay=0.15, bright=1.15)
                    mx.add(sn, when, gain=0.62, reverb=0.5)
                if s % 2 == 0:
                    mx.add(hat(rng, decay=0.03 if s % 4 else 0.045, tone=7800), when, gain=0.2 if s % 4 == 2 else 0.13, pan=0.18, reverb=0.06)
                if sec in ("chorus", "chorus2", "chorus3") and s == 14:
                    mx.add(hat(rng, decay=0.09, dur=0.25, tone=7000), when, gain=0.13, pan=-0.15)
            if sec == "break" and s in (4, 12):
                mx.add(snare(rng, tone=180, decay=0.2, noise_decay=0.2, bright=0.8), when, gain=0.45, reverb=0.75)
        if sec in ("chorus", "chorus2", "chorus3") and b % 8 == 0:
            mx.add(crash(rng), b * bar, gain=0.26, reverb=0.4, pan=0.12)

    # ---- sidechained pad chords (one 2-bar chord per 2 bars, with pumping)
    for b in range(0, nbars, 2):
        sec = section(b)
        deg, q = prog[(b // 2) % len(prog)]
        ch = chord_midis(root, scale, deg, q, base_octave=1)
        notes = [m + 12 for m in ch] + [ch[0] + 24]
        pd = pad_chord(notes, bar * 2 * 0.99, rng, cutoff=2600.0 if "chorus" in sec else 1700.0, attack=0.08, release=0.35, voices=7, spread=16)
        # pumping envelope on 8ths
        t = np.arange(len(pd)) / SR
        pump = 1.0 - 0.55 * np.exp(-((t % (beat / 2)) / 0.085))
        mx.add(pd * pump[:, None] if pd.ndim > 1 else pd * pump, b * bar, gain=0.36, reverb=0.4, pan=0.0)

    # ---- synth bass: 16th-note octave pulse
    for b in range(0, nbars):
        sec = section(b)
        if sec in ("intro", "break"):
            continue
        deg, q = prog[(b // 2) % len(prog)]
        base = deg_to_midi(root, scale, deg, base_octave=-2)
        if base < 28:
            base += 12
        patt = [0, 0, 12, 0, 0, 12, 0, 12, 0, 0, 12, 0, 0, 12, 7, 12]
        for s in range(16):
            if s in (3, 7, 11, 15) and sec in ("verse", "verse2"):
                continue
            m = base + patt[s]
            d = beat / 4 * 0.86
            n = bass_note(midi_to_hz(m), d, cutoff=420.0 + 420.0 * (sec in ("chorus", "chorus2", "chorus3")), decay=0.16, sub=0.75, drive=1.7)
            mx.add(n, b * bar + s * beat / 4, gain=0.62, reverb=0.02)

    # ---- arpeggio pluck (16ths), bright in chorus
    for b in range(0, nbars):
        sec = section(b)
        if sec in ("intro",):
            continue
        deg, q = prog[(b // 2) % len(prog)]
        ch = chord_midis(root, scale, deg, q, base_octave=2)
        seq = [ch[0], ch[1], ch[2], ch[0] + 12, ch[2], ch[1], ch[3 % len(ch)], ch[2]]
        for s in range(16):
            if sec in ("break",) and s % 4 != 0:
                continue
            m = seq[s % len(seq)] + (12 if s >= 8 and s % 2 == 1 else 0)
            cutoff = 4600.0 if "chorus" in sec else 2500.0
            snd = pluck_synth(midi_to_hz(m), beat / 4 * 1.6, cutoff=cutoff, decay=0.11 + 0.03 * (s % 2), wave="square" if s % 2 else "saw")
            mx.add(snd, b * bar + s * beat / 4, gain=0.28 if "chorus" in sec else 0.2, pan=-0.3 if s % 2 == 0 else 0.3,
                   reverb=0.3, echo=(beat * 0.75, 0.4, 0.3))

    # ---- lead melody in choruses (call & response over 8 bars)
    for b0 in (12, 28, 44 + 8):
        if b0 >= nbars - 4:
            continue
        phrase = melody_phrase(root, scale, 8, rng, register=3, density=0.66, steps=4, long_bias=0.38)
        for (pos, ln, m) in phrase:
            d = ln * beat * 0.9
            for det, pan in ((0, 0.0), (-8, -0.35), (8, 0.35)):
                s = lead_voice(midi_to_hz(m), max(0.25, d), vib=0.26, cutoff=4200.0, wave="saw", attack=0.015, release=0.12, )
                if det:
                    # re-pitch by transposing a fresh voice
                    s = lead_voice(midi_to_hz(m + det / 100.0), max(0.25, d), vib=0.26, cutoff=4200.0, wave="saw", attack=0.015, release=0.12)
                mx.add(s, b0 * bar + pos * beat, gain=0.3 if det == 0 else 0.2, pan=pan, reverb=0.45, echo=(beat * 0.75, 0.35, 0.3))

    # ---- shimmer pad top
    for b in range(0, nbars, 4):
        deg, q = prog[(b // 2) % len(prog)]
        ch = chord_midis(root, scale, deg, q, base_octave=3)
        sh = pad_chord([m + 12 for m in ch[:3]], bar * 4 * 0.95, rng, cutoff=5200.0, attack=1.6, release=2.0, voices=5, spread=20)
        mx.add(sh, b * bar, gain=0.09, reverb=0.7)

    return mx.render(fade_out=4.0)


def arrangement_edm(spec, rng):
    dur, bpm, root, scale = spec["duration"], spec["bpm"], spec["root"], spec["scale"]
    beat = 60.0 / bpm
    bar = beat * 4
    mx = Mixer(dur, bpm, seed=spec["seed"])
    prog = PROGRESSIONS[scale][spec["seed"] % 4]
    nbars = int(np.ceil(dur / bar)) + 1

    def section(b):
        if b < 4: return "intro"
        if b < 12: return "verse"
        if b < 16: return "build"
        if b < 28: return "drop"
        if b < 32: return "break"
        if b < 36: return "build2"
        if b < 48: return "drop2"
        return "outro"

    for b in range(nbars):
        sec = section(b)
        for s in range(16):
            when = b * bar + s * beat / 4
            # ---- kick
            if sec in ("verse", "drop", "drop2", "intro", "outro") and s % 4 == 0:
                mx.add(kick(rng, f_start=165, f_end=44, decay=0.3, click=0.5, drive=2.3), when, gain=1.0, reverb=0.03)
            # ---- clap / snare
            if sec in ("drop", "drop2") and s in (4, 12):
                mx.add(clap(rng), when, gain=0.62, reverb=0.3)
                mx.add(snare(rng, tone=200, decay=0.12, noise_decay=0.12, bright=1.3), when, gain=0.3, reverb=0.2)
            if sec in ("verse",) and s in (4, 12):
                mx.add(clap(rng), when, gain=0.36, reverb=0.25)
            # ---- hats
            if sec in ("verse", "drop", "drop2", "intro"):
                if s % 4 == 2:
                    mx.add(hat(rng, decay=0.085, dur=0.22, tone=7200), when, gain=0.3 if sec in ("drop", "drop2") else 0.16, pan=0.15, reverb=0.08)
                elif s % 2 == 0:
                    mx.add(hat(rng, decay=0.02, tone=8600), when, gain=0.12, pan=-0.2)
                elif sec in ("drop", "drop2"):
                    mx.add(hat(rng, decay=0.014, tone=9000), when, gain=0.07 + 0.03 * rng.random(), pan=0.28)
            # ---- snare roll in builds
            if sec in ("build", "build2"):
                prog_b = (s / 16.0) + ((b - (12 if sec == "build" else 32)) * 1.0)
                step = 4 if prog_b < 1.5 else (2 if prog_b < 2.5 else 1)
                if s % step == 0:
                    g = 0.16 + 0.5 * min(1.0, prog_b / 3.6)
                    mx.add(snare(rng, tone=195, decay=0.09, noise_decay=0.07, bright=1.2), when, gain=g * 0.62, reverb=0.2, pan=0.05)
        # crash on drops
        if sec in ("drop", "drop2") and (b in (16, 36) or b % 8 == 0):
            mx.add(crash(rng, dur=2.6, decay=0.9), b * bar, gain=0.3, reverb=0.4, pan=-0.1)
        # riser before builds
        if b in (11, 35):
            r = riser(rng, dur=bar, f0=250.0, f1=10000.0)
            mx.add(r, b * bar, gain=0.34, reverb=0.3)
        if b in (15, 31, 39):
            r = riser(rng, dur=bar * 0.9, f0=400.0, f1=11000.0)
            mx.add(r, b * bar + bar * 0.1, gain=0.36, reverb=0.3)

    # ---- sub bass + rolling bassline
    for b in range(nbars):
        sec = section(b)
        deg, q = prog[(b // 2) % len(prog)]
        base = deg_to_midi(root, scale, deg, base_octave=-2)
        if base < 28: base += 12
        for s in range(16):
            if sec in ("break", "build", "build2"):
                continue
            if s % 4 == 0:
                continue  # leave room for the kick
            patt = [0, 0, 0, 12, 0, 0, 12, 0, 0, 0, 12, 0, 0, 0, 7, 12]
            m = base + patt[s]
            d = beat / 4 * 0.8
            n = bass_note(midi_to_hz(m), d, cutoff=520.0 if s != 0 else 380.0, decay=0.13, sub=0.85, drive=1.8)
            mx.add(n, b * bar + s * beat / 4, gain=0.48 if s % 4 != 2 else 0.6, reverb=0.01)
        if sec in ("break", "build", "build2"):
            # sustained sub during breakdown
            d = bar * 0.96
            t = t_axis(d)
            f = midi_to_hz(base)
            sub = (np.sin(2 * np.pi * f * t) + 0.2 * np.sin(4 * np.pi * f * t)) * adsr(len(t), 0.1, 0.3, 0.8, 0.2)
            mx.add(sub * 0.55, b * bar, gain=0.4)

    # ---- sidechained chord stabs / pads
    for b in range(0, nbars, 2):
        sec = section(b)
        if sec in ("intro", "outro"):
            continue
        deg, q = prog[(b // 2) % len(prog)]
        ch = chord_midis(root, scale, deg, q, base_octave=1)
        notes = [m + 12 for m in ch] + [ch[0] + 24]
        pd = pad_chord(notes, bar * 2 * 0.99, rng, cutoff=3200.0 if "drop" in sec else 1900.0, attack=0.03, release=0.25, voices=7, spread=17)
        t = np.arange(len(pd)) / SR
        pump = 1.0 - 0.72 * np.exp(-((t % beat) / 0.075))
        mx.add(pd * pump, b * bar, gain=0.42 if "drop" in sec else 0.3, reverb=0.35)
        # offbeat stabs in drops
        if "drop" in sec:
            for s in (2, 6, 10, 14):
                st = pad_chord([m + 12 for m in ch[:4]], beat * 0.42, rng, cutoff=5200.0, attack=0.005, release=0.12, voices=5, spread=14)
                mx.add(st * 0.8, b * bar + s * beat / 4 + (bar if s == 2 and False else 0), gain=0.26, reverb=0.3, echo=(beat * 0.75, 0.25, 0.25))

    # ---- pluck arp lead in drops (16ths)
    for b in range(nbars):
        sec = section(b)
        if "drop" not in sec and sec != "verse":
            continue
        deg, q = prog[(b // 2) % len(prog)]
        ch = chord_midis(root, scale, deg, q, base_octave=3)
        seq = [ch[0], ch[2], ch[1], ch[2] + 12, ch[0] + 12, ch[2], ch[1] + 12, ch[3 % len(ch)]]
        for s in range(16):
            m = seq[s % 8]
            snd = pluck_synth(midi_to_hz(m), beat / 4 * 1.3, cutoff=6200.0 if "drop" in sec else 3400.0, decay=0.085, wave="saw")
            mx.add(snd, b * bar + s * beat / 4, gain=0.26 if "drop" in sec else 0.14, pan=0.32 if s % 2 else -0.32, reverb=0.3, echo=(beat * 0.75, 0.38, 0.3))

    # ---- big lead hook in drops (bars 16-28 and 36-48)
    for b0 in (16, 36):
        phrase = melody_phrase(root, scale, 12, rng, register=3, density=0.72, steps=4, long_bias=0.3)
        for (pos, ln, m) in phrase:
            d = ln * beat * 0.88
            for cents, pan, g in ((0, 0, 0.32), (-10, -0.4, 0.2), (10, 0.4, 0.2)):
                s = lead_voice(midi_to_hz(m + cents / 100.0), max(0.22, d), vib=0.22, cutoff=5200.0, wave="saw", attack=0.01, release=0.1)
                mx.add(s, b0 * bar + pos * beat, gain=g, pan=pan, reverb=0.4, echo=(beat * 0.75, 0.33, 0.3))

    return mx.render(fade_out=4.0)


def arrangement_acoustic(spec, rng):
    dur, bpm, root, scale = spec["duration"], spec["bpm"], spec["root"], spec["scale"]
    beat = 60.0 / bpm
    bar = beat * 4
    mx = Mixer(dur, bpm, seed=spec["seed"])
    prog = PROGRESSIONS[scale][spec["seed"] % 4]
    nbars = int(np.ceil(dur / bar)) + 1
    style = spec["slug"]

    def section(b):
        if b < 4: return "intro"
        if b < 12: return "A"
        if b < 20: return "B"
        if b < 32: return "A2"
        if b < 40: return "B2"
        if b < 48: return "bridge"
        if b < 60: return "A3"
        return "outro"

    # ---- fingerpicked guitar arpeggio (Karplus-Strong)
    patterns = {
        "afternoon-sun": [0, 2, 3, 4, 3, 2, 1, 2, 3, 4, 5, 4, 3, 2, 1, 0],
        "paper-planes": [0, 1, 2, 3, 4, 3, 2, 1, 0, 1, 2, 3, 5, 4, 3, 2],
        "golden-hour": [0, 2, 4, 2, 1, 3, 5, 3, 0, 2, 4, 2, 1, 3, 4, 2],
    }
    patt = patterns.get(style, patterns["afternoon-sun"])

    for b in range(nbars):
        sec = section(b)
        deg, q = prog[(b // 2) % len(prog)]
        ch = chord_midis(root, scale, deg, q, base_octave=1)
        # build 6-string voicing: bass root, 5th/3rd, octave, upper extensions
        bass = deg_to_midi(root, scale, deg, base_octave=0)
        voic = [bass, ch[1] - 12 if ch[1] - 12 > bass + 2 else ch[1], ch[2] if ch[2] > bass else ch[2] + 12,
                ch[0] + 12, ch[1] + 12 if ch[1] + 12 < ch[0] + 19 else ch[1], ch[(3 if len(ch) > 3 else 0)] + 12]
        voic = sorted(set(v for v in voic if v >= bass))
        for s in range(16):
            if sec == "outro" and b > nbars - 4 and s > 6:
                continue
            idx = patt[s] % len(voic)
            m = voic[idx]
            soft = (sec in ("intro", "bridge", "outro")) or (s % 4 == 0)
            dur_n = (beat * 2.4) if s % 8 == 0 else (beat * 1.2)
            brightness = 0.45 if sec in ("intro", "bridge", "outro") else 0.72
            g = pluck(midi_to_hz(m), min(dur_n, 2.6), rng, decay=2.6 if s % 8 == 0 else 1.7, tone=0.5, bright=brightness)
            mx.add(g, b * bar + s * beat / 4 + rng.uniform(-0.006, 0.006), gain=(0.42 if s % 8 == 0 else 0.3) * (0.85 if sec == "bridge" else 1.0),
                   pan=-0.32 + 0.1 * (idx % 3), reverb=0.3, echo=(beat * 1.5, 0.22, 0.2))
        # warm bass plucks on 1 and 3 (soft, sine-like)
        if sec not in ("intro",):
            for s, d in ((0, 1.6), (8, 1.1)):
                if sec == "bridge" and s == 8:
                    continue
                mb = deg_to_midi(root, scale, deg, base_octave=-1)
                t = t_axis(d * beat)
                f = midi_to_hz(mb)
                bs = (np.sin(2 * np.pi * f * t) + 0.25 * np.sin(4 * np.pi * f * t)) * np.exp(-t / 0.7) * (1 - np.exp(-t / 0.008))
                mx.add(fade(bs * 0.6, 0.004, 0.08), b * bar + s * beat / 4, gain=0.42, reverb=0.04)

    # ---- percussion: shaker / soft kick / clap
    for b in range(nbars):
        sec = section(b)
        if sec == "intro" and b < 2:
            continue
        if sec == "bridge" and b % 4 == 2:
            continue
        for s in range(16):
            when = b * bar + s * beat / 4
            if sec not in ("bridge", "outro"):
                if s % 4 == 0 and sec not in ("intro",):
                    mx.add(kick(rng, f_start=105, f_end=48, decay=0.24, click=0.12, drive=1.15), when, gain=0.5, reverb=0.05)
                if s in (4, 12) and sec not in ("intro", "outro"):
                    mx.add(clap(rng, dur=0.28), when, gain=0.2, reverb=0.3, pan=0.1)
                    mx.add(rim(rng), when, gain=0.17, reverb=0.2, pan=-0.15)
            if s % 2 == 0 or (sec in ("B", "B2", "A2", "A3") and s % 4 == 3):
                mx.add(hat(rng, decay=0.03, dur=0.09, tone=6200) if s % 4 == 0 else hat(rng, decay=0.018, dur=0.07, tone=7200),
                       when, gain=(0.085 if s % 4 == 0 else 0.06) + 0.025 * rng.random(), pan=0.35, reverb=0.08)

    # ---- airy pad & glockenspiel
    for b in range(0, nbars, 2):
        sec = section(b)
        deg, q = prog[(b // 2) % len(prog)]
        ch = chord_midis(root, scale, deg, q, base_octave=2)
        pd = pad_chord([m + 12 for m in ch[:4]], bar * 2 * 0.98, rng, cutoff=2400.0, attack=1.4, release=1.8, voices=5, spread=15)
        mx.add(pd, b * bar, gain=0.13, reverb=0.55)
        if sec in ("B", "B2", "A3", "bridge"):
            for k in range(3):
                if rng.random() < 0.7:
                    m = ch[int(rng.integers(0, len(ch)))] + 24 + (12 if rng.random() < 0.3 else 0)
                    mx.add(bell(midi_to_hz(m), 1.8, ratio=2.0, index=1.2, decay=0.6), b * bar + rng.uniform(0, bar * 2),
                           gain=0.11, pan=rng.uniform(-0.5, 0.5), reverb=0.6, echo=(beat * 1.5, 0.3, 0.28))

    # ---- melody: flute/whistle in B, A2, A3
    for b0 in (12, 24, 40, 48):
        bars_ph = 8 if b0 != 40 else 8
        phrase = melody_phrase(root, scale, bars_ph, rng, register=3, density=0.52, steps=4, long_bias=0.5)
        for (pos, ln, m) in phrase:
            d = ln * beat * 0.93
            s = flute(midi_to_hz(m), max(0.35, d), rng)
            mx.add(s, b0 * bar + pos * beat, gain=0.36, pan=rng.uniform(-0.15, 0.15), reverb=0.5, echo=(beat * 1.5, 0.3, 0.3))

    # ---- birdsong-ish wind for afternoon-sun; ocean-ish swell for golden-hour
    t = t_axis(dur)
    wind = butter_filt(rng.standard_normal(len(t)), "bandpass", (250.0, 1300.0), order=2)
    mx.add(wind * (0.55 + 0.45 * np.sin(2 * np.pi * t / 19.0 - 0.5) ** 2), 0.0, gain=0.03, reverb=0.3)
    if style == "golden-hour":
        swell = butter_filt(rng.standard_normal(len(t)), "bandpass", (180.0, 2400.0), order=2)
        swell *= (0.5 + 0.5 * np.sin(2 * np.pi * t / 7.5)) ** 2.2
        mx.add(swell, 0.0, gain=0.07, reverb=0.3)
    if style == "afternoon-sun":
        for k in range(14):
            f0 = rng.uniform(2300, 4200)
            d = rng.uniform(0.12, 0.3)
            tt = t_axis(d)
            chirp = np.sin(2 * np.pi * (f0 + 500 * np.sin(2 * np.pi * rng.uniform(8, 14) * tt)) * tt) * np.exp(-tt / (d * 0.5)) * (1 - np.exp(-tt / 0.01))
            mx.add(chirp * 0.6, rng.uniform(6, dur - 24), gain=0.06, pan=rng.uniform(-0.7, 0.7), reverb=0.55)

    return mx.render(fade_out=4.5)


def arrangement_dreampop(spec, rng):
    dur, bpm, root, scale = spec["duration"], spec["bpm"], spec["root"], spec["scale"]
    beat = 60.0 / bpm
    bar = beat * 4
    mx = Mixer(dur, bpm, seed=spec["seed"])
    prog = PROGRESSIONS[scale][spec["seed"] % 4]
    nbars = int(np.ceil(dur / bar)) + 1

    def section(b):
        if b < 6: return "intro"
        if b < 16: return "verse"
        if b < 28: return "chorus"
        if b < 38: return "verse2"
        if b < 50: return "chorus2"
        if b < 56: return "outro"
        return "outro"

    # ---- lush pad bed
    for b in range(0, nbars, 2):
        sec = section(b)
        deg, q = prog[(b // 2) % len(prog)]
        ch = chord_midis(root, scale, deg, q, base_octave=1)
        notes = [m + 12 for m in ch] + [ch[0] + 24, ch[1] + 24]
        pd = pad_chord(notes, bar * 2 * 0.99, rng, cutoff=3000.0 if "chorus" in sec else 2000.0, attack=0.9, release=1.4, voices=9, spread=22)
        mx.add(pd, b * bar, gain=0.46, reverb=0.65)
        # octave shimmer
        sh = pad_chord([m + 36 for m in ch[:3]], bar * 2 * 0.9, rng, cutoff=5600.0, attack=1.6, release=1.8, voices=5, spread=24)
        mx.add(sh, b * bar + 0.2, gain=0.12, reverb=0.8, pan=0.2 if (b // 2) % 2 else -0.2)

    # ---- drums: soft kick, big gated-ish snare, 8th hats
    for b in range(nbars):
        sec = section(b)
        if sec == "intro" and b < 2:
            continue
        for s in range(16):
            when = b * bar + s * beat / 4
            if s % 4 == 0 and sec != "outro":
                mx.add(kick(rng, f_start=112, f_end=46, decay=0.3, click=0.2, drive=1.4), when, gain=0.74, reverb=0.06)
            if s in (4, 12) and sec not in ("intro", "outro"):
                mx.add(snare(rng, tone=188, decay=0.18, noise_decay=0.2, bright=0.9), when, gain=0.5, reverb=0.75)
                mx.add(clap(rng), when, gain=0.22, reverb=0.5)
            if s % 2 == 0 and sec not in ("outro",):
                mx.add(hat(rng, decay=0.026, dur=0.1, tone=7400), when, gain=0.12 if s % 4 == 0 else 0.075, pan=0.2, reverb=0.1)
        if sec in ("chorus", "chorus2") and b % 8 == 0:
            mx.add(crash(rng, dur=2.8, decay=1.0), b * bar, gain=0.2, reverb=0.5, pan=-0.15)

    # ---- bass: round, sustained 8th pulses
    for b in range(nbars):
        sec = section(b)
        deg, q = prog[(b // 2) % len(prog)]
        base = deg_to_midi(root, scale, deg, base_octave=-1)
        if base < 30: base += 12
        for s in range(0, 16, 2):
            if sec in ("intro", "outro") and s % 4 != 0:
                continue
            m = base + (12 if s in (6, 14) else 0)
            mx.add(bass_note(midi_to_hz(m), beat / 2 * 0.9, cutoff=330.0, decay=0.35, sub=0.9, drive=1.1),
                   b * bar + s * beat / 4, gain=0.5, reverb=0.02)

    # ---- sparkling arpeggio 16ths
    for b in range(nbars):
        sec = section(b)
        if sec in ("intro",) and b < 3:
            continue
        deg, q = prog[(b // 2) % len(prog)]
        ch = chord_midis(root, scale, deg, q, base_octave=3)
        seq = [ch[0], ch[2], ch[1], ch[3 % len(ch)], ch[2] + 12, ch[1], ch[0] + 12, ch[2]]
        for s in range(16):
            m = seq[s % len(seq)]
            snd = pluck_synth(midi_to_hz(m), beat / 4 * 1.8, cutoff=4200.0 if "chorus" in sec else 3000.0, decay=0.14, wave="saw")
            mx.add(snd, b * bar + s * beat / 4, gain=0.2 if "chorus" in sec else 0.13, pan=-0.35 if s % 2 == 0 else 0.35,
                   reverb=0.45, echo=(beat * 0.75, 0.42, 0.34))

    # ---- airy lead melody in choruses
    for b0 in (16, 38):
        phrase = melody_phrase(root, scale, 12, rng, register=3, density=0.58, steps=4, long_bias=0.5)
        for (pos, ln, m) in phrase:
            d = ln * beat * 0.94
            s = lead_voice(midi_to_hz(m), max(0.4, d), vib=0.35, cutoff=3400.0, wave="soft", attack=0.05, release=0.25)
            mx.add(s, b0 * bar + pos * beat, gain=0.42, reverb=0.6, echo=(beat * 1.5, 0.4, 0.38))
            s2 = bell(midi_to_hz(m + 12), 1.6, ratio=2.0, index=1.0, decay=0.55)
            mx.add(s2, b0 * bar + pos * beat, gain=0.08, pan=0.3, reverb=0.7)

    # ---- reverse-cymbal style swells at section starts
    for b in (6, 16, 28, 38, 50):
        if b < nbars:
            sw = riser(rng, dur=bar, f0=1400.0, f1=9000.0)
            mx.add(sw, (b - 1) * bar, gain=0.14, reverb=0.4)

    return mx.render(fade_out=5.0)


ARRANGERS = {
    "ambient": arrangement_ambient,
    "lofi": arrangement_lofi,
    "synthwave": arrangement_synthwave,
    "edm": arrangement_edm,
    "acoustic": arrangement_acoustic,
    "dreampop": arrangement_dreampop,
}


# ---------------------------------------------------------------------------
# Rendering / encoding
# ---------------------------------------------------------------------------
def _shelf(sig: np.ndarray, kind: str, f0: float, gain_db: float, sr: int = SR) -> np.ndarray:
    """RBJ cookbook low/high shelf biquad (S = 1)."""
    if abs(gain_db) < 0.01:
        return sig
    A = 10.0 ** (gain_db / 40.0)
    w0 = 2 * np.pi * f0 / sr
    cw, sw = np.cos(w0), np.sin(w0)
    alpha = sw / 2 * np.sqrt(2.0)
    sA = np.sqrt(A)
    if kind == "low":
        b0 = A * ((A + 1) - (A - 1) * cw + 2 * sA * alpha)
        b1 = 2 * A * ((A - 1) - (A + 1) * cw)
        b2 = A * ((A + 1) - (A - 1) * cw - 2 * sA * alpha)
        a0 = (A + 1) + (A - 1) * cw + 2 * sA * alpha
        a1 = -2 * ((A - 1) + (A + 1) * cw)
        a2 = (A + 1) + (A - 1) * cw - 2 * sA * alpha
    else:
        b0 = A * ((A + 1) + (A - 1) * cw + 2 * sA * alpha)
        b1 = -2 * A * ((A - 1) + (A + 1) * cw)
        b2 = A * ((A + 1) + (A - 1) * cw - 2 * sA * alpha)
        a0 = (A + 1) - (A - 1) * cw + 2 * sA * alpha
        a1 = 2 * ((A - 1) - (A + 1) * cw)
        a2 = (A + 1) - (A - 1) * cw - 2 * sA * alpha
    b = np.array([b0, b1, b2]) / a0
    a = np.array([1.0, a1 / a0, a2 / a0])
    return signal.lfilter(b, a, sig, axis=0)


def master_eq(sig: np.ndarray, genre: str) -> np.ndarray:
    """Genre-aware master balance: tame sub mud, add air, remove rumble."""
    sig = butter_filt(sig, "highpass", 28.0, order=2)
    if genre == "lofi":
        sig = _shelf(sig, "low", 120.0, -3.0)
        sig = _shelf(sig, "high", 2600.0, 4.5)
    elif genre == "ambient":
        sig = _shelf(sig, "low", 100.0, -2.0)
        sig = _shelf(sig, "high", 4200.0, 3.0)
    elif genre in ("edm", "synthwave"):
        sig = _shelf(sig, "low", 95.0, -1.5)
        sig = _shelf(sig, "high", 4500.0, 2.5)
    else:
        sig = _shelf(sig, "low", 105.0, -2.0)
        sig = _shelf(sig, "high", 3800.0, 2.5)
    peak = np.max(np.abs(sig)) + 1e-9
    sig = np.tanh(sig / peak * 1.25) / np.tanh(1.25)
    sig *= 0.89 / (np.max(np.abs(sig)) + 1e-9)
    return sig.astype(np.float32)


def find_ffmpeg() -> str | None:
    exe = shutil.which("ffmpeg")
    if exe:
        return exe
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return None


def write_wav(path: str, audio: np.ndarray):
    pcm = np.clip(audio, -1.0, 1.0)
    pcm16 = (pcm * 32767.0).astype("<i2")
    with wave.open(path, "wb") as w:
        w.setnchannels(pcm16.shape[1])
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm16.tobytes())


def render_track(spec: dict, ffmpeg: str | None, out_dir: str, keep_wav: bool = False) -> dict:
    rng = np.random.default_rng(spec["seed"])
    audio = ARRANGERS[spec["genre"]](spec, rng)
    # warm master low-pass (lofi) + tonal balance for every track
    audio = butter_filt(audio.astype(np.float64), "lowpass", 15500.0 if spec["genre"] != "lofi" else 10500.0, order=2)
    audio = master_eq(audio, spec["genre"])
    audio = np.clip(audio, -1, 1)
    # guarantee exact duration
    n = int(spec["duration"] * SR)
    if len(audio) < n:
        audio = np.vstack([audio, np.zeros((n - len(audio), 2), dtype=np.float32)])
    audio = audio[:n]
    os.makedirs(out_dir, exist_ok=True)
    mp3_path = os.path.join(out_dir, f"{spec['slug']}.mp3")
    wav_path = os.path.join(out_dir, f"{spec['slug']}.wav")
    write_wav(wav_path, audio)
    if ffmpeg:
        cmd = [ffmpeg, "-y", "-loglevel", "error", "-i", wav_path, "-codec:a", "libmp3lame", "-b:a", "128k",
               "-metadata", f"title={spec['slug']}", "-metadata", "artist=MUSICVERSE Originals", "-metadata", "album=MUSICVERSE Originals", mp3_path]
        subprocess.run(cmd, check=True)
        if not keep_wav:
            os.remove(wav_path)
        result_path = mp3_path
    else:
        result_path = wav_path
    return {"slug": spec["slug"], "duration": spec["duration"], "path": result_path,
            "bytes": os.path.getsize(result_path)}


def main(argv: list[str]):
    if "--list" in argv:
        for s in TRACKS:
            print(f"{s['slug']:<20} {s['genre']:<10} {s['bpm']:>4} bpm  {s['duration']:>4}s")
        return 0
    slugs = [a for a in argv if not a.startswith("--")]
    keep_wav = "--keep-wav" in argv
    out_dir = OUT_DIR
    for i, a in enumerate(argv):
        if a == "--out" and i + 1 < len(argv):
            out_dir = argv[i + 1]
    ffmpeg = find_ffmpeg()
    if not ffmpeg:
        print("! ffmpeg not found – WAV files will be written instead of MP3", file=sys.stderr)
    todo = [s for s in TRACKS if not slugs or s["slug"] in slugs]
    manifest = []
    for spec in todo:
        print(f"→ rendering {spec['slug']} ({spec['genre']}, {spec['bpm']} bpm, {spec['duration']}s) ...", flush=True)
        res = render_track(spec, ffmpeg, out_dir, keep_wav=keep_wav)
        print(f"   done: {res['path']} ({res['bytes'] / 1e6:.2f} MB)", flush=True)
        manifest.append(res)
    print(json.dumps(manifest, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
