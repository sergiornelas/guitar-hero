import { defineSynthSong, gainNode, type ChordBase, type Section } from '../audio/synth/core';
import {
  bell,
  choir,
  cleanGuitarLead,
  harpsichordLead,
  orchestraHit,
  pianoLead,
  pianoNote,
  reverb,
  strings,
  violin,
} from '../audio/synth/orchestra';
import { bassNote, createRockRig, powerChord, rockLead } from '../audio/synth/rock';

// Sonata "Claro de Luna" de Beethoven (dominio público), arreglo sintético en do sostenido menor:
// el arpegio en tresillos del primer movimiento (piano solo y luego balada con banda), el Presto
// agitato en metal (arpegios que suben y dos acordes secos, un segundo tema con bajo de Alberti
// en clavecín, escalas en terceras y golpes de orquesta) y un final con coro y campanas.
// La guitarra principal cambia de instrumento con cada parte.

const BPM = 160;
const STEP = 60 / BPM / 4;
const BAR = 16 * STEP;

type ChordName =
  | 'C#m'
  | 'C#m/B'
  | 'A'
  | 'D/F#'
  | 'G#7'
  | 'D'
  | 'F#m'
  | 'G#m'
  | 'D#7'
  | 'A|D/F#'
  | 'G#7|C#m'
  | 'F#m|B7'
  | 'E|G#7';
type Style = 'count' | 'adagio' | 'ballad' | 'prestoA' | 'prestoB' | 'prestoC' | 'reprise' | 'finale' | 'outro';

interface Chord extends ChordBase {
  bass: number;
  /** Tríada de grave a agudo: arpegios, colchones y golpes de orquesta. */
  triad: readonly [number, number, number];
  /** Acorde de la segunda mitad del compás, cuando cambia a medio compás. */
  then?: Chord;
}

const chord = (bass: number, triad: Chord['triad'], lead: Chord['lead']): Chord => ({ bass, triad, lead });

const CSM = chord(37, [56, 61, 64], [61, 64, 68, 73]);
const A_MAJ = chord(33, [57, 61, 64], [57, 61, 64, 69]);
const D_F = chord(42, [57, 62, 66], [62, 66, 69, 74]);
const GS7 = chord(44, [56, 60, 63], [60, 63, 66, 68]);
const FSM = chord(42, [57, 61, 66], [61, 66, 69, 73]);
const B7 = chord(35, [59, 63, 66], [59, 63, 66, 69]);
const E_MAJ = chord(40, [56, 59, 64], [59, 64, 68, 71]);

const CHORDS: Record<ChordName, Chord> = {
  'C#m': CSM,
  'C#m/B': { ...CSM, bass: 35 },
  A: A_MAJ,
  'D/F#': D_F,
  'G#7': GS7,
  /** Sexta napolitana. */
  D: chord(38, [57, 62, 66], [62, 66, 69, 74]),
  'F#m': FSM,
  'G#m': chord(44, [56, 59, 63], [59, 63, 68, 71]),
  'D#7': chord(39, [58, 63, 67], [58, 63, 67, 73]),
  'A|D/F#': { ...A_MAJ, then: D_F },
  'G#7|C#m': { ...GS7, then: { ...CSM, bass: 44 } },
  'F#m|B7': { ...FSM, then: B7 },
  'E|G#7': { ...E_MAJ, then: GS7 },
};

// ───────────────────────────── Escritura de compases ─────────────────────────────

/** [posición, carril o acorde, altura MIDI (notas sueltas), duración en pasos]. */
type Ev = readonly [number, string, number?, number?];

interface BarData {
  lead: string;
  pitches: number[];
}

function bar(grid: 12 | 16, events: readonly Ev[]): BarData {
  const chars: string[] = Array<string>(grid).fill('.');
  const pitches: number[] = [];
  for (const [pos, lane, midi, len = 1] of [...events].sort((a, b) => a[0] - b[0])) {
    chars[pos] = lane;
    for (let k = 1; k < len; k++) chars[pos + k] = '-';
    if ('0123'.includes(lane)) {
      if (midi === undefined) throw new Error(`Nota sin altura en la posición ${pos}`);
      pitches.push(midi);
    }
  }
  return { lead: chars.join(''), pitches };
}

