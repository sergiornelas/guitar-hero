import { distCurve, makeNoise } from './dsp';

export interface SfxBuffers {
  miss: AudioBuffer;
  phrase: AudioBuffer;
  activate: AudioBuffer;
}

/** Pre-renderiza los efectos: reproducirlos durante el juego es solo un BufferSource. */
export async function renderSfx(): Promise<SfxBuffers> {
  const [miss, phrase, activate] = await Promise.all([renderMiss(), renderPhrase(), renderActivate()]);
  return { miss, phrase, activate };
}

/** "Clank" de rasgueo fallido. */
async function renderMiss(): Promise<AudioBuffer> {
  const sr = 44100;
  const ctx = new OfflineAudioContext(1, Math.ceil(sr * 0.32), sr);
  const shaper = ctx.createWaveShaper();
  shaper.curve = distCurve(5);
  const tone = ctx.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = 1700;
  const out = ctx.createGain();
  out.gain.value = 0.45;
  shaper.connect(tone).connect(out).connect(ctx.destination);

  for (const f of [98, 103.8, 146.8]) {
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.setValueAtTime(f, 0);
    o.frequency.exponentialRampToValueAtTime(f * 0.94, 0.2);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.3, 0);
    g.gain.exponentialRampToValueAtTime(0.001, 0.22);
    o.connect(g).connect(shaper);
    o.start(0);
    o.stop(0.25);
  }
  const noise = ctx.createBufferSource();
  noise.buffer = makeNoise(ctx, 0.2);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 900;
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.5, 0);
  ng.gain.exponentialRampToValueAtTime(0.001, 0.08);
  noise.connect(bp).connect(ng).connect(shaper);
  noise.start(0);
  return ctx.startRendering();
}

/** Campanita ascendente al completar una frase estrella. */
async function renderPhrase(): Promise<AudioBuffer> {
  const sr = 44100;
  const ctx = new OfflineAudioContext(1, Math.ceil(sr * 0.8), sr);
  const out = ctx.createGain();
  out.gain.value = 0.35;
  out.connect(ctx.destination);
  [84, 88, 91, 96].forEach((midi, i) => {
    const t = i * 0.055;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.5, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
    g.connect(out);
    for (const [type, mult] of [['sine', 1], ['triangle', 2]] as const) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = 440 * Math.pow(2, (midi - 69) / 12) * mult;
      o.connect(g);
      o.start(t);
      o.stop(t + 0.5);
    }
  });
  return ctx.startRendering();
}

/** "Whoosh" + acorde que sube al activar el power up. */
async function renderActivate(): Promise<AudioBuffer> {
  const sr = 44100;
  const dur = 1.3;
  const ctx = new OfflineAudioContext(1, Math.ceil(sr * dur), sr);
  const out = ctx.createGain();
  out.gain.value = 0.4;
  out.connect(ctx.destination);

  const noise = ctx.createBufferSource();
  noise.buffer = makeNoise(ctx, dur);
  const sweep = ctx.createBiquadFilter();
  sweep.type = 'bandpass';
  sweep.Q.value = 3;
  sweep.frequency.setValueAtTime(300, 0);
  sweep.frequency.exponentialRampToValueAtTime(7000, 0.6);
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0, 0);
  ng.gain.linearRampToValueAtTime(0.6, 0.45);
  ng.gain.exponentialRampToValueAtTime(0.001, 1.0);
  noise.connect(sweep).connect(ng).connect(out);
  noise.start(0);

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(400, 0);
  lp.frequency.exponentialRampToValueAtTime(6000, 0.5);
  const cg = ctx.createGain();
  cg.gain.setValueAtTime(0, 0);
  cg.gain.linearRampToValueAtTime(0.35, 0.4);
  cg.gain.exponentialRampToValueAtTime(0.001, dur);
  lp.connect(cg).connect(out);
  for (const midi of [72, 76, 79, 84]) {
    for (const detune of [-8, 8]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
      o.detune.value = detune;
      o.connect(lp);
      o.start(0);
      o.stop(dur);
    }
  }
  return ctx.startRendering();
}

export class Sfx {
  private lastMiss = -1;

  constructor(
    private readonly ctx: AudioContext,
    private readonly buffers: SfxBuffers,
  ) {}

  miss(): void {
    const now = this.ctx.currentTime;
    if (now - this.lastMiss < 0.07) return;
    this.lastMiss = now;
    this.play(this.buffers.miss, 0.92 + Math.random() * 0.16);
  }

  phrase(): void {
    this.play(this.buffers.phrase, 1);
  }

  activate(): void {
    this.play(this.buffers.activate, 1);
  }

  private play(buffer: AudioBuffer, rate: number): void {
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    src.connect(this.ctx.destination);
    src.start();
  }
}
