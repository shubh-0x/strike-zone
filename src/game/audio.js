/**
 * STRIKE ZONE — Procedural Web Audio Sound Engine
 * Crisp tactical gunfire for AR, AKM, SMG, Shotgun, Desert Eagle + hitmarker/kill/UI FX.
 */

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.noiseBuf = null;
    this.muted = false;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.noiseBuf = this.createNoise(0.5);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  createNoise(dur) {
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  playShot(kind = 'ar', dist = 0) {
    if (this.muted || !this.ctx || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    const atten = Math.max(0.06, 1 - dist / 65);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;

    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    const osc = this.ctx.createOscillator();
    const ogain = this.ctx.createGain();

    if (kind === 'sniper') {
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2400, now);
      filter.frequency.exponentialRampToValueAtTime(140, now + 0.42);
      gain.gain.setValueAtTime(0.55 * atten, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(28, now + 0.28);
      ogain.gain.setValueAtTime(0.38 * atten, now);
      ogain.gain.exponentialRampToValueAtTime(0.001, now + 0.30);
    } else if (kind === 'silenced') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(2100, now);
      filter.Q.value = 1.6;
      gain.gain.setValueAtTime(0.14 * atten, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.045);
      ogain.gain.setValueAtTime(0.11 * atten, now);
      ogain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    } else if (kind === 'shotgun') {
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1600, now);
      filter.frequency.exponentialRampToValueAtTime(180, now + 0.24);
      gain.gain.setValueAtTime(0.45 * atten, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(125, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.16);
      ogain.gain.setValueAtTime(0.32 * atten, now);
      ogain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    } else if (kind === 'akm') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1100, now);
      filter.Q.value = 0.7;
      gain.gain.setValueAtTime(0.32 * atten, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(165, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.08);
      ogain.gain.setValueAtTime(0.24 * atten, now);
      ogain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    } else if (kind === 'smg') {
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(950, now);
      gain.gain.setValueAtTime(0.18 * atten, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
      osc.type = 'square';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(75, now + 0.05);
      ogain.gain.setValueAtTime(0.12 * atten, now);
      ogain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    } else if (kind === 'pistol') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1500, now);
      filter.Q.value = 0.9;
      gain.gain.setValueAtTime(0.34 * atten, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.1);
      ogain.gain.setValueAtTime(0.24 * atten, now);
      ogain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    } else {
      // M416 AR
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1600, now);
      filter.Q.value = 0.65;
      gain.gain.setValueAtTime(0.26 * atten, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.105);
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(195, now);
      osc.frequency.exponentialRampToValueAtTime(60, now + 0.06);
      ogain.gain.setValueAtTime(0.18 * atten, now);
      ogain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    }

    src.connect(filter).connect(gain).connect(this.ctx.destination);
    osc.connect(ogain).connect(this.ctx.destination);
    src.start(now);
    src.stop(now + 0.28);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  playHit(head = false) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = head ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(head ? 1680 : 980, now);
    osc.frequency.exponentialRampToValueAtTime(head ? 2450 : 420, now + (head ? 0.075 : 0.04));
    g.gain.setValueAtTime(head ? 0.24 : 0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (head ? 0.11 : 0.05));
    osc.connect(g).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  playKill() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    [520, 780, 1040].forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + i * 0.045);
      g.gain.setValueAtTime(0.12, now + i * 0.045);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.18);
      osc.connect(g).connect(this.ctx.destination);
      osc.start(now + i * 0.045);
      osc.stop(now + i * 0.045 + 0.2);
    });
  }

  playReload() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    [0, 0.26].forEach((d, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(i === 0 ? 440 : 620, now + d);
      osc.frequency.exponentialRampToValueAtTime(i === 0 ? 220 : 880, now + d + 0.045);
      g.gain.setValueAtTime(0.08, now + d);
      g.gain.exponentialRampToValueAtTime(0.001, now + d + 0.06);
      osc.connect(g).connect(this.ctx.destination);
      osc.start(now + d);
      osc.stop(now + d + 0.07);
    });
  }

  playPickup() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(1040, now + 0.14);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  playHurt() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(50, now + 0.12);
    g.gain.setValueAtTime(0.15, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }
}
