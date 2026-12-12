import { starRanges } from '../song/chartGen';
import type { ChartNote, Difficulty } from '../song/types';

// Genera charts a partir del audio de una canción (mono, cualquier sampleRate):
//   1. Espectrograma (FFT 1024, salto 256) → flujo espectral, energía y "altura" por frame.
//   2. Tempo por autocorrelación del flujo + seguimiento del pulso con programación dinámica.
//   3. Golpes (picos del flujo en la banda media: guitarras/voz, sin platillos ni bombo),
//      cuantizados a una cuadrícula de semicorcheas sobre el pulso.
//   4. Por dificultad: los golpes más fuertes hasta una densidad objetivo; carriles según la
//      altura relativa (contorno melódico), acordes en acentos, sostenidos y notas blancas.
// Es puro (sin DOM): corre en un Web Worker y se puede probar en Node.

export interface AnalysisResult {
  bpm: number;
  /** Tiempo (s) del primer pulso de la cuadrícula. */
  offset: number;
  /** Qué tanto se desvía el pulso real de un tempo constante (ms, RMS). */
  residualMs: number;
  /** Pulsos detectados (s), solo si el tempo no es constante (p. ej. una banda en vivo). */
  beats?: number[];
  charts: Record<Difficulty, ChartNote[]>;
}

const N = 1024;
const HOP = 256;

interface Features {
  frames: number;
  hopS: number;
  /** Tiempo del centro del frame 0. */
  t0: number;
  fluxAll: Float32Array;
  fluxMid: Float32Array;
  energy: Float32Array;
  pitch: Float32Array;
}

interface Candidate {
  step: number;
  /** Momento real del golpe (interpolado entre frames). */
  time: number;
  strength: number;
  pitch: number;
  frame: number;
}

export interface DifficultySpec {
  grid: number;
  lanes: number;
  /** Notas por segundo buscadas (promedio sobre la parte con música). */
  rate: number;
  /** Fracción de notas (las más fuertes, en tiempo fuerte) que se vuelven acordes. */
  chords: number;
  /** Semicorcheas libres que necesita un acorde antes y después. */
  chordGap: number;
  /** Fracción de la fuerza de los golpes más fuertes (percentil 90) por debajo de la cual se descartan. */
  minStrength: number;
}

const SPECS: Record<Difficulty, DifficultySpec> = {
  easy: { grid: 4, lanes: 3, rate: 1.9, chords: 0, chordGap: 4, minStrength: 0.3 },
  medium: { grid: 2, lanes: 4, rate: 3.4, chords: 0.06, chordGap: 2, minStrength: 0.3 },
  hard: { grid: 1, lanes: 4, rate: 5.6, chords: 0.1, chordGap: 1, minStrength: 0.3 },
};

/** Notas más juntas que esto (en otro carril) son notas blancas. */
const HOPO_MAX_GAP_S = 0.17;
const LANE_WINDOW_S = 4;

/** `hard`: ajustes de la dificultad difícil para una canción en particular (p. ej. más densa). */
export function analyze(samples: Float32Array, sampleRate: number, hard: Partial<DifficultySpec> = {}): AnalysisResult {
  const f = computeFeatures(samples, sampleRate);
  const env = normalizeEnvelope(f.fluxAll, Math.round(1 / f.hopS));
  const period = estimatePeriod(env, f.hopS);
  const beatFrames = trackBeats(env, period);
  const grid = fitGrid(beatFrames, f, period, samples.length / sampleRate);
  const candidates = findCandidates(f, grid.beats);

  // Golpes fuertes (sobre la mediana): cortan las notas sostenidas.
  const median = candidates.map((c) => c.strength).sort((a, b) => a - b)[candidates.length >> 1] ?? 0;
  const strongSteps = new Set(candidates.filter((c) => c.strength >= median).map((c) => c.step));

  const charts = {} as Record<Difficulty, ChartNote[]>;
  // Piso de fuerza: aunque falten notas para la densidad objetivo, un golpe débil no entra.
  const sortedDesc = candidates.map((c) => c.strength).sort((a, b) => b - a);
  const p90 = quantile(sortedDesc, Math.round(sortedDesc.length * 0.1));
  for (const d of ['easy', 'medium', 'hard'] as const) {
    const spec = d === 'hard' ? { ...SPECS.hard, ...hard } : SPECS[d];
    charts[d] = buildDifficulty(candidates, strongSteps, spec.minStrength * p90, spec, grid, f);
  }
  return {
    bpm: grid.bpm,
    offset: grid.beats[0],
    residualMs: grid.residualMs,
    beats: grid.uniform ? undefined : Array.from(grid.beats),
    charts,
  };
}

