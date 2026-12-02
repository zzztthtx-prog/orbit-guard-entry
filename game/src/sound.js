// sound.js — every sound in Orbit Guard is synthesized live with WebAudio:
// no audio files, no samples. The engine stays silent until the first user
// gesture creates the context, as browsers require.

const STORE_KEY = 'orbitGuardMuted';

export class SoundEngine {
  constructor() {
    this.context = null;
    this.master = null;
    this.muted = readMuted();
  }

  // Call from a click or key handler: creates (or resumes) the context.
  unlock() {
    if (this.context === null) {
      const AudioCtor = window.AudioContext ?? window.webkitAudioContext;
      if (AudioCtor === undefined) return;
      this.context = new AudioCtor();
      this.master = this.context.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.context.destination);
    }
    if (this.context.state === 'suspended') void this.context.resume();
  }

  toggleMuted() {
    this.muted = !this.muted;
    try {
      localStorage.setItem(STORE_KEY, this.muted ? '1' : '0');
    } catch {
      // Storage can be unavailable; muting still works for the session.
    }
    return this.muted;
  }

  tone({ freq, freqEnd = null, type = 'sine', dur = 0.12, vol = 0.2, delay = 0 }) {
    if (this.context === null || this.muted) return;
    const t0 = this.context.currentTime + delay;
    const osc = this.context.createOscillator();
    const gain = this.context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (freqEnd !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise({ dur = 0.2, vol = 0.3, delay = 0, low = 400, high = 3000 }) {
    if (this.context === null || this.muted) return;
    const t0 = this.context.currentTime + delay;
    const frames = Math.max(1, Math.floor(this.context.sampleRate * dur));
    const buffer = this.context.createBuffer(1, frames, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frames; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    const filter = this.context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(high, t0);
    filter.frequency.exponentialRampToValueAtTime(low, t0 + dur);
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    source.connect(filter).connect(gain).connect(this.master);
    source.start(t0);
  }

  // A meteor meets the shield: a bright blip that climbs with the chain.
  block(chain) {
    const step = Math.min(chain, 24);
    const base = 320 + step * 22;
    this.tone({ freq: base, freqEnd: base * 1.5, type: 'triangle', dur: 0.09, vol: 0.22 });
    this.tone({ freq: base * 2, type: 'sine', dur: 0.06, vol: 0.08 });
  }

  split() {
    this.tone({ freq: 540, freqEnd: 220, type: 'square', dur: 0.1, vol: 0.1 });
    this.noise({ dur: 0.12, vol: 0.12, high: 2400, low: 500 });
  }

  // A meteor reaches the planet: a heavy thud under a burst of debris.
  planetHit() {
    this.tone({ freq: 120, freqEnd: 38, type: 'sine', dur: 0.32, vol: 0.5 });
    this.noise({ dur: 0.28, vol: 0.32, high: 1600, low: 120 });
  }

  waveStart() {
    this.tone({ freq: 220, freqEnd: 660, type: 'sawtooth', dur: 0.22, vol: 0.07 });
    this.tone({ freq: 440, freqEnd: 880, type: 'triangle', dur: 0.22, vol: 0.1, delay: 0.05 });
  }

  repair() {
    this.tone({ freq: 523, type: 'sine', dur: 0.1, vol: 0.14 });
    this.tone({ freq: 784, type: 'sine', dur: 0.14, vol: 0.14, delay: 0.09 });
  }

  start() {
    this.tone({ freq: 392, type: 'triangle', dur: 0.09, vol: 0.14 });
    this.tone({ freq: 523, type: 'triangle', dur: 0.09, vol: 0.14, delay: 0.08 });
    this.tone({ freq: 659, type: 'triangle', dur: 0.13, vol: 0.16, delay: 0.16 });
  }

  gameOver() {
    this.tone({ freq: 392, freqEnd: 380, type: 'triangle', dur: 0.22, vol: 0.2 });
    this.tone({ freq: 311, freqEnd: 300, type: 'triangle', dur: 0.22, vol: 0.2, delay: 0.2 });
    this.tone({ freq: 233, freqEnd: 110, type: 'triangle', dur: 0.5, vol: 0.22, delay: 0.4 });
    this.noise({ dur: 0.7, vol: 0.16, high: 900, low: 90 });
  }
}

function readMuted() {
  try {
    return localStorage.getItem(STORE_KEY) === '1';
  } catch {
    return false;
  }
}
