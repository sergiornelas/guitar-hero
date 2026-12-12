import { mtof } from '../audio/dsp';
import {
  compressor,
  defineSynthSong,
  filter,
  gainNode,
  pulseWave,
  release,
  type ChordBase,
  type Section,
} from '../audio/synth/core';

// Chiptune original de 8 bits en do mayor: melodía en onda de pulso, bajo triangular saltando
// octavas, arpegios de consola y batería de ruido. Trinos, saltos y síncopas en notas blancas;
// el último coro sube un tono, como en los niveles finales.

const BPM = 168;
const STEP = 60 / BPM / 4;

type BaseName = 'C' | 'G' | 'Am' | 'F' | 'E' | 'Dm';
/** `↑`: el mismo acorde un tono arriba (último coro). */
type ChordName = BaseName | `${BaseName}↑`;
type Style = 'count' | 'intro' | 'level' | 'power' | 'boss' | 'bonus' | 'outro';

interface Chord extends ChordBase {
  bass: number;
  /** Notas del arpegio de consola. */
  arp: readonly [number, number, number];
}

const BASE: Record<BaseName, Chord> = {
  C: { bass: 36, arp: [60, 64, 67], lead: [67, 72, 76, 79] },
  G: { bass: 43, arp: [59, 62, 67], lead: [67, 71, 74, 79] },
  Am: { bass: 45, arp: [60, 64, 69], lead: [69, 72, 76, 81] },
  F: { bass: 41, arp: [60, 65, 69], lead: [69, 72, 77, 81] },
  E: { bass: 40, arp: [59, 64, 68], lead: [68, 71, 76, 80] },
  Dm: { bass: 38, arp: [62, 65, 69], lead: [69, 74, 77, 81] },
};

const up = ({ bass, arp, lead }: Chord): Chord => ({
  bass: bass + 2,
  arp: [arp[0] + 2, arp[1] + 2, arp[2] + 2],
  lead: [lead[0] + 2, lead[1] + 2, lead[2] + 2, lead[3] + 2],
});

const CHORDS = Object.fromEntries(
  Object.entries(BASE).flatMap(([name, c]) => [
    [name, c],
    [`${name}↑`, up(c)],
  ]),
) as Record<ChordName, Chord>;

type ChipSection = Section<ChordName, Style>;

const COUNT: ChipSection = { style: 'count', chords: ['C'], lead: ['................'] };

/** Pantalla de título: fanfarria en corcheas. */
const INTRO: ChipSection = {
  style: 'intro',
  hopo: true,
  chords: ['C', 'F', 'G', 'C'],
  lead: ['0.2.1-..3---.2.3', '1.3.2-..0---.1.2', '0.2.1-..3---.2.3', '1.3.2.0.d...f---'],
};

/** Primer nivel: ráfagas de trinos cortadas por saltos y silencios. */
const LEVEL: ChipSection = {
  style: 'level',
  hopo: true,
  chords: ['C', 'Am', 'F', 'G', 'C', 'Am', 'Dm', 'E'],
  lead: [
    '23232.0.12121.3.',
    '01010.3.12121.0.',
    '23232.0.31313.2.',
    'e-..d-..0.3.2.1.',
    '23232.0.12121.3.',
    '01010.3.21212.0.',
    '30303.1.20202.1.',
    'f-------.3.0.2.1',
  ],
};

/** Power up: melodía staccato a contratiempo, toda rasgueada. */
const POWER: ChipSection = {
  style: 'power',
  chords: ['F', 'G', 'Am', 'E'],
  lead: ['0.2..1.3..2.0.3.', '1.3..2.0..3.1.d.', '0.2..1.3..2.0.3.', '2.1..3.0..e---..'],
};

/** Jefe: el tema principal, acorde en el tiempo fuerte y frases de semicorcheas. */
const BOSS_KEYS: readonly BaseName[] = ['C', 'G', 'Am', 'F', 'C', 'G', 'F', 'E'];
const BOSS: ChipSection = {
  style: 'boss',
  hopo: true,
  chords: BOSS_KEYS,
  lead: [
    'f-.2.31.2.3.1213',
    '2-.0.21.3.2.0102',
    'f-.2.31.2.3.1213',
    '2---1-3-0-..a---',
    'f-.2.31.2.3.1213',
    '2-.0.21.3.2.0102',
    '1213.0.2023.1.32',
    'e-------0.3.f...',
  ],
};

/** Nivel bonus: semicorcheas sin pausa, con trinos que cambian de mano. */
const BONUS: ChipSection = {
  style: 'bonus',
  hopo: true,
  chords: ['Dm', 'E', 'Am', 'F', 'Dm', 'E', 'F', 'G'],
  lead: [
    '0232023213231323',
    '2101210102010201',
    '0232023213231323',
    '2.0.3.1.2---e---',
    '1303130320212021',
    '3010301021213121',
    '0232132310203132',
    'f.......0.3.e---',
  ],
};

/** El tema del jefe, un tono arriba. */
const BOSS_UP: ChipSection = { ...BOSS, chords: BOSS_KEYS.map((k): ChordName => `${k}↑`) };

