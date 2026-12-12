import { makeNoise } from './dsp';

// Abucheo del público, sintetizado: muchas voces "buuu" (fuente de diente de sierra + formantes de
// la vocal "u"), cada una con su tono, vibrato, entrada y caída propios, más un murmullo de fondo.
// Se pre-renderiza; reproducirlo durante el juego es solo un BufferSource.

const SAMPLE_RATE = 44100;
const DURATION = 3.2;
const VOICES = 26;

async function renderBoo(): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(1, Math.ceil(DURATION * SAMPLE_RATE), SAMPLE_RATE);
  const out = ctx.createGain();
  out.gain.value = 1.2;
  const tone = ctx.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = 2400;
  out.connect(tone).connect(ctx.destination);

  for (let v = 0; v < VOICES; v++) {
    const start = Math.random() * 0.6;
    const end = 1.9 + Math.random() * 0.9;
    // Mezcla de voces graves y agudas, que bajan de tono al final del "buuu".
    const f0 = Math.random() < 0.6 ? 95 + Math.random() * 60 : 170 + Math.random() * 70;

    const src = ctx.createOscillator();
    src.type = 'sawtooth';
    src.frequency.setValueAtTime(f0 * 1.04, start);
    src.frequency.linearRampToValueAtTime(f0, start + 0.3);
    src.frequency.exponentialRampToValueAtTime(f0 * 0.82, end + 0.4);
    const vib = ctx.createOscillator();
    vib.frequency.value = 4 + Math.random() * 2.5;
    const vibDepth = ctx.createGain();
    vibDepth.gain.value = 12 + Math.random() * 14;
    vib.connect(vibDepth).connect(src.detune);

    // Formantes de la "u": F1 ~320 Hz, F2 ~800 Hz.
    const f1 = ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.frequency.value = 300 + Math.random() * 60;
    f1.Q.value = 5;
    const f2 = ctx.createBiquadFilter();
    f2.type = 'bandpass';
    f2.frequency.value = 760 + Math.random() * 120;
    f2.Q.value = 7;
    const f2Gain = ctx.createGain();
    f2Gain.gain.value = 0.45;

    const env = ctx.createGain();
    const peak = (0.5 + Math.random() * 0.5) / Math.sqrt(VOICES);
    env.gain.setValueAtTime(0, start);
    env.gain.linearRampToValueAtTime(peak, start + 0.25 + Math.random() * 0.2);
    env.gain.setValueAtTime(peak, end);
    env.gain.linearRampToValueAtTime(0, end + 0.45);

    src.connect(f1).connect(env);
    src.connect(f2).connect(f2Gain).connect(env);
    env.connect(out);
    for (const o of [src, vib]) {
      o.start(start);
      o.stop(end + 0.5);
    }
  }

  // Murmullo de la multitud
  const murmur = ctx.createBufferSource();
  murmur.buffer = makeNoise(ctx, DURATION);
  const mf = ctx.createBiquadFilter();
  mf.type = 'bandpass';
  mf.frequency.value = 500;
  mf.Q.value = 0.8;
  const mg = ctx.createGain();
  mg.gain.setValueAtTime(0, 0);
  mg.gain.linearRampToValueAtTime(0.12, 0.4);
  mg.gain.setValueAtTime(0.12, 2.4);
  mg.gain.linearRampToValueAtTime(0, DURATION);
  murmur.connect(mf).connect(mg).connect(out);
  murmur.start(0);

  return ctx.startRendering();
}

/** Dos variantes para que no suene siempre igual. */
export async function renderBoos(): Promise<AudioBuffer[]> {
  return Promise.all([renderBoo(), renderBoo()]);
}

export class Crowd {
  private busyUntil = 0;
  private current: { src: AudioBufferSourceNode; gain: GainNode } | null = null;

  constructor(
    private readonly ctx: AudioContext,
    private readonly boos: readonly AudioBuffer[],
  ) {}

  /** `intensity` ~0.5 (murmullo de desaprobación) a ~1.3 (abucheo total). No se encima con otro. */
  boo(intensity: number, force = false): void {
    const now = this.ctx.currentTime;
    if (!force && now < this.busyUntil) return;
    this.stop();
    const src = this.ctx.createBufferSource();
    src.buffer = this.boos[Math.floor(Math.random() * this.boos.length)];
    src.playbackRate.value = 0.94 + Math.random() * 0.12;
    const gain = this.ctx.createGain();
    gain.gain.value = intensity;
    src.connect(gain).connect(this.ctx.destination);
    src.start();
    this.current = { src, gain };
    this.busyUntil = now + DURATION / src.playbackRate.value;
  }

  stop(): void {
    if (!this.current) return;
    const { src, gain } = this.current;
    const now = this.ctx.currentTime;
    gain.gain.setTargetAtTime(0, now, 0.08);
    src.stop(now + 0.4);
    this.current = null;
    this.busyUntil = 0;
  }
}
