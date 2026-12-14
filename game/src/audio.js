// audio.js — tiny WebAudio sound effects, synthesised on the fly.
// No audio files, no network: oscillators and filtered noise only.
// Everything is wrapped so a browser without audio just stays quiet.

export class Sound {
  constructor() {
    this.ctx = null;
    this.master = null;
  }

  // Must be called from a user gesture at least once.
  unlock() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.5;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
    } catch (e) { /* silence is fine */ }
  }

  tone(freq, dur, { type = 'sine', gain = 0.2, slideTo = null, delay = 0 } = {}) {
    if (!this.ctx) return;
    try {
      const t0 = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g).connect(this.master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.05);
    } catch (e) { /* ignore */ }
  }

  noise(dur, { freq = 900, gain = 0.18, delay = 0, sweepTo = null } = {}) {
    if (!this.ctx) return;
    try {
      const t0 = this.ctx.currentTime + delay;
      const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
      const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(freq, t0);
      if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, t0 + dur);
      filter.Q.value = 0.9;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(gain, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(filter).connect(g).connect(this.master);
      src.start(t0);
    } catch (e) { /* ignore */ }
  }

  ui() { this.tone(660, 0.07, { type: 'triangle', gain: 0.12 }); }
  castWhoosh() { this.noise(0.42, { freq: 500, sweepTo: 1900, gain: 0.16 }); }
  splash(big = false) {
    this.noise(big ? 0.5 : 0.3, { freq: big ? 700 : 1100, sweepTo: 320, gain: big ? 0.3 : 0.18 });
    this.tone(big ? 180 : 260, 0.22, { type: 'sine', gain: 0.1, slideTo: 90 });
  }
  nibble() { this.tone(880, 0.06, { type: 'sine', gain: 0.07 }); }
  bite() {
    this.tone(1175, 0.12, { type: 'square', gain: 0.1 });
    this.tone(1568, 0.18, { type: 'square', gain: 0.1, delay: 0.09 });
    this.splash(false);
  }
  hook() { this.noise(0.18, { freq: 1400, sweepTo: 500, gain: 0.14 }); }
  reelClick() { this.tone(1900, 0.03, { type: 'square', gain: 0.045 }); }
  strain() { this.tone(140, 0.16, { type: 'sawtooth', gain: 0.05, slideTo: 190 }); }
  snap() {
    this.noise(0.12, { freq: 2600, gain: 0.28 });
    this.tone(320, 0.3, { type: 'triangle', gain: 0.14, slideTo: 70 });
  }
  escape() { this.splash(true); this.tone(392, 0.35, { type: 'triangle', gain: 0.12, slideTo: 262 }); }
  coin() {
    this.tone(1568, 0.09, { type: 'square', gain: 0.08 });
    this.tone(2093, 0.16, { type: 'square', gain: 0.08, delay: 0.07 });
  }
  buy() { this.coin(); this.tone(784, 0.14, { type: 'triangle', gain: 0.12, delay: 0.05 }); }
  catchJingle(stars) {
    const notes = [523, 659, 784, 1047, 1319];
    const count = 2 + stars;
    for (let i = 0; i < count; i++) {
      this.tone(notes[i % notes.length] * (i >= notes.length ? 2 : 1), 0.24,
        { type: 'triangle', gain: 0.16, delay: i * 0.1 });
    }
    this.splash(true);
  }
}
