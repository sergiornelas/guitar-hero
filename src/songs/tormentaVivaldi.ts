import { defineSynthSong, gainNode, type ChordBase, type Section } from '../audio/synth/core';
import {
  choir,
  harpsichordLead,
  orchestraHit,
  rain,
  reverb,
  spiccato,
  strings,
  thunder,
  timpani,
  violinLead,
} from '../audio/synth/orchestra';
import { bassNote, createRockRig, powerChord, rockLead } from '../audio/synth/rock';

// "La tormenta" del Verano de Vivaldi (Las cuatro estaciones, dominio público), arreglo sintético
// en sol menor y 3/4. Empieza como el segundo movimiento —violín solo bajo la lluvia, cortado por
// truenos— y estalla en el Presto: trémolos de toda la orquesta, escalas en cascada y acordes
// martillados (guitarra distorsionada con cuerdas, timbales y truenos), un solo de violín cruzando
// cuerdas, un segundo ritornello en re menor, un solo de clavecín y el ritornello final con coro.

const BPM = 172;
const BEATS = 3;
const STEP = 60 / BPM / 4;
const BAR = BEATS * 4 * STEP;

type ChordName = 'Gm' | 'Cm' | 'D7' | 'Eb' | 'Bb' | 'F' | 'Dm' | 'A7' | 'Adim';
type Style =
  | 'count'
  | 'adagio'
  | 'thunder'
  | 'strike'
  | 'rit'
  | 'violin'
  | 'harpsichord'
  | 'ritFinal'
  | 'coda'
  | 'outro';

interface Chord extends ChordBase {
  bass: number;
  /** Tríada de grave a agudo (arpegios del solo, colchones y golpes de orquesta). */
  triad: readonly [number, number, number];
}

const CHORDS: Record<ChordName, Chord> = {
  Gm: { bass: 43, triad: [55, 58, 62], lead: [62, 67, 70, 74] },
  Cm: { bass: 36, triad: [55, 60, 63], lead: [60, 63, 67, 72] },
  D7: { bass: 38, triad: [54, 57, 62], lead: [62, 66, 69, 72] },
  Eb: { bass: 39, triad: [55, 58, 63], lead: [58, 63, 67, 70] },
  Bb: { bass: 34, triad: [53, 58, 62], lead: [58, 62, 65, 70] },
  F: { bass: 41, triad: [53, 57, 60], lead: [57, 60, 65, 69] },
  Dm: { bass: 38, triad: [57, 62, 65], lead: [62, 65, 69, 74] },
  A7: { bass: 33, triad: [57, 61, 64], lead: [57, 61, 64, 67] },
  Adim: { bass: 45, triad: [57, 60, 63], lead: [57, 60, 63, 69] },
};

// Escalas (clases de altura) para las corridas.
/** Sol menor natural. */
const GN = [7, 9, 10, 0, 2, 3, 5];
/** Sol menor armónica (con fa sostenido). */
const GH = [7, 9, 10, 0, 2, 3, 6];
/** Sol menor melódica, subiendo. */
const GM = [7, 9, 10, 0, 2, 4, 6];
/** Re menor natural y armónica. */
const DN = [2, 4, 5, 7, 9, 10, 0];
const DH = [2, 4, 5, 7, 9, 10, 1];

// ───────────────────────────── Escritura de compases ─────────────────────────────

/** Qué figura toca la guitarra en el compás: el acompañamiento la sigue. */
type Kind = 'melody' | 'tremolo' | 'run' | 'hammer' | 'hold' | 'arpeggio';

interface BarData {
  lead: string;
  pitches: number[];
  kind: Kind;
}

/** [posición, carril o acorde, altura MIDI (notas sueltas), duración en semicorcheas]. */
type Ev = readonly [number, string, number?, number?];

function bar(kind: Kind, events: readonly Ev[]): BarData {
  const chars: string[] = Array<string>(BEATS * 4).fill('.');
  const pitches: number[] = [];
  for (const [pos, lane, midi, len = 1] of [...events].sort((a, b) => a[0] - b[0])) {
    chars[pos] = lane;
    for (let k = 1; k < len; k++) chars[pos + k] = '-';
    if ('0123'.includes(lane)) {
      if (midi === undefined) throw new Error(`Nota sin altura en la posición ${pos}`);
      pitches.push(midi);
    }
  }
  return { lead: chars.join(''), pitches, kind };
}