/** [carril, altura] (o [acorde]) colocados uno tras otro cada `every` pasos. */
type Cell = readonly [string, number?];

function seq(grid: 12 | 16, every: number, cells: readonly Cell[]): BarData {
  return bar(
    grid,
    cells.map(([lane, midi], k) => [k * every, lane, midi]),
  );
}

const rep = <T>(cells: readonly T[], times: number): T[] => Array.from({ length: times }, () => cells).flat();

function section(style: Style, chords: readonly ChordName[], bars: readonly BarData[], hopo = false): Section<ChordName, Style> {
  return { style, chords, hopo, lead: bars.map((b) => b.lead), pitches: bars.map((b) => b.pitches) };
}

/** Notas de la tríada desde `from` hacia arriba (o hacia abajo). */
function chordTones(triad: readonly number[], from: number, count: number, down = false): number[] {
  const pcs = triad.map((n) => n % 12);
  const out: number[] = [];
  for (let m = from; out.length < count; m += down ? -1 : 1) if (pcs.includes(m % 12)) out.push(m);
  return out;
}

/**
 * El gesto del Presto: tras un silencio, 9 semicorcheas que suben (o bajan) por la tríada —cada
 * carril es una nota del acorde y la última octava se corre un carril— y dos acordes secos.
 * `hold`: en vez de los dos acordes, uno largo.
 */
function presto(c: Chord, stabs: readonly [string, string] | 'hold', down = false): BarData {
  const notes = down ? chordTones(c.triad, 81, 9, true) : chordTones(c.triad, 49, 9);
  const ev: Ev[] = notes.map((m, k) => [1 + k, String(down ? (k < 6 ? 3 : 2) - (k % 3) : (k % 3) + (k < 6 ? 0 : 1)), m]);
  if (stabs === 'hold') ev.push([10, 'f', undefined, 6]);
  else ev.push([10, stabs[0]], [12, stabs[1]]);
  return bar(16, ev);
}

/** Bajo de Alberti (grave, agudo, medio, agudo) por tiempo, con la inversión y los carriles de cada tiempo. */
function alberti(c: Chord, beats: readonly (readonly [0 | 1 | 2, string])[], tail?: Ev): BarData {
  const [t0, t1, t2] = c.triad;
  const inv = [
    [t0, t1, t2],
    [t1, t2, t0 + 12],
    [t2, t0 + 12, t1 + 12],
  ];
  const ev: Ev[] = [];
  beats.forEach(([v, lanes], b) => {
    const [lo, mid, hi] = inv[v];
    [lo, hi, mid, hi].forEach((m, k) => ev.push([b * 4 + k, lanes[k], m]));
  });
  if (tail) ev.push(tail);
  return bar(16, ev);
}

const ALBERTI_A = [
  [0, '0212'],
  [1, '1323'],
  [0, '0212'],
  [1, '1323'],
] as const;
const ALBERTI_B = [
  [1, '1323'],
  [0, '0212'],
  [1, '1323'],
  [2, '0313'],
] as const;

/** Do sostenido menor armónica. */
const SCALE = [1, 3, 4, 6, 8, 9, 0];

/** Escala que baja en terceras quebradas: cada tiempo baja una tercera, sube un paso y vuelve a bajar. */
function thirdsDown(top: number): BarData {
  const s: number[] = [];
  for (let m = top; s.length < 10; m--) if (SCALE.includes(m % 12)) s.push(m);
  const ev: Ev[] = [];
  for (let b = 0; b < 4; b++) {
    const notes = [s[2 * b], s[2 * b + 2], s[2 * b + 1], s[2 * b + 3]];
    notes.forEach((m, k) => ev.push([b * 4 + k, '3120'[k], m]));
  }
  return bar(16, ev);
}

/** Golpes de acorde a contratiempo (sforzandi). */
const SFORZANDI = bar(16, [
  [0, 'a'],
  [3, 'd'],
  [5, 'e'],
  [8, 'b'],
  [10, 'f'],
  [13, 'c'],
  [15, 'e'],
]);
const SFORZANDI_STEPS = [0, 3, 5, 8, 10, 13, 15];

