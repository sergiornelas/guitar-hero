import { mtof } from '../dsp';
import { gainNode, release } from './core';

// Sonidos calculados muestra a muestra en JS en vez de con nodos: cuerdas pulsadas
// (Karplus-Strong) y percusiones. Cada buffer se calcula una sola vez por contexto y luego se
// reproduce con un AudioBufferSourceNode, mucho más barato de renderizar que varios osciladores y
// filtros por golpe.

const caches = new WeakMap<BaseAudioContext, Map<string, AudioBuffer>>();

/** Buffer calculado una sola vez por contexto y clave. */
export function cached(ctx: BaseAudioContext, key: string, make: (sr: number) => Float32Array<ArrayBuffer>): AudioBuffer {
  let cache = caches.get(ctx);
  if (!cache) {
    cache = new Map();
    caches.set(ctx, cache);
  }
  let buf = cache.get(key);
  if (!buf) {
    const data = make(ctx.sampleRate);
    buf = ctx.createBuffer(1, data.length, ctx.sampleRate);
    buf.copyToChannel(data, 0);
    cache.set(key, buf);
  }
  return buf;
}

/** Generador pseudoaleatorio con semilla (mulberry32), en -1..1: el mismo sonido en cada render. */
export function random(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
  };
}

/** Ruido blanco de `seconds` segundos. */
export function noise(sr: number, seconds: number, seed: number): Float32Array<ArrayBuffer> {
  const rnd = random(seed);
  const y = new Float32Array(Math.ceil(seconds * sr));
  for (let i = 0; i < y.length; i++) y[i] = rnd();
  return y;
}

/** Filtro biquad (fórmulas de RBJ) aplicado sobre el arreglo, en su lugar. */
export function biquad<T extends Float32Array>(
  x: T,
  type: 'lowpass' | 'highpass' | 'bandpass',
  freq: number,
  q: number,
  sr: number,
): T {
  const w = (2 * Math.PI * freq) / sr;
  const cos = Math.cos(w);
  const alpha = Math.sin(w) / (2 * q);
  let b0: number, b1: number, b2: number;
  if (type === 'lowpass') {
    b0 = (1 - cos) / 2;
    b1 = 1 - cos;
    b2 = b0;
  } else if (type === 'highpass') {
    b0 = (1 + cos) / 2;
    b1 = -(1 + cos);
    b2 = b0;
  } else {
    b0 = alpha;
    b1 = 0;
    b2 = -alpha;
  }
  const a0 = 1 + alpha;
  const a1 = -2 * cos;
  const a2 = 1 - alpha;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const x0 = x[i];
    const y0 = (b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1;
    x1 = x0;
    y2 = y1;
    y1 = y0;
    x[i] = y0;
  }
  return x;
}

/** Escala el arreglo para que su pico valga `peak`. */
export function normalize<T extends Float32Array>(x: T, peak = 0.9): T {
  let max = 0;
  for (let i = 0; i < x.length; i++) max = Math.max(max, Math.abs(x[i]));
  if (max > 0) for (let i = 0; i < x.length; i++) x[i] *= peak / max;
  return x;
}

/** Saturación suave (tanh) normalizada. */
export function saturate<T extends Float32Array>(x: T, drive: number): T {
  const norm = Math.tanh(drive);
  for (let i = 0; i < x.length; i++) x[i] = Math.tanh(drive * x[i]) / norm;
  return x;
}

/** Ganancia `amount` conectada a un parámetro: la profundidad de una modulación (LFO). */
export function depthOf(ctx: BaseAudioContext, amount: number, param: AudioParam): GainNode {
  const g = ctx.createGain();
  g.gain.value = amount;
  g.connect(param);
  return g;
}

/** Reproduce un buffer en `t` con ganancia `gain` (y velocidad `rate`). */
export function playBuffer(ctx: BaseAudioContext, out: AudioNode, buffer: AudioBuffer, t: number, gain = 1, rate = 1): void {
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.value = rate;
  const g = gainNode(ctx, gain, out);
  src.connect(g);
  src.start(t);
  release(src, g);
}

// ───────────────────────────── Cuerdas pulsadas ─────────────────────────────