/** Notas de una escala desde `from` hacia abajo (o arriba). */
function scale(pcs: readonly number[], from: number, count: number, up = false): number[] {
  const out: number[] = [];
  for (let m = from; out.length < count; m += up ? 1 : -1) if (pcs.includes(((m % 12) + 12) % 12)) out.push(m);
  return out;
}

/** Trémolo de la orquesta: cada tiempo alterna dos notas del acorde (carriles `pairs`, p. ej. '03'). */
function tremolo(c: Chord, pairs: readonly string[]): BarData {
  const ev: Ev[] = [];
  pairs.forEach((p, b) => {
    for (let k = 0; k < 4; k++) {
      const lane = p[k % 2];
      ev.push([b * 4 + k, lane, c.lead[Number(lane)]]);
    }
  });
  return bar('tremolo', ev);
}
const TREM_A = ['03', '13', '02'];
const TREM_B = ['23', '03', '12'];
const TREM_C = ['13', '02', '13'];

/** Cascada barroca: grupos de tres notas que bajan por grados (carriles 3-2-1 / 2-1-0). */
function cascadeDown(top: number, pcs: readonly number[]): BarData {
  const s = scale(pcs, top, 6);
  const ev: Ev[] = [];
  for (let g = 0; g < 4; g++) {
    const lanes = g % 2 === 0 ? '321' : '210';
    for (let k = 0; k < 3; k++) ev.push([g * 3 + k, lanes[k], s[g + k]]);
  }
  return bar('run', ev);
}

/** La misma cascada, subiendo (carriles 0-1-2 / 1-2-3). */
function cascadeUp(bottom: number, pcs: readonly number[]): BarData {
  const s = scale(pcs, bottom, 6, true);
  const ev: Ev[] = [];
  for (let g = 0; g < 4; g++) {
    const lanes = g % 2 === 0 ? '012' : '123';
    for (let k = 0; k < 3; k++) ev.push([g * 3 + k, lanes[k], s[g + k]]);
  }
  return bar('run', ev);
}

/** Escala que baja en terceras quebradas, cuatro notas por tiempo. */
function zigzag(top: number, pcs: readonly number[]): BarData {
  const s = scale(pcs, top, 8);
  const ev: Ev[] = [];
  for (let b = 0; b < BEATS; b++) {
    [s[2 * b], s[2 * b + 2], s[2 * b + 1], s[2 * b + 3]].forEach((m, k) => ev.push([b * 4 + k, '3120'[k], m]));
  }
  return bar('run', ev);
}

/** Figuras de cruce de cuerdas del violín: grados del acorde (0 fund., 1 tercera, 2 quinta, 3 octava) y carriles. */
const FIGS = {
  up: [[0, 2, 1, 3], '0213'],
  pedal: [[0, 3, 1, 3], '0313'],
  high: [[1, 3, 2, 3], '1323'],
  down: [[3, 1, 2, 0], '3120'],
  leap: [[2, 0, 3, 1], '2031'],
} as const;
type Fig = keyof typeof FIGS;
const ARP_A: readonly Fig[] = ['up', 'up', 'pedal'];
const ARP_A2: readonly Fig[] = ['pedal', 'leap', 'up'];
const ARP_B: readonly Fig[] = ['leap', 'down', 'high'];

function arpeggio(c: Chord, figs: readonly Fig[]): BarData {
  const [t0, t1, t2] = c.triad;
  const deg = [t0, t1, t2, t0 + 12].map((m) => m + 12);
  const ev: Ev[] = [];
  figs.forEach((name, b) => {
    const [degrees, lanes] = FIGS[name];
    degrees.forEach((d, k) => ev.push([b * 4 + k, lanes[k], deg[d]]));
  });
  return bar('arpeggio', ev);
}

/** Acordes martillados en corcheas. */
const hammer = (pattern: string): BarData => bar('hammer', [...pattern].flatMap((ch, k): Ev[] => (ch === '.' ? [] : [[k, ch]])));
const H1 = hammer('f.c.a.e.d.b.');
const H2 = hammer('b.e.d.a.c.f.');