// ───────────────────────────── Espectrograma ─────────────────────────────

function makeFFT(n: number): (re: Float64Array, im: Float64Array) => void {
  const levels = Math.log2(n);
  const rev = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    let r = 0;
    for (let b = 0; b < levels; b++) r |= ((i >> b) & 1) << (levels - 1 - b);
    rev[i] = r;
  }
  const cos = new Float64Array(n / 2);
  const sin = new Float64Array(n / 2);
  for (let i = 0; i < n / 2; i++) {
    cos[i] = Math.cos((2 * Math.PI * i) / n);
    sin[i] = -Math.sin((2 * Math.PI * i) / n);
  }
  return (re, im) => {
    for (let i = 0; i < n; i++) {
      const j = rev[i];
      if (j > i) {
        let t = re[i];
        re[i] = re[j];
        re[j] = t;
        t = im[i];
        im[i] = im[j];
        im[j] = t;
      }
    }
    for (let size = 2; size <= n; size <<= 1) {
      const half = size >> 1;
      const step = n / size;
      for (let start = 0; start < n; start += size) {
        for (let k = 0; k < half; k++) {
          const c = cos[k * step];
          const s = sin[k * step];
          const a = start + k;
          const b = a + half;
          const tr = re[b] * c - im[b] * s;
          const ti = re[b] * s + im[b] * c;
          re[b] = re[a] - tr;
          im[b] = im[a] - ti;
          re[a] += tr;
          im[a] += ti;
        }
      }
    }
  };
}

function computeFeatures(x: Float32Array, sr: number): Features {
  const frames = Math.max(0, Math.floor((x.length - N) / HOP) + 1);
  const fft = makeFFT(N);
  const win = new Float64Array(N);
  for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1));
  const binHz = sr / N;
  const bin = (hz: number) => Math.min(N / 2 - 1, Math.max(1, Math.round(hz / binHz)));
  const allLo = bin(40);
  const allHi = bin(5000);
  const midLo = bin(150);
  const midHi = bin(4000);
  const pLo = bin(200);
  const pHi = bin(2000);
  const logF = new Float64Array(N / 2);
  for (let k = 1; k < N / 2; k++) logF[k] = Math.log2(k * binHz);

  const re = new Float64Array(N);
  const im = new Float64Array(N);
  let prev = new Float64Array(N / 2);
  let cur = new Float64Array(N / 2);
  const fluxAll = new Float32Array(frames);
  const fluxMid = new Float32Array(frames);
  const energy = new Float32Array(frames);
  const pitch = new Float32Array(frames);

  for (let t = 0; t < frames; t++) {
    const off = t * HOP;
    for (let i = 0; i < N; i++) {
      re[i] = x[off + i] * win[i];
      im[i] = 0;
    }
    fft(re, im);
    let fa = 0;
    let fm = 0;
    let e = 0;
    let pw = 0;
    let pn = 0;
    for (let k = allLo; k <= allHi; k++) {
      const power = re[k] * re[k] + im[k] * im[k];
      const mag = Math.log1p(10 * Math.sqrt(power));
      cur[k] = mag;
      const d = mag - prev[k];
      const mid = k >= midLo && k <= midHi;
      if (d > 0) {
        fa += d;
        if (mid) fm += d;
      }
      if (mid) e += mag;
      if (k >= pLo && k <= pHi) {
        pw += power * logF[k];
        pn += power;
      }
    }
    fluxAll[t] = fa;
    fluxMid[t] = fm;
    energy[t] = e;
    pitch[t] = pn > 1e-9 ? pw / pn : t > 0 ? pitch[t - 1] : 0;
    const tmp = prev;
    prev = cur;
    cur = tmp;
  }
  // El flujo del frame t mide el cambio desde t−1: el golpe ocurrió ~un salto después del centro
  // del frame. Medido con audio sintético: sin este salto, las notas llegaban ~10 ms antes.
  return { frames, hopS: HOP / sr, t0: (N / 2 + HOP) / sr, fluxAll, fluxMid, energy, pitch };
}