// Alturas usadas en los arpegios del primer movimiento.
const GS3 = 56;
const A3 = 57;
const B3 = 59;
const BS3 = 60;
const CS4 = 61;
const D4 = 62;
const DS4 = 63;
const E4 = 64;
const FS4 = 66;

// ───────────────────────────── Secciones ─────────────────────────────

const COUNT: Section<ChordName, Style> = { style: 'count', chords: ['C#m'], lead: ['................'] };

/** Primer movimiento al piano: el arpegio en tresillos, a la mitad de velocidad. */
const ADAGIO = section(
  'adagio',
  ['C#m', 'C#m', 'C#m/B', 'C#m/B', 'A', 'D/F#', 'G#7', 'G#7'],
  [
    ...rep([seq(12, 2, rep<Cell>([['0', GS3], ['1', CS4], ['2', E4]], 2))], 4),
    seq(12, 2, rep<Cell>([['0', A3], ['1', CS4], ['2', E4]], 2)),
    seq(12, 2, rep<Cell>([['0', A3], ['1', D4], ['3', FS4]], 2)),
    seq(12, 2, rep<Cell>([['0', GS3], ['1', BS3], ['3', FS4]], 2)),
    seq(12, 2, [['0', GS3], ['1', CS4], ['2', E4], ['0', GS3], ['1', BS3], ['2', DS4]]),
  ],
);

/** El mismo arpegio a tempo, con banda: acordes en el primer tiempo y, desde el compás 5, al revés. */
const BALLAD = section(
  'ballad',
  ['C#m', 'C#m/B', 'A|D/F#', 'G#7|C#m', 'C#m', 'A', 'F#m|B7', 'E|G#7'],
  [
    seq(12, 1, [['d'], ['1', CS4], ['2', E4], ...rep<Cell>([['0', GS3], ['1', CS4], ['2', E4]], 3)]),
    seq(12, 1, rep<Cell>([['0', GS3], ['1', CS4], ['2', E4]], 4)),
    seq(12, 1, [...rep<Cell>([['0', A3], ['1', CS4], ['2', E4]], 2), ...rep<Cell>([['0', A3], ['1', D4], ['3', FS4]], 2)]),
    seq(12, 1, [
      ...rep<Cell>([['0', GS3], ['1', BS3], ['3', FS4]], 2),
      ['0', GS3], ['1', CS4], ['2', E4],
      ['0', GS3], ['1', BS3], ['2', DS4],
    ]),
    seq(12, 1, [['f'], ['2', E4], ['1', CS4], ...rep<Cell>([['0', GS3], ['2', E4], ['1', CS4]], 3)]),
    seq(12, 1, rep<Cell>([['0', A3], ['2', E4], ['1', CS4]], 4)),
    seq(12, 1, [...rep<Cell>([['0', A3], ['3', FS4], ['1', CS4]], 2), ...rep<Cell>([['0', B3], ['3', FS4], ['2', DS4]], 2)]),
    seq(12, 1, [...rep<Cell>([['0', GS3], ['2', E4], ['1', B3]], 2), ...rep<Cell>([['0', GS3], ['3', FS4], ['1', BS3]], 2)]),
  ],
  true,
);

/** Presto agitato: arpegios que suben y dos acordes secos. */
const PRESTO_A = section(
  'prestoA',
  ['C#m', 'G#7', 'C#m', 'G#7', 'A', 'D', 'G#7', 'G#7'],
  [
    presto(CHORDS['C#m'], ['c', 'e']),
    presto(CHORDS['G#7'], ['b', 'd']),
    presto(CHORDS['C#m'], ['c', 'e']),
    presto(CHORDS['G#7'], ['b', 'd']),
    presto(CHORDS.A, ['c', 'e'], true),
    presto(CHORDS.D, ['b', 'd'], true),
    presto(CHORDS['G#7'], ['c', 'e']),
    presto(CHORDS['G#7'], 'hold'),
  ],
  true,
);