const hold = (chord: string): BarData => bar('hold', [[0, chord, undefined, 6]]);

const melody = (notes: readonly Ev[]): BarData => bar('melody', notes);

function section(style: Style, chords: readonly ChordName[], bars: readonly BarData[], hopo = true): Section<ChordName, Style> & { kinds: Kind[] } {
  return {
    style,
    chords,
    hopo,
    lead: bars.map((b) => b.lead),
    pitches: bars.map((b) => b.pitches),
    kinds: bars.map((b) => b.kind),
  };
}

// ───────────────────────────── Secciones ─────────────────────────────

const COUNT = section('count', ['Gm'], [bar('melody', [])], false);

/** Segundo movimiento: el violín canta bajo la lluvia… */
const ADAGIO_A = section(
  'adagio',
  ['Gm', 'Cm', 'D7', 'Gm'],
  [
    melody([[0, '3', 74, 6], [6, '2', 72, 3], [9, '1', 70, 3]]),
    melody([[0, '3', 75, 6], [6, '1', 72, 3], [9, '2', 74, 3]]),
    melody([[0, '1', 69, 6], [6, '0', 66, 3], [9, '1', 69, 3]]),
    melody([[0, '0', 67, 12]]),
  ],
  false,
);

/** …y el trueno lo interrumpe. */
const THUNDER_A = section('thunder', ['Gm', 'Gm'], [tremolo(CHORDS.Gm, TREM_B), cascadeDown(79, GN)]);

const ADAGIO_B = section(
  'adagio',
  ['Cm', 'D7', 'Gm'],
  [
    melody([[0, '1', 72, 6], [6, '3', 75, 3], [9, '2', 74, 3]]),
    melody([[0, '0', 66, 4], [4, '1', 69, 4], [8, '2', 72, 4]]),
    melody([[0, '1', 70, 6], [6, '0', 69, 6]]),
  ],
  false,
);

const THUNDER_B = section('thunder', ['D7', 'Gm'], [tremolo(CHORDS.D7, TREM_B), cascadeUp(67, GM)]);

/** El rayo: entra el Presto. */
const STRIKE = section('strike', ['Gm'], [hold('f')], false);

/** Ritornello del Presto en sol menor. */
const RIT_BARS: { chords: ChordName[]; bars: BarData[] } = {
  chords: ['Gm', 'Gm', 'Gm', 'Gm', 'Cm', 'Cm', 'D7', 'D7', 'Gm', 'Gm', 'Eb', 'Cm', 'D7', 'Gm', 'D7', 'Gm'],
  bars: [
    tremolo(CHORDS.Gm, TREM_A),
    cascadeDown(79, GN),
    tremolo(CHORDS.Gm, TREM_C),
    H1,
    tremolo(CHORDS.Cm, TREM_A),
    cascadeDown(84, GN),
    tremolo(CHORDS.D7, TREM_C),
    cascadeUp(62, GH),
    H2,
    tremolo(CHORDS.Gm, TREM_B),
    cascadeDown(82, GN),
    tremolo(CHORDS.Cm, TREM_C),
    H1,
    zigzag(86, GN),
    tremolo(CHORDS.D7, TREM_C),
    hold('f'),
  ],
};
const RIT = section('rit', RIT_BARS.chords, RIT_BARS.bars);

/** Solo de violín: arpegios cruzando cuerdas por el círculo de quintas. */
const VIOLIN = section(
  'violin',
  ['Gm', 'Gm', 'Cm', 'Cm', 'F', 'F', 'Bb', 'Bb', 'Eb', 'Eb', 'Adim', 'Adim', 'D7', 'D7', 'D7', 'Gm'],
  [
    arpeggio(CHORDS.Gm, ARP_A),
    arpeggio(CHORDS.Gm, ARP_B),
    arpeggio(CHORDS.Cm, ARP_A),
    arpeggio(CHORDS.Cm, ARP_B),
    arpeggio(CHORDS.F, ARP_A),
    arpeggio(CHORDS.F, ARP_B),
    arpeggio(CHORDS.Bb, ARP_A),
    arpeggio(CHORDS.Bb, ARP_B),
    arpeggio(CHORDS.Eb, ARP_A2),
    arpeggio(CHORDS.Eb, ARP_B),
    arpeggio(CHORDS.Adim, ARP_A2),
    arpeggio(CHORDS.Adim, ARP_B),
    arpeggio(CHORDS.D7, ARP_A2),
    arpeggio(CHORDS.D7, ARP_B),
    cascadeUp(62, GH),
    H1,
  ],
);