/** Resta el promedio móvil y rectifica: deja solo los "golpes" por encima del nivel local. */
function normalizeEnvelope(x: Float32Array, win: number): Float32Array {
  const n = x.length;
  const out = new Float32Array(n);
  const prefix = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) prefix[i + 1] = prefix[i] + x[i];
  let peak = 1e-9;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - win);
    const b = Math.min(n, i + win + 1);
    const v = x[i] - (prefix[b] - prefix[a]) / (b - a);
    out[i] = v > 0 ? v : 0;
    if (out[i] > peak) peak = out[i];
  }
  for (let i = 0; i < n; i++) out[i] /= peak;
  return out;
}

// ───────────────────────────── Tempo y pulso ─────────────────────────────

/**
 * Periodo del pulso en frames (fraccional). Autocorrelación de la envolvente suavizada (para que
 * un periodo fraccional no reparta su pico entre dos retardos enteros), evaluada en una rejilla
 * fina de tempos. Cada candidato se puntúa también por su doble y por sus subdivisiones: en el
 * tempo real, corcheas y semicorcheas caen sobre golpes; en uno falso (p. ej. 4/5 del real) no.
 */
function estimatePeriod(env: Float32Array, hopS: number): number {
  const n = env.length;
  const smooth = new Float32Array(n);
  const kernel = [0.06, 0.12, 0.2, 0.24, 0.2, 0.12, 0.06];
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let k = 0; k < kernel.length; k++) {
      const j = i + k - 3;
      if (j >= 0 && j < n) s += env[j] * kernel[k];
    }
    smooth[i] = s;
  }

  const maxLag = Math.min(n - 1, Math.ceil((2 * 60) / 60 / hopS) + 2);
  const ac = new Float64Array(maxLag + 2);
  for (let L = 1; L <= maxLag; L++) {
    let s = 0;
    for (let i = 0; i + L < n; i++) s += smooth[i] * smooth[i + L];
    ac[L] = s / (n - L);
  }
  const at = (lag: number) => {
    if (lag < 1 || lag >= maxLag) return 0;
    const i = Math.floor(lag);
    return ac[i] + (lag - i) * (ac[i + 1] - ac[i]);
  };

  let bestLag = 60 / 130 / hopS;
  let bestScore = -Infinity;
  for (let bpm = 60; bpm <= 220; bpm += 0.25) {
    const L = 60 / bpm / hopS;
    const prior = Math.exp(-0.5 * (Math.log2(bpm / 130) / 1.1) ** 2);
    const score = (at(L) + 0.5 * at(2 * L) + 0.5 * at(L / 2) + 0.5 * at(L / 4)) * prior;
    if (score > bestScore) {
      bestScore = score;
      bestLag = L;
    }
  }
  return bestLag;
}

/** Seguimiento del pulso (Ellis 2007): maximiza golpes en los pulsos sin alejarse del periodo. */
function trackBeats(env: Float32Array, period: number): number[] {
  const n = env.length;
  const score = new Float64Array(n);
  const back = new Int32Array(n).fill(-1);
  const lo = Math.max(1, Math.round(period / 2));
  const hi = Math.round(period * 2);
  const penalty = new Float64Array(hi + 1);
  // Rigidez moderada: deja que el pulso siga a una banda que acelera o frena.
  for (let d = lo; d <= hi; d++) penalty[d] = 100 * Math.log(d / period) ** 2;
  for (let t = 0; t < n; t++) {
    let best = 0;
    let bi = -1;
    for (let d = lo; d <= hi && t - d >= 0; d++) {
      const v = score[t - d] - penalty[d];
      if (v > best) {
        best = v;
        bi = t - d;
      }
    }
    score[t] = env[t] + best;
    back[t] = bi;
  }
  let end = n - 1;
  for (let t = Math.max(0, n - Math.round(period)); t < n; t++) if (score[t] > score[end]) end = t;
  const beats: number[] = [];
  for (let t = end; t >= 0; t = back[t]) beats.push(t);
  beats.reverse();

  // Ajuste fino: cada pulso se mueve al golpe más fuerte que tenga cerca.
  const reach = Math.max(1, Math.round(period * 0.15));
  for (let i = 0; i < beats.length; i++) {
    const b = beats[i];
    let best = b;
    for (let t = Math.max(0, b - reach); t <= Math.min(n - 1, b + reach); t++) if (env[t] > env[best]) best = t;
    if (env[best] > 0.05) beats[i] = best;
  }
  return beats;
}

/**
 * Ajusta una recta a los pulsos. Si el tempo es constante (lo normal en una grabación de
 * estudio) se usa la cuadrícula uniforme, más limpia; si no, los pulsos detectados.
 */
