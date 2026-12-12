// Procedural WebAudio: footsteps, pickups, doors, braziers, sentry alarms
// and a soft win arpeggio. No audio files; everything is oscillators and
// filtered noise, created lazily on the first user gesture.

export class LanternAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
    this.stepAlt = false;
    this.unlocked = false;
  }
  unlock() {
    this.unlocked = true;
    this.ensure();
  }
  ensure() {
    if (!this.unlocked) return false;
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
      return true;
    } catch (err) {
      return false;
    }
  }
  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
  }
  tone(freq, dur, type, gain, slideTo, delay) {
    if (this.muted || !this.ensure()) return;
    const t0 = this.ctx.currentTime + (delay || 0);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    g.gain.setValueAtTime(gain || 0.15, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }
  noise(dur, gain, filterFreq, delay) {
    if (this.muted || !this.ensure()) return;
    const t0 = this.ctx.currentTime + (delay || 0);
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq || 900;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain || 0.12, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t0);
  }
  step() {
    this.stepAlt = !this.stepAlt;
    this.noise(0.07, 0.05, this.stepAlt ? 700 : 560);
  }
  dash() {
    this.noise(0.18, 0.1, 1600);
    this.tone(220, 0.16, 'sine', 0.05, 440);
  }
  bump() {
    this.tone(90, 0.1, 'triangle', 0.12, 60);
    this.noise(0.06, 0.06, 400);
  }
  pickup() {
    this.tone(880, 0.12, 'sine', 0.14);
    this.tone(1320, 0.18, 'sine', 0.12, null, 0.07);
  }
  gem() {
    this.tone(1174, 0.14, 'triangle', 0.14);
    this.tone(1568, 0.2, 'triangle', 0.12, null, 0.06);
    this.tone(2093, 0.26, 'sine', 0.08, null, 0.12);
  }
  key() {
    this.tone(660, 0.1, 'square', 0.06);
    this.tone(990, 0.16, 'square', 0.06, null, 0.08);
  }
  door() {
    this.noise(0.35, 0.14, 300);
    this.tone(140, 0.35, 'triangle', 0.12, 90);
    this.tone(523, 0.2, 'sine', 0.08, null, 0.18);
  }
  locked() {
    this.tone(196, 0.12, 'square', 0.07);
    this.tone(185, 0.16, 'square', 0.07, null, 0.1);
  }
  brazier() {
    this.noise(0.5, 0.16, 1200);
    this.tone(392, 0.4, 'sine', 0.1, 587);
    this.tone(784, 0.5, 'sine', 0.07, null, 0.12);
  }
  portal() {
    this.tone(320, 0.4, 'sine', 0.12, 1280);
    this.tone(1280, 0.35, 'sine', 0.08, 480, 0.18);
  }
  trap() {
    this.tone(740, 0.16, 'sawtooth', 0.08, 220);
    this.noise(0.14, 0.1, 2200);
  }
  alarm() {
    this.tone(988, 0.16, 'square', 0.09);
    this.tone(988, 0.16, 'square', 0.09, null, 0.2);
  }
  caught() {
    this.tone(392, 0.3, 'triangle', 0.14, 262);
    this.tone(262, 0.45, 'triangle', 0.14, 175, 0.22);
  }
  unlock() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, i) => this.tone(n, 0.28, 'triangle', 0.12, null, i * 0.09));
  }
  win() {
    const notes = [523, 659, 784, 1046, 784, 1046, 1318];
    notes.forEach((n, i) => this.tone(n, 0.42, 'triangle', 0.13, null, i * 0.13));
    this.noise(0.9, 0.05, 3000, 0.2);
  }
  lose() {
    const notes = [440, 415, 392, 330];
    notes.forEach((n, i) => this.tone(n, 0.4, 'triangle', 0.12, null, i * 0.16));
  }
  click() {
    this.tone(700, 0.06, 'sine', 0.07, 900);
  }
  tick() {
    this.tone(1200, 0.04, 'square', 0.04);
  }
}
