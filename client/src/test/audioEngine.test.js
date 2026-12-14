import { describe, expect, it } from 'vitest';
import { audioEngine, FFT_SIZE } from '../player/audioEngine.js';

// A tiny deterministic "fake analyser" to prove the beat / level maths reacts to
// REAL data buffers (not random animation): loud bass bursts increase `beat`.
function makeAnalyser(control) {
  const bins = FFT_SIZE / 2;
  return {
    frequencyBinCount: bins,
    fftSize: FFT_SIZE,
    getByteFrequencyData(arr) {
      // bass bins pulse with `control.loud`; everything else is quiet
      const bass = control.loud ? 230 : 12;
      for (let i = 0; i < arr.length; i += 1) arr[i] = i < 6 ? bass : 10;
    },
    getByteTimeDomainData(arr) {
      for (let i = 0; i < arr.length; i += 1) arr[i] = 128 + Math.round(40 * Math.sin(i / 8));
    },
    connect() {},
    disconnect() {},
  };
}

describe('audioEngine analysis', () => {
  it('exposes a supported audio element', () => {
    expect(audioEngine.audio).toBeTruthy();
    expect(typeof audioEngine.sample).toBe('function');
    expect(FFT_SIZE).toBe(2048);
  });

  it('computes level / bass / beat from analyser data', () => {
    // wire the engine as if ensureGraph() had connected the analyser
    const control = { loud: false };
    audioEngine.connected = true;
    audioEngine.ctx = { sampleRate: 48000 };
    audioEngine.analyser = makeAnalyser(control);
    audioEngine.freqData = new Uint8Array(FFT_SIZE / 2);
    audioEngine.timeData = new Uint8Array(FFT_SIZE);
    audioEngine._energyHistory = [];
    audioEngine.beat = 0;
    audioEngine.level = 0;
    audioEngine.bass = 0;
    audioEngine._lastBeatAt = -9999;

    // run ~1.4s of frames with a loud bass burst after a quiet passage:
    // the adaptive beat detector should fire on the burst.
    let t = 0;
    let maxBeat = 0;
    for (let i = 0; i < 85; i += 1) {
      t += 16.7;
      control.loud = i >= 50; // silent first, then a burst
      audioEngine.sample(t);
      if (audioEngine.beat > maxBeat) maxBeat = audioEngine.beat;
    }
    expect(maxBeat).toBeGreaterThanOrEqual(0.9);
    expect(audioEngine.level).toBeGreaterThan(0.05);
    expect(audioEngine.bass).toBeGreaterThan(0.2);

    // frequency copy leaves the target non-empty
    const target = new Uint8Array(64);
    expect(audioEngine.readFrequency(target)).toBe(true);
    expect(Math.max(...target)).toBeGreaterThan(100);

    // reset for other suites
    audioEngine.connected = false;
    audioEngine.analyser = null;
  });

  it('decays smoothly when not connected', () => {
    audioEngine.connected = false;
    audioEngine.beat = 1;
    audioEngine.level = 1;
    audioEngine.sample(1000);
    expect(audioEngine.beat).toBeLessThan(1);
    expect(audioEngine.level).toBeLessThan(1);
  });
});