/** Timbre de una cuerda pulsada (Karplus-Strong). */
export interface StringTone {
  id: string;
  /** Segundos hasta -60 dB a 110 Hz; las cuerdas más agudas se apagan antes. */
  decay: number;
  /** Brillo del ataque (0–1): cuánto se filtra el ruido con el que se pulsa la cuerda. */
  bright: number;
  /** Punto de pulsación, como fracción de la cuerda (cerca del puente = más nasal). */
  pick: number;
  /** Duración máxima del buffer (s). */
  length: number;
}

/** Versiones de cada nota con distinto ataque, para que las notas repetidas no suenen idénticas. */
const VARIANTS = 3;
let nextVariant = 0;

/**
 * Cuerda de Karplus-Strong: un periodo de ruido filtrado que recircula por un retardo con un
 * promedio de dos muestras (pierde agudos en cada vuelta, como la cuerda real). El retardo es
 * entero; la afinación exacta se corrige con la velocidad de reproducción.
 */
function stringBuffer(ctx: BaseAudioContext, midi: number, tone: StringTone, variant: number): { buffer: AudioBuffer; rate: number } {
  const sr = ctx.sampleRate;
  const f = mtof(midi);
  const period = sr / f;
  const n = Math.max(4, Math.floor(period - 0.5));
  const buffer = cached(ctx, `string:${tone.id}:${midi}:${variant}`, () => {
    const len = Math.ceil(tone.length * sr);
    const y = new Float32Array(len);
    const rnd = random(midi * 7919 + variant * 104729 + tone.id.charCodeAt(0));
    let lp = 0;
    for (let i = 0; i < n; i++) {
      lp += tone.bright * (rnd() - lp);
      y[i] = lp;
    }
    // Punto de pulsación: un filtro peine sobre la excitación quita los armónicos con nodo ahí.
    const pick = Math.max(1, Math.round(tone.pick * n));
    for (let i = n - 1; i >= pick; i--) y[i] -= y[i - pick];
    let mean = 0;
    for (let i = 0; i < n; i++) mean += y[i] / n;
    for (let i = 0; i < n; i++) y[i] -= mean;
    normalize(y.subarray(0, n), 1);

    const t60 = tone.decay * Math.pow(110 / f, 0.4);
    const g = Math.pow(0.001, 1 / (t60 * f));
    y[n] = g * 0.5 * y[0];
    for (let i = n + 1; i < len; i++) y[i] = g * 0.5 * (y[i - n] + y[i - n - 1]);
    const fade = Math.min(len, Math.round(0.05 * sr));
    for (let k = 0; k < fade; k++) y[len - 1 - k] *= k / fade;
    return y;
  });
  return { buffer, rate: (n + 0.5) / period };
}

/**
 * Pulsa una cuerda en `t`. `hold` = cuánto se deja sonar antes de apagarla con la mano (si no, suena
 * hasta extinguirse).
 */
export function pluckString(
  ctx: BaseAudioContext,
  out: AudioNode,
  midi: number,
  t: number,
  tone: StringTone,
  vel = 1,
  hold = Infinity,
): void {
  nextVariant = (nextVariant + 1) % VARIANTS;
  const { buffer, rate } = stringBuffer(ctx, midi, tone, nextVariant);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.value = rate;
  const g = ctx.createGain();
  g.gain.value = vel;
  let stop = t + buffer.duration / rate;
  if (t + hold < stop) {
    g.gain.setValueAtTime(vel, t + hold);
    g.gain.setTargetAtTime(0, t + hold, 0.03);
    stop = t + hold + 0.25;
  }
  src.connect(g).connect(out);
  src.start(t);
  src.stop(stop);
  release(src, g);
}

/** Rasgueo: las cuerdas suenan una tras otra, hacia el agudo (`down`) o hacia el grave. */
export function strumStrings(
  ctx: BaseAudioContext,
  out: AudioNode,
  notes: readonly number[],
  t: number,
  tone: StringTone,
  { down = true, spread = 0.011, vel = 1, hold = Infinity }: { down?: boolean; spread?: number; vel?: number; hold?: number } = {},
): void {
  const order = down ? notes : [...notes].reverse();
  order.forEach((midi, k) => pluckString(ctx, out, midi, t + k * spread, tone, vel * (down ? 1 - k * 0.05 : 0.8), hold - k * spread));
}
