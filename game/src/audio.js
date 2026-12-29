// Synthesised WebAudio soundscape: stone rumble, granite clack, brush swish
// and small UI chimes. No audio files, no network. Everything is created
// lazily on the first user gesture so browsers never block it.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.rumble = null;
    this.swish = null;
  }

  ensure() {
    if (this.ctx || typeof window === 'undefined') return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.55;
    this.master.connect(this.ctx.destination);
    // Shared noise buffer for rumble / swish / clack bodies.
    const len = this.ctx.sampleRate * 2;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02; // brown-ish
      data[i] = last * 3.2;
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.55;
  }

  tone(freq, dur, type = 'sine', gain = 0.16, slideTo = null) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.master);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  noiseBurst(dur, filterFreq, gain, type = 'bandpass', q = 1) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type; filter.frequency.value = filterFreq; filter.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(g).connect(this.master);
    src.start(t, Math.random()); src.stop(t + dur + 0.02);
  }

  release() { this.noiseBurst(0.35, 300, 0.12, 'lowpass'); this.tone(140, 0.18, 'triangle', 0.05, 90); }
  clack(force = 60) {
    const k = Math.min(1, force / 160);
    this.noiseBurst(0.09, 2400 + k * 1800, 0.1 + k * 0.3, 'bandpass', 6);
    this.tone(1150 + k * 700, 0.07, 'triangle', 0.05 + k * 0.12, 700);
  }
  sweepTick() { this.noiseBurst(0.16, 1500, 0.055, 'bandpass', 0.8); }
  chargeTick(power) { this.tone(300 + power * 5, 0.05, 'square', 0.025); }
  score(points) {
    const base = points > 0 ? 523 : 330;
    [0, 4, 7].forEach((semi, i) =>
      setTimeout(() => this.tone(base * Math.pow(2, semi / 12), 0.32, 'triangle', 0.13), i * 110));
  }
  fanfare(win) {
    const notes = win ? [523, 659, 784, 1046] : [392, 370, 330, 262];
    notes.forEach((f, i) => setTimeout(() => this.tone(f, 0.45, 'triangle', 0.15), i * 170));
  }
  click() { this.tone(660, 0.06, 'triangle', 0.06); }

  // Continuous slide rumble whose level follows the fastest stone.
  setRumble(level) {
    if (!this.ctx) return;
    if (level > 0.01 && !this.rumble) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noise; src.loop = true;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass'; filter.frequency.value = 420;
      const g = this.ctx.createGain(); g.gain.value = 0;
      src.connect(filter).connect(g).connect(this.master);
      src.start();
      this.rumble = { src, g, filter };
    }
    if (this.rumble) {
      const target = this.muted ? 0 : Math.min(0.22, level * 0.22);
      this.rumble.g.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
      this.rumble.filter.frequency.setTargetAtTime(260 + level * 520, this.ctx.currentTime, 0.1);
      if (level <= 0.01) {
        const r = this.rumble; this.rumble = null;
        setTimeout(() => { try { r.src.stop(); } catch { /* already stopped */ } }, 350);
      }
    }
  }
}
