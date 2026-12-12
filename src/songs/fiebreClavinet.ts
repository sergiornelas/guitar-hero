import { mtof } from '../audio/dsp';
import {
  compressor,
  defineSynthSong,
  filter,
  gainNode,
  Kit,
  pulseWave,
  release,
  type ChordBase,
  type Section,
} from '../audio/synth/core';

// Funk original en mi dórico: clavinet rasgueado en semicorcheas a contratiempo, bajo slap,
// metales en los golpes y batería con notas fantasma. Casi todo se rasguea; la dificultad está
// en la síncopa, no en la velocidad. Tiene un solo de slap en notas blancas y un break de silencios.

const BPM = 122;
const STEP = 60 / BPM / 4;

type ChordName = 'Em7' | 'A9' | 'G' | 'C9' | 'B7';
type Style = 'count' | 'intro' | 'verse' | 'pre' | 'chorus' | 'slap' | 'break' | 'outro';

interface Chord extends ChordBase {
  bass: number;
  /** Voces de los metales. */
  brass: readonly number[];
}

const CHORDS: Record<ChordName, Chord> = {
  Em7: { bass: 40, brass: [67, 71, 74], lead: [64, 67, 71, 74] },
  A9: { bass: 45, brass: [67, 71, 73], lead: [61, 64, 67, 71] },
  G: { bass: 43, brass: [67, 71, 74], lead: [62, 67, 71, 74] },
  C9: { bass: 36, brass: [64, 70, 74], lead: [64, 67, 70, 74] },
  B7: { bass: 35, brass: [63, 69, 74], lead: [63, 66, 69, 74] },
};

type FunkSection = Section<ChordName, Style>;

const COUNT: FunkSection = { style: 'count', chords: ['Em7'], lead: ['................'] };

/** El riff del clavinet, solo con batería. */
const INTRO: FunkSection = {
  style: 'intro',
  chords: ['Em7'],
  lead: ['0.21.e.13.0d.2.1', '.3.2d.0.1e.3.0c.', '0.21.e.13.0d.2.1', '.3.2d.0.f-..e.d.'],
};

const VERSE: FunkSection = {
  style: 'verse',
  chords: ['Em7', 'Em7', 'Em7', 'Em7', 'A9', 'A9', 'Em7', 'Em7'],
  lead: [
    '0.213.e10.d2.31.',
    '2.0d1.32.e0.1c..',
    '0.213.e10.d2.31.',
    '2.0d1.32.e0.f---',
    '1.302.d23.e1.02.',
    '3.1e2.01.d3.2b..',
    '0.213.e10.d2.31.',
    '2.0d1.3.e.d.c.f.',
  ],
};

/** Pregunta y respuesta: golpe de metales y el clavinet contesta en el hueco. */
const PRE: FunkSection = {
  style: 'pre',
  chords: ['C9', 'C9', 'B7', 'B7'],
  lead: ['c-..021.e-..312.', 'c-..201.e-..1302', 'b-..130.d-..203.', 'f.....e-d-c-b---'],
};

/** Coro disco: díadas sincopadas sobre bombo a negras. */
const CHORUS: FunkSection = {
  style: 'chorus',
  chords: ['G', 'A9', 'Em7', 'Em7', 'G', 'A9', 'C9', 'B7'],
  lead: [
    'd.1e.d2b.0c.0.31',
    'e.2b.e3a.1d.1.20',
    'd.1e.d2c.0f.2130',
    '2d.1e.0f.3d.2e.1',
    'd.1e.d2b.0c.0.31',
    'e.2b.e3a.1d.1.20',
    'c.3b.c0a.2e.3.1.',
    'f-..e-..d-..b---',
  ],
};

/** Solo de slap: pulgar abajo, "pop" arriba y ligados, en notas blancas. */
const SLAP: FunkSection = {
  style: 'slap',
  hopo: true,
  chords: ['Em7', 'Em7', 'A9', 'A9', 'Em7', 'Em7', 'C9', 'B7'],
  lead: [
    '013.013.023.0231',
    '03.1303.12.0313.',
    '013.013.023.0231',
    '03.1303.12.0313.',
    '031.021.031.0212',
    '30.21.30.21.3021',
    '013.023.013.0232',
    'f-..e-..b---....',
  ],
};

/** Break: la banda se calla y solo quedan golpes sueltos a destiempo. */
const BREAK: FunkSection = {
  style: 'break',
  chords: ['Em7', 'Em7', 'Em7', 'B7'],
  lead: ['..e..d...f.....c', '.b..e.....d..a..', '..e..d...f.....c', '.b..e.1302.f----'],
};

const OUTRO: FunkSection = {
  style: 'outro',
  chords: ['Em7', 'Em7'],
  lead: ['0.213.e10.d2.31.', 'f---------------'],
};