/** Segundo ritornello, en re menor. */
const RIT_D = section(
  'rit',
  ['Dm', 'Dm', 'A7', 'Dm', 'Gm', 'Gm', 'A7', 'A7', 'Dm', 'Bb', 'A7', 'Dm'],
  [
    tremolo(CHORDS.Dm, TREM_A),
    cascadeDown(86, DN),
    tremolo(CHORDS.A7, TREM_C),
    H1,
    tremolo(CHORDS.Gm, TREM_A),
    cascadeDown(82, DN),
    tremolo(CHORDS.A7, TREM_C),
    cascadeUp(69, DH),
    H2,
    tremolo(CHORDS.Bb, TREM_B),
    cascadeDown(81, DH),
    hold('f'),
  ],
);

/** Solo de clavecín: escalas, arpegios y golpes. */
const HARPSICHORD = section(
  'harpsichord',
  ['Bb', 'F', 'Gm', 'Dm', 'Eb', 'Bb', 'Cm', 'D7', 'Gm', 'Cm', 'D7', 'D7'],
  [
    zigzag(82, GN),
    arpeggio(CHORDS.F, ARP_B),
    arpeggio(CHORDS.Gm, ARP_A),
    arpeggio(CHORDS.Dm, ARP_B),
    cascadeUp(63, GN),
    H2,
    zigzag(84, GN),
    arpeggio(CHORDS.D7, ARP_B),
    arpeggio(CHORDS.Gm, ARP_A),
    arpeggio(CHORDS.Cm, ARP_B),
    cascadeUp(62, GH),
    hold('e'),
  ],
);

/** Ritornello final, con coro y truenos. */
const RIT_FINAL = section('ritFinal', RIT_BARS.chords, RIT_BARS.bars);

const CODA = section('coda', ['Gm', 'Gm', 'D7', 'Gm'], [cascadeDown(86, GN), zigzag(84, GN), tremolo(CHORDS.D7, TREM_C), hammer('c.e.d.b.a...')]);

const OUTRO = section('outro', ['Gm', 'Gm'], [bar('hold', [[0, 'f', undefined, 12]]), bar('melody', [])], false);

const SECTIONS = [COUNT, ADAGIO_A, THUNDER_A, ADAGIO_B, THUNDER_B, STRIKE, RIT, VIOLIN, RIT_D, HARPSICHORD, RIT_FINAL, CODA, OUTRO];

/** Estilo y figura de cada compás de la canción (para el acompañamiento y la guitarra). */
const BAR_STYLES = SECTIONS.flatMap((s) => s.lead.map(() => s.style));
const BAR_KINDS = SECTIONS.flatMap((s) => s.kinds);
const styleAt = (t: number): Style => BAR_STYLES[Math.min(BAR_STYLES.length - 1, Math.floor(t / BAR + 1e-6))];

