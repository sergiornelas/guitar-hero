import { defineSynthSong, gainNode, filter, type ChordBase, type LeadVoice, type Section } from '../audio/synth/core';
import { bell, choir, harpsichordLead, orchestraHit, reverb, strings, timpani, violin, violinLead } from '../audio/synth/orchestra';
import { bassNote, createRockRig, powerChord, rockLead } from '../audio/synth/rock';
import { m, rep, rest, scaleRun, section, voice, type BarData } from './compose';

// Canon en re mayor de Pachelbel (dominio público), completo: el bajo ostinato de ocho notas se
// repite todo el tiempo mientras encima las variaciones van acelerando (negras, corcheas,
// semicorcheas, el famoso pasaje con puntillo y las fusas). La primera parte es barroca y en canon
// de verdad: el violín 2 y la viola repiten, una y dos vueltas después, lo que tocó la línea
// principal. Luego entra la banda de rock (escalas en fusas y arpegios de barrido), un respiro de
// clavecín y coro, y un final con todo hasta la cadencia.
// Cada compás de 2/4 es un acorde (una negra del original): las semicorcheas de la grilla son las
// fusas del original.

const BPM = 168;
const BEATS = 2;
const STEP = 60 / BPM / 4;
const BAR = 4 * BEATS * STEP;

type ChordName = 'D' | 'A' | 'Bm' | 'F#m' | 'G' | 'D2';
type Style = 'count' | 'ground' | 'baroque' | 'baroque2' | 'rockA' | 'rockRuns' | 'harps' | 'choir' | 'finale' | 'cadence' | 'outro';

interface Chord extends ChordBase {
  /** Nota del bajo ostinato (violonchelo). */
  ground: number;
  /** Nota del bajo eléctrico. */
  rockBass: number;
  triad: readonly [number, number, number];
}

const chord = (ground: number, rockBass: number, triad: Chord['triad'], lead: Chord['lead']): Chord => ({ ground, rockBass, triad, lead });

const CHORDS: Record<ChordName, Chord> = {
  D: chord(50, 38, [62, 66, 69], [62, 66, 69, 74]),
  A: chord(45, 33, [61, 64, 69], [61, 64, 69, 73]),
  Bm: chord(47, 35, [62, 66, 71], [62, 66, 71, 74]),
  'F#m': chord(42, 30, [61, 66, 69], [61, 66, 69, 73]),
  G: chord(43, 31, [62, 67, 71], [62, 67, 71, 74]),
  /** El re grave de la segunda mitad del ostinato. */
  D2: chord(38, 38, [62, 66, 69], [62, 66, 69, 74]),
};

/** El ostinato: D A Bm F#m G D G A. */
const CYCLE: readonly ChordName[] = ['D', 'A', 'Bm', 'F#m', 'G', 'D2', 'G', 'A'];
const CYCLE_CHORDS = CYCLE.map((c) => CHORDS[c]);
/** Re mayor. */
const MAJOR = [2, 4, 6, 7, 9, 11, 1];

/** Una nota por acorde (negras del original). */
const Q = 'x-------';
/** Dos por acorde (corcheas). */
const H = 'x---x---';
/** Cuatro por acorde (semicorcheas). */
const E = 'x-x-x-x-';
/** Ocho por acorde (fusas). */
const S = 'xxxxxxxx';
/** Corchea y dos semicorcheas (el pasaje con puntillo). */
const LS = 'x---x-x-';

// ───────────────────────────── Las variaciones ─────────────────────────────

const GROUND = voice(rep([Q], 8), [50, 45, 47, 42, 43, 38, 43, 45]);
const VAR1 = voice(rep([Q], 8), [78, 76, 74, 73, 71, 69, 71, 73]);
const VAR2 = voice(rep([Q], 8), [74, 73, 71, 69, 67, 66, 67, 64]);
const VAR3 = voice(rep([H], 8), [62, 66, 69, 67, 66, 62, 66, 64, 62, 59, 62, 69, 67, 71, 69, 67]);
const VAR4 = voice([...rep([H], 7), 'x-----x-'], [66, 62, 64, 73, 74, 78, 81, 69, 71, 67, 69, 66, 62, 74, 74, 73]);
const VAR5_NOTES = [
  74, 73, 74, 62, 61, 69, 64, 66, 62, 74, 73, 71, 73, 78, 81, 83, 79, 78, 76, 79, 78, 76, 74, 73, 71, 69, 67, 66, 64, 67, 66, 64,
];
const VAR5 = voice(rep([E], 8), VAR5_NOTES);
const VAR6_NOTES = [
  62, 64, 66, 67, 69, 64, 69, 67, 66, 71, 69, 67, 69, 67, 66, 64, 62, 59, 71, 73, 74, 73, 71, 69, 67, 66, 64, 71, 69, 71, 69, 67,
];
const VAR6 = voice(rep([E], 8), VAR6_NOTES);
const FAMOUS_RHYTHM = [LS, LS, E, E, LS, LS, E, E];
const VAR7 = voice(
  FAMOUS_RHYTHM,
  [81, 78, 79, 81, 78, 79, 81, 69, 71, 73, 74, 76, 78, 79, 78, 74, 76, 78, 66, 67, 69, 71, 69, 67, 69, 66, 67, 69],
);
const VAR8 = voice(
  FAMOUS_RHYTHM,
  [67, 71, 69, 67, 66, 64, 66, 64, 62, 64, 66, 67, 69, 71, 67, 71, 69, 71, 73, 74, 69, 71, 73, 74, 76, 78, 79, 81],
);

