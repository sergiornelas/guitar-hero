import { buildCharts, starRanges, TICKS_PER_BEAT, type LeadEvent } from '../../song/chartGen';
import type { ChartNote, Difficulty, Song } from '../../song/types';
import { distCurve, makeNoise } from '../dsp';
import { StemSongAudio } from '../source';

// Motor compartido de las canciones sintetizadas. Cada canción define acordes, secciones
// (patrones de la guitarra/acordeón principal) y cómo suena su acompañamiento; aquí se
// parsea, se pre-renderiza en dos stems con OfflineAudioContext y se generan los charts.

export const SAMPLE_RATE = 44100;
const TAIL = 2.5;

/** Lo mínimo que necesita un acorde: la altura de cada carril (carril más alto = más agudo). */
export interface ChordBase {
  lead: readonly [number, number, number, number];
}

export interface Section<K extends string, S extends string> {
  style: S;
  chords: readonly K[];
  /**
   * Un compás por string: una semicorchea por carácter (16 en 4/4, 12 en 3/4), o una corchea de
   * tresillo (12 en 4/4, 9 en 3/4). '.' silencio, '-' prolonga la nota anterior, '0'-'3' carril,
   * letras = acordes (a=0+1, b=1+2, c=2+3, d=0+2, e=1+3, f=0+3).
   */
  lead: readonly string[];
  /**
   * Alturas MIDI de las notas sueltas de cada compás, en orden (opcional): así la melodía puede
   * recorrer varias octavas aunque el carril se repita. Sin esto, cada carril suena con su nota
   * del acorde; los acordes siempre usan las notas del acorde.
   */
  pitches?: readonly (readonly number[] | undefined)[];
  /** Los pasajes rápidos de esta sección generan notas blancas (HOPO). */
  hopo?: boolean;
}

export interface Bar<S extends string, C> {
  style: S;
  chord: C;
  /** Compás dentro de su sección. */
  index: number;
  /** Compás dentro de toda la canción. */
  number: number;
  last: boolean;
}

/**
 * Programa un compás del acompañamiento; `at(step)` convierte una semicorchea del compás en segundos.
 */
export type BarScheduler<S extends string, C> = (bar: Bar<S, C>, at: (step: number) => number) => void;
/** Toca una nota de la línea principal. */
export type LeadVoice = (midi: number, t: number, dur: number, poly: number) => void;

export interface SynthSongDef<K extends string, S extends string, C extends ChordBase> {
  id: string;
  title: string;
  subtitle: string;
  bpm: number;
  /** Tiempos por compás (4 si se omite; 3 para un 3/4). */
  beatsPerBar?: number;
  chords: Record<K, C>;
  sections: readonly Section<K, S>[];
  setupBacking(ctx: OfflineAudioContext): BarScheduler<S, C>;
  setupLead(ctx: OfflineAudioContext): LeadVoice;
}

export interface SongEntry {
  id: string;
  title: string;
  subtitle: string;
  duration: number;
  /** Charts conocidos sin cargar el audio (canciones sintetizadas); los MP3 se analizan al cargar. */
  charts?: Record<Difficulty, ChartNote[]>;
  load(): Promise<Song>;
}

const LANE_MASK: Readonly<Record<string, number>> = {
  '0': 1, '1': 2, '2': 4, '3': 8, a: 3, b: 6, c: 12, d: 5, e: 10, f: 9,
};

export function defineSynthSong<K extends string, S extends string, C extends ChordBase>(
  def: SynthSongDef<K, S, C>,
): SongEntry {
  const beats = def.beatsPerBar ?? 4;
  const barTicks = beats * TICKS_PER_BEAT;
  const barSteps = beats * 4;
  const { bars, events } = parseSections(def.sections, def.chords, beats);
  const step = 60 / def.bpm / 4;
  const tick = step / (TICKS_PER_BEAT / 4);
  const duration = bars.length * barSteps * step + TAIL;
  const charts = buildCharts(events, tick, starRanges(bars.length, barTicks));

  return {
    id: def.id,
    title: def.title,
    subtitle: def.subtitle,
    duration,
    charts,
    async load(): Promise<Song> {
      const byBar: LeadEvent[][] = bars.map(() => []);
      for (const e of events) byBar[Math.floor(e.step / barTicks)].push(e);

      const [backing, lead] = await Promise.all([
        render(duration, bars.length, barSteps * step, (ctx) => {
          const schedule = def.setupBacking(ctx);
          return (i) => schedule(bars[i], (s) => (i * barSteps + s) * step);
        }),
        render(duration, bars.length, barSteps * step, (ctx) => {
          const voice = def.setupLead(ctx);
          return (i) => {
            for (const e of byBar[i]) {
              for (const p of e.pitches) voice(p, e.step * tick, e.len * tick * 0.94, e.pitches.length);
            }
          };
        }),
      ]);
      return {
        id: def.id,
        title: def.title,
        subtitle: def.subtitle,
        bpm: def.bpm,
        beatOffset: 0,
        duration,
        charts,
        audio: new StemSongAudio(backing, lead),
      };
    },
  };
}