export const tormentaVivaldi = defineSynthSong<ChordName, Style, Chord>({
  id: 'tormenta-vivaldi',
  title: 'La Tormenta',
  subtitle: `Vivaldi · El Verano · arreglo sintético · ${BPM} BPM · extrema`,
  bpm: BPM,
  beatsPerBar: BEATS,
  chords: CHORDS,
  sections: SECTIONS,

  setupBacking(ctx) {
    const { master, kit, bass, open, mute } = createRockRig(ctx);
    const room = reverb(ctx, 2.4, 0.3, master);
    const bus = (level: number, send: number) => {
      const g = gainNode(ctx, level, master);
      g.connect(gainNode(ctx, send, room));
      return g;
    };
    const stringBus = bus(0.9, 0.6);
    const choirBus = bus(0.55, 0.8);
    const hitBus = bus(0.55, 0.4);
    const timpBus = bus(0.8, 0.5);
    const skyBus = bus(0.9, 0.5);
    const continuo = harpsichordLead(ctx, bus(1.1, 0.4));

    const up = (c: Chord, n: number) => c.triad.map((m) => m + n);
    const timpNote = (c: Chord) => (c.bass < 40 ? c.bass + 12 : c.bass);
    /** Acorde del clavecín de continuo. */
    const continuoChord = (c: Chord, t: number, dur: number) => {
      for (const m of up(c, 12)) continuo(m, t, dur, 3);
    };

    /** Tutti del ritornello: el acompañamiento sigue la figura de la guitarra. */
    const tutti = (c: Chord, kind: Kind, at: (s: number) => number, index: number, big: boolean) => {
      if (index % 2 === 0) kit.crash(at(0), 0.45);
      timpani(ctx, timpBus, timpNote(c), at(0), big ? 1 : 0.8);
      switch (kind) {
        case 'tremolo':
          for (let s = 0; s < 12; s++) {
            kit.kick(at(s), s % 2 === 0 ? 0.75 : 0.55);
            spiccato(ctx, stringBus, up(c, 12), at(s), STEP, s % 4 === 0 ? 0.9 : 0.6);
            powerChord(ctx, mute, c.bass + 12, at(s), STEP, true);
          }
          for (let s = 0; s < 12; s += 2) bassNote(ctx, bass, c.bass, at(s), STEP * 1.8);
          kit.snare(at(4), 0.85);
          kit.snare(at(8), 0.6);
          return;
        case 'run':
          for (let s = 0; s < 12; s++) kit.kick(at(s), s % 2 === 0 ? 0.7 : 0.5);
          for (let s = 0; s < 12; s += 2) {
            kit.hat(at(s), 0.15);
            bassNote(ctx, bass, c.bass, at(s), STEP * 1.8);
          }
          kit.snare(at(4), 0.85);
          kit.snare(at(8), 0.6);
          strings(ctx, stringBus, up(c, 12), at(0), BAR, 0.8, 0.08);
          powerChord(ctx, open, c.bass + 12, at(0), BAR, false);
          continuoChord(c, at(0), STEP * 3);
          return;
        case 'hammer':
          for (let s = 0; s < 12; s += 2) {
            kit.kick(at(s));
            if (s % 4 === 2) kit.snare(at(s), 0.8);
            bassNote(ctx, bass, c.bass, at(s), STEP * 1.5);
            powerChord(ctx, open, c.bass + 12, at(s), STEP * 1.5, false);
            orchestraHit(ctx, hitBus, up(c, 12), at(s), STEP * 1.3);
          }
          return;
        case 'hold':
          kit.crash(at(0), 0.6);
          kit.kick(at(0));
          kit.snare(at(0), 0.9);
          bassNote(ctx, bass, c.bass, at(0), STEP * 6);
          powerChord(ctx, open, c.bass + 12, at(0), STEP * 6, false);
          orchestraHit(ctx, hitBus, up(c, 12), at(0), STEP * 3);
          strings(ctx, stringBus, up(c, 12), at(0), STEP * 6, 0.9, 0.05);
          // Redoble y timbales hacia lo que sigue.
          for (let s = 6; s < 12; s++) {
            kit.snare(at(s), 0.35 + (s - 6) * 0.1);
            timpani(ctx, timpBus, timpNote(c), at(s), 0.4 + (s - 6) * 0.08);
          }
          return;
        default:
          return;
      }
    };

    return (barInfo, at) => {
      const c = barInfo.chord;
      const i = barInfo.index;
      const kind = BAR_KINDS[barInfo.number];

      switch (barInfo.style) {
        case 'count':
          for (const s of [0, 4, 8]) kit.stick(at(s));
          rain(ctx, skyBus, at(0), BAR, 0.6);
          return;

        case 'adagio':
          // Lluvia, cuerdas en pianissimo con su ritmo con puntillo y un trueno a lo lejos.
          rain(ctx, skyBus, at(0), BAR, 1);
          strings(ctx, stringBus, [c.bass + 12, ...c.triad], at(0), BAR, 0.5, 0.4);
          for (const s of [0, 3, 4, 7, 8, 11]) spiccato(ctx, stringBus, up(c, 12), at(s), STEP * 0.8, 0.22);
          if (i === 2) thunder(ctx, skyBus, at(0), 0.35, 3);
          return;

        case 'thunder':
          rain(ctx, skyBus, at(0), BAR, 1);
          if (i === 0) thunder(ctx, skyBus, at(0), 1, 2.5);
          tutti(c, kind, at, 0, false);
          return;

        case 'strike':
          thunder(ctx, skyBus, at(0), 1.3, 4);
          choir(ctx, choirBus, up(c, 12), at(0), STEP * 6, 0.8);
          tutti(c, 'hold', at, 0, true);
          return;

        case 'rit':
        case 'ritFinal':
        case 'coda': {
          const big = barInfo.style !== 'rit';
          tutti(c, kind, at, i, big);
          if (big) {
            if (kind !== 'hold') choir(ctx, choirBus, up(c, 12), at(0), BAR, 0.6);
            if (i % 8 === 0) thunder(ctx, skyBus, at(0), 0.9, 3);
          }
          return;
        }

        case 'violin':
          // Solo: cuerdas suaves, continuo en cada tiempo y bajo en pizzicato.
          if (kind === 'hammer') {
            tutti(c, 'hammer', at, i, false);
            return;
          }
          if (i % 4 === 0) kit.crash(at(0), 0.3);
          kit.kick(at(0), 0.8);
          for (const s of [4, 8]) kit.stick(at(s));
          for (let s = 0; s < 12; s += 2) kit.hat(at(s), 0.12);
          strings(ctx, stringBus, c.triad, at(0), BAR, 0.45, 0.2);
          for (const s of [0, 4, 8]) {
            continuoChord(c, at(s), STEP * 2);
            bassNote(ctx, bass, c.bass + (s === 4 ? 12 : 0), at(s), STEP * 1.2);
          }
          return;

        case 'harpsichord':
          if (kind === 'hammer' || kind === 'hold') {
            tutti(c, kind, at, i, false);
            return;
          }
          if (i % 4 === 0) kit.crash(at(0), 0.4);
          for (const s of [0, 6]) kit.kick(at(s));
          for (const s of [4, 8]) kit.snare(at(s), 0.75);
          for (let s = 0; s < 12; s += 2) {
            kit.hat(at(s), 0.15);
            bassNote(ctx, bass, c.bass, at(s), STEP * 1.8);
          }
          strings(ctx, stringBus, up(c, 12), at(0), BAR, 0.55, 0.15);
          choir(ctx, choirBus, c.triad, at(0), BAR, 0.4);
          powerChord(ctx, open, c.bass + 12, at(0), BAR, false);
          return;

        case 'outro':
          if (i > 0) return;
          thunder(ctx, skyBus, at(0), 1.4, 5);
          kit.crash(at(0), 0.65);
          kit.kick(at(0));
          kit.snare(at(0), 0.9);
          timpani(ctx, timpBus, timpNote(c), at(0), 1.2);
          bassNote(ctx, bass, c.bass, at(0), BAR * 1.8);
          powerChord(ctx, open, c.bass + 12, at(0), BAR * 1.8, false);
          orchestraHit(ctx, hitBus, up(c, 12), at(0), STEP * 4);
          strings(ctx, stringBus, [c.bass + 12, ...up(c, 12)], at(0), BAR * 1.8, 1, 0.05);
          choir(ctx, choirBus, up(c, 12), at(0), BAR * 1.8, 0.8);
          return;
      }
    };
  },

  setupLead(ctx) {
    const out = gainNode(ctx, 1, ctx.destination);
    const room = reverb(ctx, 2.2, 0.3, out);
    const withRoom = (level: number, send: number) => {
      const g = gainNode(ctx, level, out);
      g.connect(gainNode(ctx, send, room));
      return g;
    };
    const violin = violinLead(ctx, withRoom(1.3, 0.5));
    const harpsichord = harpsichordLead(ctx, withRoom(2.2, 0.5));
    const distorted = rockLead(ctx, STEP * 3);

    return (midi, t, dur, poly) => {
      switch (styleAt(t)) {
        case 'adagio':
        case 'violin':
          return violin(midi, t, dur, poly);
        case 'harpsichord':
          return harpsichord(midi, t, dur, poly);
        default:
          return distorted(midi, t, dur, poly);
      }
    };
  },
});