/** Grados de la escala alrededor de `anchor` (0 = la nota misma, negativos hacia abajo). */
function figure(anchor: number, degrees: readonly number[]): number[] {
  const up = scaleRun(MAJOR, anchor, 10);
  const down = scaleRun(MAJOR, anchor, 10, true);
  return degrees.map((d) => (d >= 0 ? up[d] : down[-d]));
}
const DOWN = [0, -1, -2, -3, -4, -5, -6, -7];
const UP = [-7, -6, -5, -4, -3, -2, -1, 0];
const TURN = [0, -1, 0, 1, 0, -1, -2, -3];
const WAVE = [0, -2, -1, -3, -2, -4, -3, -5];

/** Escalas en fusas que bajan y suben alrededor de las notas de una variación. */
function runs(anchors: readonly number[], shapes: readonly (readonly number[])[]): BarData[] {
  return voice(
    rep([S], 8),
    anchors.flatMap((a, k) => figure(a, shapes[k])),
  );
}

/**
 * Arpegios del acorde de cada compás: cuatro notas del acorde desde `from`; `shapes` dice qué nota
 * toca cada paso, y esa nota es también el carril (la figura se ve tal cual en el mástil).
 */
function arpeggios(from: number, shapes: readonly (readonly number[])[], rhythm = S): BarData[] {
  return CYCLE_CHORDS.map((c, k) => {
    const pcs = c.triad.map((n) => n % 12);
    const tones: number[] = [];
    for (let n = from; tones.length < 4; n++) if (pcs.includes(n % 12)) tones.push(n);
    const shape = shapes[k % shapes.length];
    let i = 0;
    const lead = [...rhythm].map((ch) => (ch === 'x' ? String(shape[i++]) : ch)).join('');
    return m(
      lead,
      shape.map((t) => tones[t]),
    );
  });
}

/**
 * La melodía al doble de velocidad con una nota de paso entre cada par de notas: el grado de la
 * escala vecino en dirección a la siguiente nota (o el de arriba, si se repite).
 */
function withPassingNotes(notes: readonly number[]): number[] {
  return notes.flatMap((a, k) => {
    const b = notes[k + 1] ?? a;
    const dir = b < a ? -1 : 1;
    let pass = a + dir;
    while (!MAJOR.includes(((pass % 12) + 12) % 12)) pass += dir;
    return [a, pass];
  });
}

const ANCHORS_1 = [78, 76, 74, 73, 71, 69, 71, 73];
const ANCHORS_2 = [86, 85, 83, 81, 79, 78, 79, 76];

// ───────────────────────────── Secciones ─────────────────────────────

const cycle = (style: Style, bars: readonly BarData[], hopo = false) => section<ChordName, Style>(style, CYCLE, bars, hopo);

const COUNT: Section<ChordName, Style> = rest('count', 'D', 2, 8);

/** La versión rock del pasaje famoso: acordes en las notas largas y fusas al final de cada frase. */
const ROCK_FAMOUS = voice(
  ['c---x-x-', 'c---x-x-', E, S, 'c---x-x-', 'c---x-x-', E, S],
  [78, 79, 78, 79, 81, 69, 71, 73, ...scaleRun(MAJOR, 74, 8), 74, 76, 66, 67, 69, 71, 69, 67, ...scaleRun(MAJOR, 69, 8)],
);
const ROCK_FAMOUS_2 = voice(
  ['c---x-x-', 'c---x-x-', E, S, 'c---x-x-', 'c---x-x-', E, S],
  [71, 69, 66, 64, 66, 64, 62, 64, ...scaleRun(MAJOR, 66, 8), 71, 69, 73, 74, 69, 71, 73, 74, ...scaleRun(MAJOR, 76, 8)],
);