/** Bajo slap del vamp: [semicorchea, intervalo, "pop"]. */
const GROOVE: readonly (readonly [number, number, boolean])[] = [
  [0, 0, false],
  [3, 12, true],
  [4, 0, false],
  [6, 10, false],
  [7, 12, true],
  [10, 0, false],
  [11, 7, false],
  [12, 12, true],
  [14, 10, false],
  [15, 12, true],
];

export const fiebreClavinet = defineSynthSong<ChordName, Style, Chord>({
  id: 'fiebre-clavinet',
  title: 'Fiebre de Clavinet',
  subtitle: `Funk sintético original · ${BPM} BPM · muy difícil`,
  bpm: BPM,
  chords: CHORDS,
  sections: [COUNT, INTRO, VERSE, PRE, CHORUS, SLAP, BREAK, VERSE, PRE, CHORUS, OUTRO],

  setupBacking(ctx) {
    const master = compressor(ctx, gainNode(ctx, 0.9, ctx.destination));
    const kit = new Kit(ctx, gainNode(ctx, 0.8, master));
    const bassBus = gainNode(ctx, 0.55, master);
    const brassBus = gainNode(ctx, 0.12, master);
    const padBus = filter(ctx, 'lowpass', 1800);
    padBus.connect(gainNode(ctx, 0.05, master));

    /** Pulgar (redondo) o "pop" (brillante y corto). */
    const slap = (midi: number, t: number, dur: number, pop: boolean) => {
      const f = filter(ctx, 'lowpass', pop ? 3200 : 1200, pop ? 3 : 1.5);
      f.frequency.setTargetAtTime(pop ? 900 : 500, t, 0.05);
      f.connect(bassBus);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(pop ? 0.75 : 0.85, t + 0.003);
      g.gain.setTargetAtTime(0.35, t + 0.003, 0.08);
      g.gain.setTargetAtTime(0, t + dur, 0.02);
      g.connect(f);
      for (const type of ['sawtooth', 'sine'] as const) {
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.value = mtof(midi);
        o.connect(g);
        o.start(t);
        o.stop(t + dur + 0.15);
        release(o, f);
      }
    };

    const groove = (c: Chord, at: (s: number) => number) => {
      for (const [s, interval, pop] of GROOVE) slap(c.bass + interval, at(s), STEP * 0.9, pop);
    };

    /** Golpe de metales; `fall` = caída de afinación al final, como en los cierres de funk. */
    const brass = (c: Chord, t: number, dur: number, fall = false) => {
      const f = filter(ctx, 'lowpass', 700, 1.2);
      f.frequency.setValueAtTime(700, t);
      f.frequency.linearRampToValueAtTime(3400, t + 0.04);
      f.frequency.setTargetAtTime(1600, t + 0.05, 0.12);
      f.connect(brassBus);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.5, t + 0.015);
      g.gain.setValueAtTime(0.5, t + dur);
      g.gain.linearRampToValueAtTime(0, t + dur + (fall ? 0.25 : 0.05));
      g.connect(f);
      for (const midi of c.brass) {
        for (const detune of [-8, 8]) {
          const o = ctx.createOscillator();
          o.type = 'sawtooth';
          o.frequency.value = mtof(midi);
          o.detune.setValueAtTime(detune, t);
          if (fall) {
            o.detune.setValueAtTime(detune, t + dur);
            o.detune.linearRampToValueAtTime(detune - 500, t + dur + 0.25);
          }
          o.connect(g);
          o.start(t);
          o.stop(t + dur + 0.3);
          release(o, f);
        }
      }
    };

    /** Órgano suave de fondo en el coro. */
    const pad = (c: Chord, t: number, dur: number) => {
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(1, t + 0.03);
      g.gain.setValueAtTime(1, t + dur);
      g.gain.linearRampToValueAtTime(0, t + dur + 0.08);
      g.connect(padBus);
      for (const midi of c.lead) {
        const o = ctx.createOscillator();
        o.type = 'square';
        o.frequency.value = mtof(midi - 12);
        o.connect(g);
        o.start(t);
        o.stop(t + dur + 0.1);
        release(o, g);
      }
    };

    /** Batería funk: bombo sincopado, tarola en 2 y 4 con notas fantasma, hi-hat en semicorcheas. */
    const funkDrums = (at: (s: number) => number, fill: boolean) => {
      for (const s of [0, 7, 10]) kit.kick(at(s), 0.9);
      for (const s of [4, 12]) kit.snare(at(s), 0.85);
      for (const s of [6, 9, 15]) if (!fill || s < 12) kit.snare(at(s), 0.14);
      for (let s = 0; s < 16; s++) if (s !== 14) kit.hat(at(s), s % 2 === 0 ? 0.22 : 0.1);
      kit.hat(at(14), 0.22, true);
      if (fill) for (const s of [13, 14, 15]) kit.snare(at(s), 0.45 + (s - 13) * 0.2);
    };

    return (bar, at) => {
      const c = bar.chord;

      switch (bar.style) {
        case 'count':
          for (const s of [0, 4, 8, 12]) kit.hat(at(s), 0.4, s === 12);
          return;

        case 'intro':
          // Dos compases de batería y clavinet; luego entra el bajo.
          funkDrums(at, false);
          if (bar.index >= 2) groove(c, at);
          return;

        case 'verse':
          if (bar.index % 4 === 0) kit.crash(at(0), 0.4);
          funkDrums(at, bar.last);
          groove(c, at);
          return;

        case 'pre':
          // Stop time: banda y metales clavan el golpe; en el hueco solo queda el hi-hat.
          kit.crash(at(0), 0.45);
          for (let s = 1; s < 16; s++) kit.hat(at(s), 0.12);
          if (bar.last) {
            for (const s of [0, 6, 8, 10, 12]) {
              kit.kick(at(s));
              kit.snare(at(s), 0.6);
              slap(c.bass, at(s), STEP * (s === 12 ? 4 : 1.6), false);
            }
            brass(c, at(12), STEP * 3, true);
            return;
          }
          for (const s of [0, 8]) {
            kit.kick(at(s));
            kit.snare(at(s), 0.5);
            slap(c.bass, at(s), STEP * 1.6, false);
            brass(c, at(s), STEP * 1.6);
          }
          return;

        case 'chorus':
          // Disco: bombo a negras, hi-hat abierto en contratiempo y bajo de octavas.
          if (bar.index % 2 === 0) kit.crash(at(0), 0.45);
          for (let s = 0; s < 16; s += 4) kit.kick(at(s));
          for (const s of [4, 12]) kit.snare(at(s));
          for (let s = 0; s < 16; s++) {
            if (s % 4 === 2) kit.hat(at(s), 0.24, true);
            else kit.hat(at(s), 0.1);
          }
          for (let s = 0; s < 16; s += 2) slap(c.bass + (s % 4 === 2 ? 12 : 0), at(s), STEP * 1.5, s % 4 === 2);
          pad(c, at(0), STEP * 15);
          brass(c, at(6), STEP * 1.5);
          if (bar.last) brass(c, at(12), STEP * 3, true);
          else brass(c, at(14), STEP * 1.5);
          return;

        case 'slap':
          if (bar.index % 4 === 0) kit.crash(at(0), 0.4);
          funkDrums(at, bar.last);
          groove(c, at);
          if (bar.index % 2 === 0) brass(c, at(0), STEP * 2);
          return;

        case 'break':
          // Solo batería y los golpes del clavinet.
          for (const s of [0, 10]) kit.kick(at(s), 0.9);
          kit.snare(at(4), 0.8);
          kit.snare(at(12), 0.8);
          for (let s = 0; s < 16; s += 2) kit.hat(at(s), 0.16);
          if (bar.last) {
            for (const s of [11, 13, 14, 15]) kit.snare(at(s), 0.5 + (s - 11) * 0.1);
            brass(c, at(11), STEP * 5);
          }
          return;

        case 'outro':
          if (bar.index === 0) {
            kit.crash(at(0), 0.45);
            funkDrums(at, true);
            groove(c, at);
          } else {
            kit.crash(at(0), 0.6);
            kit.kick(at(0));
            kit.snare(at(0), 0.8);
            slap(c.bass, at(0), STEP * 14, false);
            brass(c, at(0), STEP * 10, true);
          }
          return;
      }
    };
  },

  setupLead(ctx) {
    const wave = pulseWave(ctx, 0.15);
    const out = gainNode(ctx, 1.1, ctx.destination);
    const input = filter(ctx, 'highpass', 160);
    input.connect(out);
    const room = ctx.createDelay(0.5);
    room.delayTime.value = 0.07;
    out.connect(room);
    room.connect(gainNode(ctx, 0.15, room));
    room.connect(gainNode(ctx, 0.12, ctx.destination));

    return (midi, t, dur, poly) => {
      const peak = 0.32 / Math.sqrt(poly);
      // Filtro que se cierra rápido: el "cuac" del clavinet.
      const f = filter(ctx, 'lowpass', 5500, 4);
      f.frequency.setValueAtTime(5500, t);
      f.frequency.setTargetAtTime(1000, t, 0.05);
      f.connect(input);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.002);
      g.gain.setTargetAtTime(peak * 0.35, t + 0.002, 0.08);
      g.gain.setTargetAtTime(0, t + dur, 0.012);
      g.connect(f);

      const freq = mtof(midi);
      const pulse = ctx.createOscillator();
      pulse.setPeriodicWave(wave);
      pulse.frequency.value = freq;
      const saw = ctx.createOscillator();
      saw.type = 'sawtooth';
      saw.frequency.value = freq;
      saw.detune.value = 5;
      for (const o of [pulse, saw]) {
        o.connect(g);
        o.start(t);
        o.stop(t + dur + 0.1);
        release(o, f);
      }
    };
  },
});