const OUTRO: ChipSection = {
  style: 'outro',
  hopo: true,
  chords: ['C↑', 'C↑'],
  lead: ['0.2.1.3.e.d.c---', 'f---------------'],
};

/** Ruido de 1 bit: cada valor se sostiene `hold` muestras (más alto = más grave y "crujiente"). */
function chipNoise(ctx: BaseAudioContext, seconds: number, hold: number): AudioBuffer {
  const buf = ctx.createBuffer(1, Math.ceil(seconds * ctx.sampleRate), ctx.sampleRate);
  const data = buf.getChannelData(0);
  let v = 1;
  for (let i = 0; i < data.length; i++) {
    if (i % hold === 0) v = Math.random() < 0.5 ? -1 : 1;
    data[i] = v;
  }
  return buf;
}

/** Batería de consola: bombo triangular con barrido, tarola y platillos de ruido de 1 bit. */
class ChipDrums {
  private readonly noise: AudioBuffer;
  private readonly metal: AudioBuffer;

  constructor(
    private readonly ctx: BaseAudioContext,
    private readonly out: AudioNode,
  ) {
    this.noise = chipNoise(ctx, 1.5, 6);
    this.metal = chipNoise(ctx, 1.5, 1);
  }

  private burst(buf: AudioBuffer, t: number, decay: number, v: number, highpass: number): void {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + decay);
    src.connect(filter(ctx, 'highpass', highpass)).connect(g).connect(this.out);
    src.start(t, Math.random() * 0.5);
    src.stop(t + decay + 0.02);
    release(src, g);
  }

  private sweep(t: number, type: OscillatorType, f0: number, f1: number, decay: number, v: number): void {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + decay * 0.7);
    const g = ctx.createGain();
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + decay);
    o.connect(g).connect(this.out);
    o.start(t);
    o.stop(t + decay + 0.02);
    release(o, g);
  }

  kick(t: number, v = 1): void {
    this.sweep(t, 'triangle', 190, 42, 0.16, v * 0.9);
  }

  snare(t: number, v = 1): void {
    this.burst(this.noise, t, 0.13, v * 0.38, 300);
    this.sweep(t, 'square', 260, 120, 0.06, v * 0.12);
  }

  hat(t: number, v = 0.16): void {
    this.burst(this.metal, t, 0.03, v, 6500);
  }

  crash(t: number, v = 0.22): void {
    this.burst(this.metal, t, 0.8, v, 2500);
  }

  blip(t: number, high: boolean): void {
    this.sweep(t, 'square', high ? 1760 : 880, high ? 1700 : 860, 0.07, 0.12);
  }
}