/** Segundo tema en sol sostenido menor: bajo de Alberti en clavecín bajo la melodía del violín. */
const PRESTO_B = section(
  'prestoB',
  ['G#m', 'D#7', 'G#m', 'D#7', 'C#m', 'G#m', 'D#7', 'G#m'],
  [
    alberti(CHORDS['G#m'], ALBERTI_A),
    alberti(CHORDS['D#7'], ALBERTI_B),
    alberti(CHORDS['G#m'], ALBERTI_A),
    alberti(CHORDS['D#7'], ALBERTI_B),
    alberti(CHORDS['C#m'], ALBERTI_A),
    alberti(CHORDS['G#m'], ALBERTI_B),
    alberti(CHORDS['D#7'], ALBERTI_A),
    alberti(CHORDS['G#m'], ALBERTI_A.slice(0, 3), [12, 'f', undefined, 4]),
  ],
  true,
);

/** Agitato: escalas en terceras quebradas contra golpes de orquesta, un trino y el arpegio final. */
const PRESTO_C = section(
  'prestoC',
  ['C#m', 'F#m', 'G#7', 'C#m', 'A', 'D', 'G#7', 'G#7'],
  [
    thirdsDown(85),
    SFORZANDI,
    thirdsDown(84),
    SFORZANDI,
    thirdsDown(81),
    SFORZANDI,
    // Trino sol sostenido–la que resuelve hacia arriba.
    bar(16, [...Array.from({ length: 12 }, (_, k): Ev => [k, String(k % 2), k % 2 ? 69 : 68]), [12, '2', 72], [14, '3', 75]]),
    presto(CHORDS['G#7'], 'hold'),
  ],
  true,
);

/** Respiro: vuelve el piano del primer movimiento. */
const REPRISE = section(
  'reprise',
  ['C#m', 'C#m', 'A', 'G#7'],
  [
    ...rep([seq(12, 2, rep<Cell>([['0', GS3], ['1', CS4], ['2', E4]], 2))], 2),
    seq(12, 2, rep<Cell>([['0', A3], ['1', CS4], ['2', E4]], 2)),
    seq(12, 2, rep<Cell>([['0', GS3], ['1', BS3], ['3', FS4]], 2)),
  ],
);

/** Final: el Presto con coro y campanas, y un arpegio que cae hasta el acorde final. */
const FINALE = section(
  'finale',
  ['C#m', 'G#7', 'C#m', 'G#7', 'A', 'D', 'G#7', 'C#m'],
  [
    presto(CHORDS['C#m'], ['c', 'e']),
    presto(CHORDS['G#7'], ['b', 'd']),
    presto(CHORDS['C#m'], ['c', 'e']),
    presto(CHORDS['G#7'], ['b', 'd']),
    presto(CHORDS.A, ['c', 'e'], true),
    presto(CHORDS.D, ['b', 'd'], true),
    presto(CHORDS['G#7'], ['c', 'e']),
    bar(16, [
      ...chordTones(CHORDS['C#m'].triad, 85, 12, true).map((m, k): Ev => [k, String((k < 6 ? 3 : 2) - (k % 3)), m]),
      [12, 'd', undefined, 4],
    ]),
  ],
  true,
);

const OUTRO: Section<ChordName, Style> = {
  style: 'outro',
  chords: ['C#m'],
  lead: ['f---------------', '................'],
};

const SECTIONS = [COUNT, ADAGIO, BALLAD, PRESTO_A, PRESTO_B, PRESTO_C, REPRISE, PRESTO_A, FINALE, OUTRO];

/** Estilo de cada compás, para que la guitarra principal cambie de instrumento según la parte. */
const BAR_STYLES = SECTIONS.flatMap((s) => s.lead.map(() => s.style));
const styleAt = (t: number): Style => BAR_STYLES[Math.min(BAR_STYLES.length - 1, Math.floor(t / BAR + 1e-6))];

// ───────────────────────────── Melodías del acompañamiento ─────────────────────────────

/** [semicorchea, altura, duración en semicorcheas] por compás de la sección. */
type Line = readonly (readonly [number, number, number])[];

/** El famoso tema de la nota repetida, en el violín. */
const BALLAD_MELODY: readonly Line[] = [
  [],
  [],
  [],
  [],
  [
    [12, 68, 3],
    [15, 68, 1],
  ],
  [
    [0, 69, 12],
    [12, 69, 3],
    [15, 68, 1],
  ],
  [
    [0, 66, 8],
    [8, 71, 6],
    [14, 69, 2],
  ],
  [
    [0, 68, 8],
    [8, 66, 4],
    [12, 63, 4],
  ],
];