/** Una vuelta barroca: la línea principal y, en canon, las dos variaciones anteriores (violín 2 y viola). */
interface Part {
  sec: Section<ChordName, Style>;
  canon?: readonly (readonly BarData[])[];
}

const BAROQUE: readonly Part[] = [
  { sec: cycle('ground', GROUND) },
  { sec: cycle('baroque', VAR1) },
  { sec: cycle('baroque', VAR2), canon: [VAR1] },
  { sec: cycle('baroque', VAR3), canon: [VAR2, VAR1] },
  { sec: cycle('baroque', VAR4), canon: [VAR3, VAR2] },
  { sec: cycle('baroque2', VAR5, true), canon: [VAR4, VAR3] },
  { sec: cycle('baroque2', VAR6, true), canon: [VAR5, VAR4] },
  { sec: cycle('baroque2', VAR7, true), canon: [VAR6, VAR5] },
  { sec: cycle('baroque2', VAR8, true), canon: [VAR7, VAR6] },
];

const PARTS: readonly Part[] = [
  { sec: COUNT },
  ...BAROQUE,
  ...[
    // Entra la banda.
    cycle('rockRuns', voice(rep([S], 8), withPassingNotes(VAR5_NOTES)), true),
    cycle('rockRuns', runs(ANCHORS_1, [DOWN, TURN, DOWN, TURN, WAVE, UP, WAVE, UP]), true),
    cycle(
      'rockRuns',
      arpeggios(64, [
        [0, 1, 2, 3, 2, 1, 0, 1],
        [3, 2, 1, 0, 1, 2, 3, 2],
      ]),
      true,
    ),
    cycle('rockA', ROCK_FAMOUS, true),
    cycle('rockA', ROCK_FAMOUS_2, true),
    // Respiro: clavecín (bajo de Alberti y arpegios quebrados) y luego el coro.
    cycle('harps', [...arpeggios(57, [[0, 2, 1, 2]], E).slice(0, 4), ...arpeggios(62, [[0, 1, 2, 3, 2, 1, 2, 1]]).slice(4)], true),
    cycle('choir', [
      m('c-------'),
      m('e-------'),
      m('b-------'),
      m('d-------'),
      m('a-------'),
      m('e-------'),
      m('d-------'),
      m('f-------'),
    ]),
    // Final.
    cycle('finale', arpeggios(66, [[3, 0, 3, 1, 3, 2, 3, 1]]), true),
    cycle('finale', runs(ANCHORS_2, [DOWN, WAVE, DOWN, WAVE, TURN, DOWN, TURN, UP]), true),
    cycle(
      'finale',
      voice(
        rep([S], 8),
        VAR6_NOTES.flatMap((n) => [n, n]),
      ),
      true,
    ),
    cycle(
      'finale',
      voice(
        ['c', 'e', 'b', 'd', 'c', 'e', 'b', 'f'].map((ch) => `${ch}---xxxx`),
        ANCHORS_1.flatMap((a) => figure(a, [3, 2, 1, 0])),
      ),
      true,
    ),
    section<ChordName, Style>(
      'cadence',
      ['G', 'A', 'D', 'D'],
      [...voice([E, S], [71, 74, 79, 83, ...scaleRun(MAJOR, 69, 8)]), m('f-------'), m('........')],
      true,
    ),
    rest<ChordName, Style>('outro', 'D', 2, 8),
  ].map((sec): Part => ({ sec })),
];

const SECTIONS = PARTS.map((p) => p.sec);

/** Estilo de cada compás y lo que tocan en él las voces del canon. */
const BARS = PARTS.flatMap(({ sec, canon }) =>
  sec.lead.map((_, k) => ({
    style: sec.style,
    canon: canon?.map((l) => l[k]) ?? [],
  })),
);
const styleAt = (t: number): Style => BARS[Math.min(BARS.length - 1, Math.floor(t / BAR + 1e-6))].style;

/** Notas sueltas de un compás: [semicorchea, altura, duración en semicorcheas]. */
function notesOf(b: BarData): [number, number, number][] {
  const out: [number, number, number][] = [];
  let k = 0;
  for (let s = 0; s < b.lead.length; s++) {
    if (!'0123'.includes(b.lead[s])) continue;
    let len = 1;
    while (b.lead[s + len] === '-') len++;
    out.push([s, b.pitches[k++], len]);
  }
  return out;
}