export const cartuchoTurbo = defineSynthSong<ChordName, Style, Chord>({
  id: 'cartucho-turbo',
  title: 'Cartucho Turbo',
  subtitle: `Chiptune de 8 bits original · ${BPM} BPM · muy difícil`,
  bpm: BPM,
  chords: CHORDS,
  sections: [COUNT, INTRO, LEVEL, POWER, BOSS, LEVEL, POWER, BOSS, BONUS, BOSS_UP, OUTRO],

  setupBacking(ctx) {
    const master = compressor(ctx, gainNode(ctx, 0.9, ctx.destination));
    const drums = new ChipDrums(ctx, gainNode(ctx, 0.8, master));
    const bassBus = gainNode(ctx, 0.5, master);
    const arpBus = filter(ctx, 'lowpass', 5000);
    arpBus.connect(gainNode(ctx, 0.07, master));
    const thin = pulseWave(ctx, 0.125);

    const bassNote = (midi: number, t: number, dur: number) => {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = mtof(midi);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.8, t + 0.003);
      g.gain.setValueAtTime(0.8, t + dur);
      g.gain.linearRampToValueAtTime(0, t + dur + 0.01);
      o.connect(g).connect(bassBus);
      o.start(t);
      o.stop(t + dur + 0.02);
      release(o, g);
    };

    /** Bajo saltando de octava: `every` semicorcheas entre nota y nota. */
    const octaves = (c: Chord, at: (s: number) => number, every: number) => {
      for (let s = 0; s < 16; s += every) bassNote(c.bass + ((s / every) % 2) * 12, at(s), STEP * every * 0.8);
    };

    /** Arpegio de consola: un solo oscilador que salta de nota cada fusa. */
    const arp = (c: Chord, at: (s: number) => number, steps = 16) => {
      const o = ctx.createOscillator();
      o.setPeriodicWave(thin);
      for (let k = 0; k < steps * 2; k++) o.frequency.setValueAtTime(mtof(c.arp[k % 3] + 12), at(k / 2));
      const g = ctx.createGain();
      g.gain.setValueAtTime(1, at(0));
      g.gain.setValueAtTime(1, at(steps) - 0.01);
      g.gain.linearRampToValueAtTime(0, at(steps));
      o.connect(g).connect(arpBus);
      o.start(at(0));
      o.stop(at(steps) + 0.02);
      release(o, g);
    };

    return (bar, at) => {
      const c = bar.chord;
      const fill = bar.last && (bar.style === 'level' || bar.style === 'boss' || bar.style === 'bonus');

      switch (bar.style) {
        case 'count':
          for (const s of [0, 4, 8, 12]) drums.blip(at(s), s === 12);
          return;

        case 'intro':
          if (bar.index === 0) drums.crash(at(0));
          for (const s of [0, 8]) drums.kick(at(s));
          for (const s of [4, 12]) drums.snare(at(s), 0.8);
          octaves(c, at, 4);
          arp(c, at);
          return;

        case 'level':
          // Ritmo saltarín: bombo en 1, "y" del 2 y 3; bajo en corcheas de octava.
          if (bar.index % 4 === 0) drums.crash(at(0));
          for (const s of [0, 6, 8]) drums.kick(at(s));
          for (let s = 2; s < 16; s += 4) drums.hat(at(s));
          octaves(c, at, 2);
          arp(c, at);
          break;

        case 'power':
          // Subida: bombo a negras y redoble creciente al final.
          if (bar.index === 0) drums.crash(at(0));
          for (let s = 0; s < 16; s += 4) drums.kick(at(s));
          for (let s = 2; s < 16; s += 4) drums.hat(at(s), 0.2);
          for (let s = 0; s < 16; s++) bassNote(c.bass, at(s), STEP * 0.6);
          arp(c, at);
          if (bar.last) for (let s = 0; s < 16; s += s < 8 ? 2 : 1) drums.snare(at(s), 0.4 + s * 0.04);
          else for (const s of [4, 12]) drums.snare(at(s));
          return;

        case 'boss':
          if (bar.index % 2 === 0) drums.crash(at(0));
          for (const s of [0, 3, 8, 11]) drums.kick(at(s));
          for (let s = 0; s < 16; s++) drums.hat(at(s), s % 2 === 0 ? 0.16 : 0.08);
          octaves(c, at, 2);
          arp(c, at);
          break;

        case 'bonus':
          // Doble tiempo: tarola en cada contratiempo y bajo de octava en semicorcheas.
          if (bar.index % 4 === 0) drums.crash(at(0));
          for (let s = 0; s < 16; s += 4) drums.kick(at(s));
          for (let s = 2; s < 16; s += 4) drums.snare(at(s), 0.7);
          for (let s = 0; s < 16; s++) drums.hat(at(s), 0.1);
          octaves(c, at, 1);
          arp(c, at);
          if (fill) for (const s of [13, 14, 15]) drums.snare(at(s), 0.6 + (s - 13) * 0.2);
          return;

        case 'outro':
          drums.crash(at(0), 0.28);
          drums.kick(at(0));
          if (bar.index === 0) {
            for (const s of [4, 8, 10, 12, 13, 14, 15]) drums.snare(at(s), 0.5 + s * 0.03);
            octaves(c, at, 2);
            arp(c, at);
          } else {
            bassNote(c.bass, at(0), STEP * 14);
            arp(c, at, 14);
          }
          return;
      }

      // Tarola en 2 y 4 (y redoble al cerrar sección).
      for (const s of [4, 12]) drums.snare(at(s));
      if (fill) for (const s of [13, 14, 15]) drums.snare(at(s), 0.5 + (s - 13) * 0.2);
    };
  },

  setupLead(ctx) {
    const wave = pulseWave(ctx, 0.25);
    const out = gainNode(ctx, 1.5, ctx.destination);
    const input = filter(ctx, 'lowpass', 7000);
    input.connect(out);
    // Eco de consola a tres semicorcheas.
    const echo = ctx.createDelay(1);
    echo.delayTime.value = STEP * 3;
    out.connect(echo);
    echo.connect(gainNode(ctx, 0.3, echo));
    echo.connect(gainNode(ctx, 0.18, ctx.destination));

    return (midi, t, dur, poly) => {
      const peak = 0.2 / Math.sqrt(poly);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.003);
      g.gain.setTargetAtTime(peak * 0.7, t + 0.05, 0.1);
      g.gain.setTargetAtTime(0, t + dur, 0.015);
      g.connect(input);

      const f = mtof(midi);
      const o = ctx.createOscillator();
      o.setPeriodicWave(wave);
      // El "blip" de consola: la nota arranca una octava arriba durante un instante.
      o.frequency.setValueAtTime(poly === 1 ? f * 2 : f, t);
      o.frequency.setValueAtTime(f, t + 0.014);
      o.connect(g);
      o.start(t);
      o.stop(t + dur + 0.12);
      release(o, g);

      if (dur > 0.25) {
        const lfo = ctx.createOscillator();
        lfo.frequency.value = 6.5;
        const depth = ctx.createGain();
        depth.gain.setValueAtTime(0, t);
        depth.gain.setValueAtTime(0, t + 0.15);
        depth.gain.linearRampToValueAtTime(30, t + 0.3);
        lfo.connect(depth).connect(o.detune);
        lfo.start(t);
        lfo.stop(t + dur + 0.12);
        release(lfo, depth);
      }
    };
  },
});