/** Segundo tema del Presto (violín, una octava arriba). */
const PRESTO_B_MELODY: readonly Line[] = [
  [
    [0, 87, 8],
    [8, 85, 4],
    [12, 83, 4],
  ],
  [
    [0, 82, 12],
    [12, 85, 4],
  ],
  [
    [0, 83, 8],
    [8, 87, 8],
  ],
  [
    [0, 91, 8],
    [8, 85, 8],
  ],
  [
    [0, 88, 8],
    [8, 87, 4],
    [12, 85, 4],
  ],
  [
    [0, 83, 8],
    [8, 87, 8],
  ],
  [
    [0, 85, 4],
    [4, 83, 4],
    [8, 82, 8],
  ],
  [[0, 80, 12]],
];

const REPRISE_MELODY: readonly Line[] = [
  [
    [12, 68, 3],
    [15, 68, 1],
  ],
  [
    [0, 68, 12],
    [12, 68, 3],
    [15, 68, 1],
  ],
  [
    [0, 69, 8],
    [8, 68, 8],
  ],
  [[0, 66, 16]],
];

export const claroDeLuna = defineSynthSong<ChordName, Style, Chord>({
  id: 'claro-de-luna',
  title: 'Claro de Luna',
  subtitle: `Beethoven · arreglo sintético · ${BPM} BPM · muy difícil`,
  bpm: BPM,
  chords: CHORDS,
  sections: SECTIONS,

  setupBacking(ctx) {
    const { master, kit, bass, open, mute } = createRockRig(ctx);
    const room = reverb(ctx, 2.6, 0.32, master);
    /** Bus con un envío a la reverb. */
    const bus = (level: number, send: number) => {
      const g = gainNode(ctx, level, master);
      g.connect(gainNode(ctx, send, room));
      return g;
    };
    const pianoBus = bus(0.9, 0.6);
    const stringBus = bus(0.9, 0.7);
    const violinBus = bus(1, 0.6);
    const choirBus = bus(0.55, 0.8);
    const bellBus = bus(0.8, 0.9);
    const hitBus = bus(0.55, 0.4);

    const half = (c: Chord, second: boolean) => (second && c.then ? c.then : c);
    const tri = (at: (s: number) => number, k: number) => at((k * 4) / 3);
    const play = (line: Line | undefined, at: (s: number) => number, transpose = 0, vel = 1) => {
      for (const [s, m, len] of line ?? []) violin(ctx, violinBus, m + transpose, at(s), len * STEP * 0.95, vel);
    };
    const octave = (c: Chord, t: number, dur: number, vel: number) => {
      pianoNote(ctx, pianoBus, c.bass, t, dur, vel);
      pianoNote(ctx, pianoBus, c.bass + 12, t, dur, vel * 0.7);
    };
    const up = (c: Chord, n: number) => c.triad.map((m) => m + n);

    /** Doble bombo y bajo bajo el arpegio; acordes secos con platillo y golpe de orquesta. */
    const prestoBar = (c: Chord, at: (s: number) => number, hold: boolean, runEnd = 10) => {
      kit.crash(at(0), 0.45);
      for (let s = 0; s < runEnd; s++) kit.kick(at(s), s % 2 === 0 ? 0.75 : 0.55);
      for (let s = 0; s < runEnd; s += 2) {
        kit.hat(at(s), 0.16);
        bassNote(ctx, bass, c.bass, at(s), STEP * 1.8);
        powerChord(ctx, mute, c.bass + 12, at(s), STEP, true);
      }
      kit.snare(at(4), 0.8);
      if (runEnd > 8) kit.snare(at(8), 0.6);
      if (hold) {
        kit.crash(at(runEnd), 0.55);
        kit.kick(at(runEnd));
        kit.snare(at(runEnd));
        bassNote(ctx, bass, c.bass, at(runEnd), STEP * (16 - runEnd));
        powerChord(ctx, open, c.bass + 12, at(runEnd), STEP * (16 - runEnd), false);
        orchestraHit(ctx, hitBus, up(c, 12), at(runEnd), STEP * 2);
        strings(ctx, stringBus, up(c, 12), at(runEnd), STEP * (16 - runEnd), 0.9, 0.05);
        return;
      }
      for (const s of [10, 12]) {
        kit.kick(at(s));
        kit.snare(at(s), 0.9);
        kit.crash(at(s), 0.3);
        bassNote(ctx, bass, c.bass, at(s), STEP * 1.2);
        powerChord(ctx, open, c.bass + 12, at(s), STEP * 1.4, false);
        orchestraHit(ctx, hitBus, up(c, 12), at(s), STEP * 1.2);
      }
    };

    return (barInfo, at) => {
      const c = barInfo.chord;
      const i = barInfo.index;

      switch (barInfo.style) {
        case 'count':
          for (const s of [0, 4, 8, 12]) kit.stick(at(s));
          return;

        case 'adagio':
        case 'reprise': {
          const reprise = barInfo.style === 'reprise';
          // Octavas graves del piano, una por compás del original (dos de los nuestros).
          const sec = reprise ? REPRISE : ADAGIO;
          const prev = i > 0 ? CHORDS[sec.chords[i - 1]] : null;
          const next = CHORDS[sec.chords[i + 1] ?? sec.chords[i]];
          if (!prev || prev.bass !== c.bass) octave(c, at(0), BAR * (next.bass === c.bass && !barInfo.last ? 2 : 1), 0.8);
          if (i >= 2 || reprise) strings(ctx, stringBus, [c.bass + 12, ...c.triad], at(0), BAR, i >= 4 || reprise ? 0.55 : 0.3, 0.6);
          if (reprise) {
            choir(ctx, choirBus, c.triad, at(0), BAR, 0.45);
            play(REPRISE_MELODY[i], at, 12, 0.7);
          }
          return;
        }

        case 'ballad': {
          // Balada en 12/8 a medio tiempo: bombo en 1, tarola en 3, ride en cada tiempo.
          if (i % 4 === 0) kit.crash(at(0), 0.5);
          kit.kick(at(0));
          kit.kick(tri(at, 7), 0.7);
          kit.snare(at(8), 0.85);
          for (let k = 0; k < 12; k++) kit.hat(tri(at, k), k % 3 === 0 ? 0.2 : 0.07, k % 3 === 0);
          if (barInfo.last) for (let k = 8; k < 12; k++) kit.snare(tri(at, k), 0.4 + (k - 8) * 0.15);
          for (const second of [false, true]) {
            const h = half(c, second);
            const t = at(second ? 8 : 0);
            bassNote(ctx, bass, h.bass, t, STEP * 7.6);
            powerChord(ctx, open, h.bass + 12, t, STEP * 7.6, false);
            strings(ctx, stringBus, h.triad, t, STEP * 7.8, 0.6, 0.15);
          }
          if (i >= 4) choir(ctx, choirBus, c.triad, at(0), BAR, 0.6);
          play(BALLAD_MELODY[i], at);
          return;
        }

        case 'prestoA':
          prestoBar(c, at, barInfo.last);
          return;

        case 'finale':
          // Como el Presto, con coro y campanas; el último compás cae hasta el acorde final.
          choir(ctx, choirBus, up(c, 12), at(0), BAR, 0.75);
          if (i % 2 === 0) bell(ctx, bellBus, c.bass + 36, at(0));
          prestoBar(c, at, barInfo.last, barInfo.last ? 12 : 10);
          return;

        case 'prestoB':
          if (i % 4 === 0) kit.crash(at(0), 0.45);
          for (const s of [0, 3, 8, 11]) kit.kick(at(s), 0.85);
          for (const s of [4, 12]) kit.snare(at(s), 0.8);
          for (let s = 0; s < 16; s += 2) kit.hat(at(s), 0.17);
          for (let s = 0; s < (barInfo.last ? 12 : 16); s += 2) bassNote(ctx, bass, c.bass + (s % 4 === 2 ? 12 : 0), at(s), STEP * 1.8);
          strings(ctx, stringBus, c.triad, at(0), barInfo.last ? STEP * 12 : BAR, 0.45, 0.2);
          play(PRESTO_B_MELODY[i], at);
          if (barInfo.last) {
            kit.crash(at(12), 0.55);
            kit.kick(at(12));
            bassNote(ctx, bass, c.bass, at(12), STEP * 4);
            powerChord(ctx, open, c.bass + 12, at(12), STEP * 4, false);
            orchestraHit(ctx, hitBus, up(c, 12), at(12), STEP * 3);
          } else {
            powerChord(ctx, open, c.bass + 12, at(0), STEP * 7.5, false);
            powerChord(ctx, open, c.bass + 12, at(8), STEP * 7.5, false);
          }
          return;

        case 'prestoC':
          if (i === 7) {
            prestoBar(c, at, true);
            return;
          }
          if (i === 6) {
            // Trino: redoble creciente sobre el pedal de la dominante.
            for (let s = 0; s < 16; s++) kit.snare(at(s), 0.2 + s * 0.045);
            for (let s = 0; s < 16; s += 2) {
              kit.kick(at(s), 0.7);
              bassNote(ctx, bass, c.bass, at(s), STEP * 1.8);
            }
            strings(ctx, stringBus, up(c, 12), at(0), BAR, 0.8, 0.1);
            choir(ctx, choirBus, c.triad, at(0), BAR, 0.6);
            return;
          }
          if (i % 2 === 1) {
            // Golpes de orquesta junto con los acordes de la línea.
            kit.crash(at(0), 0.45);
            for (let s = 0; s < 16; s += 2) kit.hat(at(s), 0.12);
            SFORZANDI_STEPS.forEach((s, k) => {
              kit.kick(at(s));
              if (k % 2 === 1) kit.snare(at(s), 0.8);
              bassNote(ctx, bass, c.bass, at(s), STEP * 1.2);
              powerChord(ctx, open, c.bass + 12, at(s), STEP * 1.3, false);
              orchestraHit(ctx, hitBus, up(c, 12), at(s), STEP);
            });
            return;
          }
          // Escalas: doble bombo, cuerdas y chug en corcheas.
          kit.crash(at(0), 0.45);
          for (let s = 0; s < 16; s++) kit.kick(at(s), s % 2 === 0 ? 0.7 : 0.5);
          for (const s of [4, 12]) kit.snare(at(s), 0.85);
          for (let s = 0; s < 16; s += 2) {
            kit.hat(at(s), 0.15);
            bassNote(ctx, bass, c.bass, at(s), STEP * 1.8);
            powerChord(ctx, mute, c.bass + 12, at(s), STEP, true);
          }
          strings(ctx, stringBus, up(c, 12), at(0), BAR, 0.6, 0.15);
          return;

        case 'outro':
          if (i > 0) return;
          kit.crash(at(0), 0.65);
          kit.kick(at(0));
          kit.snare(at(0), 0.8);
          bell(ctx, bellBus, 73, at(0), 1.2);
          bell(ctx, bellBus, 61, at(0), 0.9);
          bassNote(ctx, bass, c.bass, at(0), BAR * 1.6);
          powerChord(ctx, open, c.bass + 12, at(0), BAR * 1.6, false);
          orchestraHit(ctx, hitBus, up(c, 12), at(0), STEP * 3);
          strings(ctx, stringBus, [c.bass + 12, ...c.triad, c.triad[0] + 12], at(0), BAR * 1.6, 1, 0.05);
          choir(ctx, choirBus, up(c, 12), at(0), BAR * 1.6, 0.8);
          octave(c, at(0), BAR * 2, 1);
          return;
      }
    };
  },

  setupLead(ctx) {
    const out = gainNode(ctx, 1, ctx.destination);
    const room = reverb(ctx, 2.4, 0.3, out);
    const withRoom = (level: number, send: number) => {
      const g = gainNode(ctx, level, out);
      g.connect(gainNode(ctx, send, room));
      return g;
    };
    const piano = pianoLead(ctx, withRoom(1.1, 0.7), 0.9);
    const clean = cleanGuitarLead(ctx, withRoom(0.5, 0.25));
    const harpsichord = harpsichordLead(ctx, withRoom(2.2, 0.6));
    const distorted = rockLead(ctx, STEP * 3);

    return (midi, t, dur, poly) => {
      switch (styleAt(t)) {
        case 'adagio':
        case 'reprise':
          return piano(midi, t, dur, poly);
        case 'ballad':
          return clean(midi, t, dur, poly);
        case 'prestoB':
          return harpsichord(midi, t, dur, poly);
        default:
          return distorted(midi, t, dur, poly);
      }
    };
  },
});