function fitGrid(
  beatFrames: number[],
  f: Features,
  period: number,
  duration: number,
): { bpm: number; beats: Float64Array; residualMs: number; uniform: boolean } {
  const times = beatFrames.map((b) => b * f.hopS + f.t0);
  const m = times.length;
  if (m < 8) {
    const p = period * f.hopS;
    const beats = Float64Array.from({ length: Math.ceil(duration / p) + 1 }, (_, i) => i * p);
    return { bpm: 60 / p, beats, residualMs: 0, uniform: true };
  }
  let sx = 0;
  let sy = 0;
  let sxx = 0;
  let sxy = 0;
  for (let i = 0; i < m; i++) {
    sx += i;
    sy += times[i];
    sxx += i * i;
    sxy += i * times[i];
  }
  const slope = (m * sxy - sx * sy) / (m * sxx - sx * sx);
  const intercept = (sy - slope * sx) / m;
  let res = 0;
  for (let i = 0; i < m; i++) res += (times[i] - (intercept + slope * i)) ** 2;
  const residualMs = Math.sqrt(res / m) * 1000;

  if (residualMs < 25) {
    const first = intercept - Math.floor(intercept / slope) * slope;
    const count = Math.ceil((duration - first) / slope) + 2;
    const beats = Float64Array.from({ length: count }, (_, i) => first + i * slope);
    return { bpm: 60 / slope, beats, residualMs, uniform: true };
  }
  // Tempo variable: pulsos detectados, extendidos con el periodo local hasta los extremos.
  const list = times.slice();
  while (list[0] - slope > 0) list.unshift(list[0] - slope);
  while (list[list.length - 1] < duration) list.push(list[list.length - 1] + slope);
  return { bpm: 60 / slope, beats: Float64Array.from(list), residualMs, uniform: false };
}

/** Tiempo de una semicorchea (fraccional) sobre la cuadrícula de pulsos. */
function timeOf(beats: Float64Array, step: number): number {
  const last = beats.length - 1;
  const b = Math.min(last - 1, Math.max(0, Math.floor(step / 4)));
  const frac = (step - 4 * b) / 4;
  return beats[b] + frac * (beats[b + 1] - beats[b]);
}

// ───────────────────────────── Golpes ─────────────────────────────

function findCandidates(f: Features, beats: Float64Array): Candidate[] {
  const x = f.fluxMid;
  const n = x.length;
  const win = Math.round(0.25 / f.hopS);
  const prefix = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) prefix[i + 1] = prefix[i] + x[i];

  const byStep = new Map<number, Candidate>();
  let b = 0;
  for (let t = 3; t < n - 3; t++) {
    const v = x[t];
    if (v < x[t - 1] || v < x[t - 2] || v < x[t - 3] || v <= x[t + 1] || v < x[t + 2] || v < x[t + 3]) continue;
    const a0 = Math.max(0, t - win);
    const a1 = Math.min(n, t + win + 1);
    const mean = (prefix[a1] - prefix[a0]) / (a1 - a0);
    if (v < mean * 1.25) continue;

    const time = t * f.hopS + f.t0;
    while (b < beats.length - 2 && beats[b + 1] <= time) b++;
    if (time < beats[0]) continue;
    const pos = (4 * (time - beats[b])) / (beats[b + 1] - beats[b]);
    const sub = Math.round(pos);
    if (Math.abs(pos - sub) > 0.4) continue;
    const step = 4 * b + sub;

    // Altura: promedio de los frames justo después del golpe (cuando la nota ya suena).
    let p = 0;
    let cnt = 0;
    for (let k = 1; k <= 4 && t + k < n; k++) {
      p += f.pitch[t + k];
      cnt++;
    }
    const curve = x[t - 1] - 2 * v + x[t + 1];
    const delta = curve < 0 ? (0.5 * (x[t - 1] - x[t + 1])) / curve : 0;
    const cand: Candidate = { step, time: (t + delta) * f.hopS + f.t0, strength: v - mean, pitch: p / cnt, frame: t };
    const prev = byStep.get(step);
    if (!prev || cand.strength > prev.strength) byStep.set(step, cand);
  }
  return [...byStep.values()].sort((a, c) => a.step - c.step);
}

// ───────────────────────────── Charts ─────────────────────────────

function quantile(sortedDesc: number[], count: number): number {
  if (sortedDesc.length === 0) return Infinity;
  return sortedDesc[Math.min(sortedDesc.length, Math.max(1, count)) - 1];
}