function parseSections<K extends string, S extends string, C extends ChordBase>(
  sections: readonly Section<K, S>[],
  chords: Record<K, C>,
  beats: number,
): { bars: Bar<S, C>[]; events: LeadEvent[] } {
  const barTicks = beats * TICKS_PER_BEAT;
  const bars: Bar<S, C>[] = [];
  const events: LeadEvent[] = [];
  let cur: LeadEvent | null = null;
  for (const sec of sections) {
    for (let b = 0; b < sec.lead.length; b++) {
      const pattern = sec.lead[b];
      if (pattern.length !== beats * 4 && pattern.length !== beats * 3) {
        throw new Error(`Compás con ${pattern.length} pasos en ${beats}/4: "${pattern}"`);
      }
      const per = barTicks / pattern.length;
      const chord = chords[sec.chords[b % sec.chords.length]];
      const barIndex = bars.length;
      const melody = sec.pitches?.[b];
      let next = 0;
      bars.push({ style: sec.style, chord, index: b, number: barIndex, last: b === sec.lead.length - 1 });
      for (let s = 0; s < pattern.length; s++) {
        const ch = pattern[s];
        if (ch === '-') {
          if (cur) cur.len += per;
          continue;
        }
        if (ch === '.') {
          cur = null;
          continue;
        }
        const mask = LANE_MASK[ch];
        if (!mask) throw new Error(`Símbolo inválido en patrón: "${ch}"`);
        const pitches: number[] = [];
        if (melody && (mask & (mask - 1)) === 0) {
          if (next >= melody.length) throw new Error(`Faltan alturas en el compás "${pattern}"`);
          pitches.push(melody[next++]);
        } else {
          for (let l = 0; l < 4; l++) if (mask & (1 << l)) pitches.push(chord.lead[l]);
        }
        cur = { step: barIndex * barTicks + s * per, len: per, mask, pitches, hopoSection: sec.hopo === true };
        events.push(cur);
      }
      if (melody && next !== melody.length) throw new Error(`Sobran alturas en el compás "${pattern}"`);
    }
  }
  return { bars, events };
}

function render(
  duration: number,
  barCount: number,
  barDur: number,
  setup: (ctx: OfflineAudioContext) => (bar: number) => void,
): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(1, Math.ceil(duration * SAMPLE_RATE), SAMPLE_RATE);
  const scheduleBar = setup(ctx);
  // Los nodos de cada compás se crean justo antes de que suene (suspend/resume): crearlos
  // todos de antemano hace que el render procese miles de nodos inactivos y tarde decenas de segundos.
  scheduleBar(0);
  for (let i = 1; i < barCount; i++) {
    void ctx.suspend(i * barDur - 0.1).then(() => {
      scheduleBar(i);
      return ctx.resume();
    });
  }
  return ctx.startRendering();
}

// ───────────────────────────── Utilidades de síntesis ─────────────────────────────

/** Onda de pulso con ciclo de trabajo `duty` (0.5 = cuadrada; 0.125–0.25 = sonido de consola). */
export function pulseWave(ctx: BaseAudioContext, duty: number): PeriodicWave {
  const n = 64;
  const real = new Float32Array(n);
  const imag = new Float32Array(n);
  for (let k = 1; k < n; k++) real[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * duty);
  return ctx.createPeriodicWave(real, imag);
}

export function gainNode(ctx: BaseAudioContext, value: number, out: AudioNode): GainNode {
  const g = ctx.createGain();
  g.gain.value = value;
  g.connect(out);
  return g;
}

export function filter(ctx: BaseAudioContext, type: BiquadFilterType, freq: number, q = 0.7): BiquadFilterNode {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  return f;
}

export function shaper(ctx: BaseAudioContext, amount: number): WaveShaperNode {
  const s = ctx.createWaveShaper();
  s.curve = distCurve(amount);
  s.oversample = '2x';
  return s;
}

export function compressor(ctx: BaseAudioContext, out: AudioNode): DynamicsCompressorNode {
  const c = ctx.createDynamicsCompressor();
  c.threshold.value = -14;
  c.ratio.value = 4;
  c.attack.value = 0.005;
  c.release.value = 0.2;
  c.connect(out);
  return c;
}

/** Al terminar la fuente, desconecta su cadena: si no, el render sigue procesándola hasta el GC. */
export function release(src: AudioScheduledSourceNode, out: AudioNode): void {
  src.onended = () => out.disconnect();
}

export class Kit {
  private readonly noise: AudioBuffer;

  constructor(
    private readonly ctx: BaseAudioContext,
    private readonly out: AudioNode,
  ) {
    this.noise = makeNoise(ctx, 2.5);
  }

  private noiseHit(t: number, decay: number, v: number, type: BiquadFilterType, freq: number, q = 0.7): void {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const g = ctx.createGain();
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + decay);
    src.connect(filter(ctx, type, freq, q)).connect(g).connect(this.out);
    src.start(t, Math.random() * 0.3);
    src.stop(t + decay + 0.02);
    release(src, g);
  }

  private tone(t: number, type: OscillatorType, f0: number, f1: number, sweep: number, decay: number, v: number): void {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + sweep);
    const g = ctx.createGain();
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + decay);
    o.connect(g).connect(this.out);
    o.start(t);
    o.stop(t + decay + 0.02);
    release(o, g);
  }

  kick(t: number, v = 1): void {
    this.tone(t, 'sine', 150, 45, 0.12, 0.4, v);
    this.noiseHit(t, 0.012, v * 0.35, 'highpass', 2500);
  }

  snare(t: number, v = 1): void {
    this.noiseHit(t, 0.18, v * 0.75, 'bandpass', 1800, 0.6);
    this.tone(t, 'triangle', 200, 170, 0.06, 0.09, v * 0.45);
  }

  hat(t: number, v = 0.3, open = false): void {
    this.noiseHit(t, open ? 0.28 : 0.045, v, 'highpass', 7000);
  }

  crash(t: number, v = 0.45): void {
    this.noiseHit(t, 1.6, v, 'highpass', 3500);
  }

  stick(t: number): void {
    this.noiseHit(t, 0.03, 0.6, 'bandpass', 3000, 2);
  }
}