export const canonPachelbel = defineSynthSong<ChordName, Style, Chord>({
  id: 'canon-pachelbel',
  title: 'Canon en Re',
  subtitle: `Pachelbel · arreglo sintético · ${BPM} BPM · extrema`,
  bpm: BPM,
  beatsPerBar: BEATS,
  chords: CHORDS,
  sections: SECTIONS,

  setupBacking(ctx) {
    const { master, kit, bass, open, mute } = createRockRig(ctx);
    const room = reverb(ctx, 2.8, 0.34, master);
    const bus = (level: number, send: number) => {
      const g = gainNode(ctx, level, master);
      g.connect(gainNode(ctx, send, room));
      return g;
    };
    const celloBus = filter(ctx, 'lowpass', 1800);
    celloBus.connect(bus(1.3, 0.6));
    const violinBus = bus(1, 0.65);
    const stringBus = bus(0.8, 0.7);
    const harpsichord = harpsichordLead(ctx, bus(1.8, 0.5));
    const choirBus = bus(0.55, 0.8);
    const bellBus = bus(0.7, 0.9);
    const hitBus = bus(0.5, 0.4);
    const timpBus = bus(0.9, 0.5);

    const cello = (c: Chord, at: (s: number) => number, vel = 0.75) => violin(ctx, celloBus, c.ground, at(0), BAR * 0.98, vel);
    /** Bajo continuo del clavecín: el acorde quebrado en corcheas. */
    const continuo = (c: Chord, at: (s: number) => number) => {
      const [a, b, d] = c.triad;
      [c.ground + 12, a, b, d].forEach((n, k) => harpsichord(n, at(k * 2), STEP * 2, 1));
    };
    const canonVoices = (lines: readonly BarData[], at: (s: number) => number) => {
      lines.forEach((b, v) => {
        for (const [s, n, len] of notesOf(b)) violin(ctx, violinBus, n - v * 12, at(s), len * STEP * 0.95, v === 0 ? 0.55 : 0.45);
      });
    };
    const rockBar = (c: Chord, at: (s: number) => number, runs: boolean, first: boolean) => {
      if (first) kit.crash(at(0), 0.55);
      if (runs) {
        for (let s = 0; s < 8; s++) kit.kick(at(s), s % 2 === 0 ? 0.8 : 0.55);
        for (let s = 0; s < 8; s += 2) {
          bassNote(ctx, bass, c.rockBass, at(s), STEP * 1.8);
          powerChord(ctx, mute, c.rockBass + 12, at(s), STEP, true);
        }
      } else {
        for (const s of [0, 3]) kit.kick(at(s), 0.9);
        for (let s = 0; s < 8; s += 2) bassNote(ctx, bass, c.rockBass, at(s), STEP * 1.8);
        powerChord(ctx, open, c.rockBass + 12, at(0), BAR * 0.95, false);
      }
      kit.snare(at(4), 0.85);
      for (let s = 0; s < 8; s += 2) kit.hat(at(s), 0.18);
    };

    return (barInfo, at) => {
      const c = barInfo.chord;
      const i = barInfo.index;
      const n = barInfo.number;
      const cycleStart = i === 0;
      switch (barInfo.style) {
        case 'count':
          for (const s of [0, 4]) kit.stick(at(s));
          return;

        case 'ground':
          continuo(c, at);
          if (i >= 4) strings(ctx, stringBus, c.triad, at(0), BAR, 0.25, 0.3);
          return;

        case 'baroque':
        case 'baroque2': {
          const full = barInfo.style === 'baroque2';
          cello(c, at);
          continuo(c, at);
          canonVoices(BARS[n].canon, at);
          strings(ctx, stringBus, c.triad, at(0), BAR, full ? 0.45 : 0.3, 0.2);
          if (full && cycleStart) timpani(ctx, timpBus, c.ground - 12, at(0), 0.6);
          // La última vuelta barroca crece hacia la entrada de la banda.
          if (BARS[n - i + 8]?.style !== 'rockRuns') return;
          choir(ctx, choirBus, c.triad, at(0), BAR, 0.3 + i * 0.06);
          if (i === 7) for (let s = 0; s < 8; s++) kit.snare(at(s), 0.2 + s * 0.08);
          return;
        }

        case 'rockA':
        case 'rockRuns':
        case 'finale': {
          const finale = barInfo.style === 'finale';
          rockBar(c, at, barInfo.style !== 'rockA', cycleStart || i === 4);
          // Las cuerdas siguen tocando el canon (primera y segunda variación) por encima de la banda.
          violin(ctx, violinBus, ANCHORS_1[i], at(0), BAR * 0.97, 0.45);
          violin(ctx, violinBus, VAR2[i].pitches[0], at(0), BAR * 0.97, 0.35);
          strings(ctx, stringBus, c.triad, at(0), BAR, 0.4, 0.1);
          if (finale) {
            choir(
              ctx,
              choirBus,
              c.triad.map((x) => x + 12),
              at(0),
              BAR,
              0.55,
            );
            if (cycleStart) {
              bell(ctx, bellBus, c.ground + 36, at(0));
              orchestraHit(
                ctx,
                hitBus,
                c.triad.map((x) => x + 12),
                at(0),
                STEP * 2,
              );
            }
          }
          return;
        }

        case 'harps':
          cello(c, at, 0.6);
          strings(ctx, stringBus, c.triad, at(0), BAR, 0.35, 0.3);
          violin(ctx, violinBus, ANCHORS_1[i], at(0), BAR * 0.97, 0.4);
          return;

        case 'choir':
          cello(c, at, 0.7);
          choir(
            ctx,
            choirBus,
            c.triad.map((x) => x + 12),
            at(0),
            BAR,
            0.7,
          );
          strings(ctx, stringBus, [c.ground + 12, ...c.triad], at(0), BAR, 0.6, 0.15);
          if (i % 4 === 0) bell(ctx, bellBus, c.ground + 36, at(0), 0.8);
          if (i === 7) {
            for (let s = 0; s < 8; s++) timpani(ctx, timpBus, 45, at(s), 0.3 + s * 0.08);
            for (let s = 4; s < 8; s++) kit.snare(at(s), 0.3 + s * 0.08);
          }
          return;

        case 'cadence':
          if (i < 2) {
            rockBar(c, at, true, i === 0);
            choir(
              ctx,
              choirBus,
              c.triad.map((x) => x + 12),
              at(0),
              BAR,
              0.6,
            );
            strings(ctx, stringBus, c.triad, at(0), BAR, 0.5, 0.1);
            if (i === 1) for (let s = 0; s < 8; s++) kit.snare(at(s), 0.4 + s * 0.07);
            return;
          }
          if (i > 2) return;
          // El acorde final: todos juntos y dejar sonar.
          kit.crash(at(0), 0.7);
          kit.kick(at(0));
          kit.snare(at(0), 0.9);
          bassNote(ctx, bass, c.rockBass, at(0), BAR * 2.2);
          powerChord(ctx, open, c.rockBass + 12, at(0), BAR * 2.2, false);
          orchestraHit(
            ctx,
            hitBus,
            c.triad.map((x) => x + 12),
            at(0),
            STEP * 4,
          );
          timpani(ctx, timpBus, 38, at(0), 1);
          choir(
            ctx,
            choirBus,
            [...c.triad, c.triad[0] + 12].map((x) => x + 12),
            at(0),
            BAR * 3,
            0.8,
          );
          strings(ctx, stringBus, [c.ground, c.ground + 12, ...c.triad, c.triad[2] + 12], at(0), BAR * 3, 1, 0.05);
          bell(ctx, bellBus, 86, at(0), 1);
          bell(ctx, bellBus, 74, at(0), 0.8);
          return;

        case 'outro':
          return;
      }
    };
  },

  setupLead(ctx) {
    const out = gainNode(ctx, 1, ctx.destination);
    const room = reverb(ctx, 2.6, 0.3, out);
    const withRoom = (level: number, send: number) => {
      const g = gainNode(ctx, level, out);
      g.connect(gainNode(ctx, send, room));
      return g;
    };
    const violinVoice = violinLead(ctx, withRoom(1.35, 0.6));
    const harpsichord = harpsichordLead(ctx, withRoom(2.2, 0.6));
    const stringBus = withRoom(1.4, 0.7);
    const sustained: LeadVoice = (midi, t, dur, poly) => strings(ctx, stringBus, [midi, midi + 12], t, dur, 0.9 / Math.sqrt(poly), 0.08);
    const distorted = rockLead(ctx, STEP * 3);

    return (midi, t, dur, poly) => {
      switch (styleAt(t)) {
        case 'ground':
        case 'baroque':
        case 'baroque2':
          return violinVoice(midi, t, dur, poly);
        case 'harps':
          return harpsichord(midi, t, dur, poly);
        case 'choir':
          return sustained(midi, t, dur, poly);
        default:
          return distorted(midi, t, dur, poly);
      }
    };
  },
});