function buildDifficulty(
  all: readonly Candidate[],
  strongSteps: ReadonlySet<number>,
  floor: number,
  spec: DifficultySpec,
  grid: { beats: Float64Array; uniform: boolean },
  f: Features,
): ChartNote[] {
  const beats = grid.beats;
  const pool = all.filter((c) => c.step % spec.grid === 0);
  if (pool.length === 0) return [];
  const span = timeOf(beats, pool[pool.length - 1].step) - timeOf(beats, pool[0].step);
  const strengths = pool.map((c) => c.strength).sort((a, b) => b - a);
  const threshold = Math.max(floor, quantile(strengths, Math.round(spec.rate * span)));
  const sel = pool.filter((c) => c.strength >= threshold);
  // Tempo constante: la cuadrícula (más limpia). Tempo variable: el momento real de cada golpe.
  const times = sel.map((c) => (grid.uniform ? timeOf(beats, c.step) : c.time));

  // Carriles: rango de la altura entre las notas vecinas (±4 s), corregido para seguir el contorno.
  const lanes = new Int32Array(sel.length);
  let lo = 0;
  let hi = 0;
  for (let i = 0; i < sel.length; i++) {
    while (times[lo] < times[i] - LANE_WINDOW_S) lo++;
    while (hi + 1 < sel.length && times[hi + 1] <= times[i] + LANE_WINDOW_S) hi++;
    let below = 0;
    let equal = 0;
    for (let j = lo; j <= hi; j++) {
      if (sel[j].pitch < sel[i].pitch) below++;
      else if (sel[j].pitch === sel[i].pitch) equal++;
    }
    const rank = (below + equal / 2) / (hi - lo + 1);
    let lane = Math.min(spec.lanes - 1, Math.floor(rank * spec.lanes));
    if (i > 0) {
      const prevLane = lanes[i - 1];
      const dp = sel[i].pitch - sel[i - 1].pitch;
      if (Math.abs(dp) < 1 / 12) lane = prevLane; // misma nota (± un semitono): mismo traste
      else if (dp > 0 && lane <= prevLane) lane = Math.min(spec.lanes - 1, prevLane + 1);
      else if (dp < 0 && lane >= prevLane) lane = Math.max(0, prevLane - 1);
    }
    lanes[i] = lane;
  }

  const chordThreshold = spec.chords > 0 ? quantile(sel.map((c) => c.strength).sort((a, b) => b - a), Math.round(sel.length * spec.chords)) : Infinity;
  const stars = starRanges(Math.floor((beats.length * 4) / 16));
  const notes: ChartNote[] = [];
  let prevMask = 0;
  let prevTime = -Infinity;

  for (let i = 0; i < sel.length; i++) {
    const c = sel[i];
    const lane = lanes[i];
    const gapBefore = i > 0 ? c.step - sel[i - 1].step : Infinity;
    const gapAfter = i + 1 < sel.length ? sel[i + 1].step - c.step : Infinity;

    let mask = 1 << lane;
    if (c.strength >= chordThreshold && c.step % 4 === 0 && gapBefore >= spec.chordGap && gapAfter >= spec.chordGap) {
      mask |= 1 << (lane < spec.lanes - 1 ? lane + 1 : lane - 1);
    }

    // Sostenido: la energía se mantiene y no hay otro golpe fuerte (aunque no esté en el chart).
    let sustain = 0;
    if (gapAfter >= 4) {
      const e0 = f.energy[Math.min(f.frames - 1, c.frame + 2)];
      const maxLen = Math.min(gapAfter - 1, 16);
      let len = 0;
      for (let k = 1; k <= maxLen; k++) {
        const fr = Math.round((timeOf(beats, c.step + k) - f.t0) / f.hopS);
        if (fr >= f.frames || f.energy[fr] < e0 * 0.88 || strongSteps.has(c.step + k)) break;
        len = k;
      }
      if (len >= 3) sustain = timeOf(beats, c.step + len - 0.25) - times[i];
    }

    const single = (mask & (mask - 1)) === 0;
    notes.push({
      time: times[i],
      mask,
      sustain,
      hopo: single && mask !== prevMask && times[i] - prevTime <= HOPO_MAX_GAP_S,
      star: stars.findIndex((r) => c.step >= r.start && c.step < r.end),
    });
    prevMask = mask;
    prevTime = times[i];
  }
  return notes;
}
