/**
 * Fully procedural WebAudio ambience — no audio files needed.
 * Wind + rain are looped filtered noise, birds are synthesized chirps,
 * footsteps/honks/chimes are short envelopes.
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private windGain: GainNode | null = null;
  private waterGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private birdTimer: number | undefined;
  private lastStep = 0;
  volume = 0.7;
  enabled = false;

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.volume;
    this.master.connect(this.ctx.destination);
    this.enabled = true;
    this.startNoise();
  }

  setVolume(v: number) {
    this.volume = v;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.1);
  }
  setMuted(m: boolean) {
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(m ? 0 : this.volume, this.ctx.currentTime, 0.1);
  }

  private noiseBuffer() {
    const ctx = this.ctx!;
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    return buf;
  }

  private startNoise() {
    const ctx = this.ctx!;
    const buf = this.noiseBuffer();
    const mk = (type: BiquadFilterType, freq: number, q: number) => {
      const src = ctx.createBufferSource();
      src.buffer = buf; src.loop = true;
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain(); g.gain.value = 0;
      src.connect(f); f.connect(g); g.connect(this.master!);
      src.start(Math.random());
      return g;
    };
    this.windGain = mk('lowpass', 380, 0.4);
    this.windGain.gain.value = 0.10;
    // slow wind swell LFO
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
    const lfoG = ctx.createGain(); lfoG.gain.value = 0.045;
    lfo.connect(lfoG); lfoG.connect(this.windGain.gain); lfo.start();
    this.waterGain = mk('bandpass', 900, 0.6);
    this.waterGain.gain.value = 0;
    this.rainGain = mk('bandpass', 2400, 0.3);
    this.rainGain.gain.value = 0;
    this.scheduleBird();
  }

  private scheduleBird() {
    window.clearTimeout(this.birdTimer);
    const chirp = () => {
      if (this.ctx && this.enabled) this.bird();
      this.birdTimer = window.setTimeout(chirp, 2500 + Math.random() * 6500);
    };
    this.birdTimer = window.setTimeout(chirp, 1800);
  }

  private bird() {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sine';
    const g = ctx.createGain(); g.gain.value = 0;
    const base = 2200 + Math.random() * 1400;
    const phrases = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < phrases; i++) {
      const s = t + i * 0.11;
      o.frequency.setValueAtTime(base, s);
      o.frequency.exponentialRampToValueAtTime(base * (1.25 + Math.random() * 0.3), s + 0.05);
      o.frequency.exponentialRampToValueAtTime(base * 0.9, s + 0.1);
      g.gain.setValueAtTime(0, s);
      g.gain.linearRampToValueAtTime(0.045, s + 0.02);
      g.gain.linearRampToValueAtTime(0, s + 0.1);
    }
    o.connect(g); g.connect(this.master!);
    o.start(t); o.stop(t + phrases * 0.11 + 0.15);
  }

  setWater(level: number) {
    if (this.waterGain && this.ctx) this.waterGain.gain.setTargetAtTime(Math.min(0.16, Math.max(0, level)), this.ctx.currentTime, 0.4);
  }
  setRain(on: boolean) {
    if (this.rainGain && this.ctx) this.rainGain.gain.setTargetAtTime(on ? 0.11 : 0, this.ctx.currentTime, 0.8);
  }

  footstep(running: boolean) {
    if (!this.ctx || !this.enabled) return;
    const now = performance.now();
    if (now - this.lastStep < (running ? 210 : 330)) return;
    this.lastStep = now;
    const ctx = this.ctx;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuffer();
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = running ? 700 : 500;
    const g = ctx.createGain();
    const t = ctx.currentTime;
    g.gain.setValueAtTime(running ? 0.14 : 0.09, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    src.connect(f); f.connect(g); g.connect(this.master!);
    src.start(t, Math.random()); src.stop(t + 0.12);
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, delay = 0, glideTo?: number) {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master!);
    o.start(t); o.stop(t + dur + 0.05);
  }

  interact() { this.tone(520, 0.16, 'sine', 0.12); this.tone(780, 0.22, 'sine', 0.08, 0.05); }
  pickup() { [659, 880, 1318].forEach((f, i) => this.tone(f, 0.28, 'triangle', 0.12, i * 0.07)); }
  jump() { this.tone(240, 0.18, 'sine', 0.05, 0, 420); }
  land() { this.tone(120, 0.12, 'sine', 0.10, 0, 70); }
  honk() { this.tone(392, 0.35, 'square', 0.07); this.tone(494, 0.35, 'square', 0.06); }
  door() { this.tone(180, 0.25, 'triangle', 0.09, 0, 120); }
  discover() { [523, 659, 784].forEach((f, i) => this.tone(f, 0.4, 'sine', 0.07, i * 0.09)); }
}

export const sound = new SoundEngine();
