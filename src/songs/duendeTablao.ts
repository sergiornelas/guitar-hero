import { compressor, defineSynthSong, gainNode, type ChordBase, type Section } from '../audio/synth/core';
import { cajon, flute, fretlessBass, golpe, guitarBody, NYLON_RHYTHM, nylonLead, palma, tacon } from '../audio/synth/flamenco';
import { reverb } from '../audio/synth/orchestra';
import { strumStrings } from '../audio/synth/samples';
import { m, rest, scaleRun, section, transpose, type BarData } from './compose';

// Rumba flamenca original en re menor (la cadencia andaluza Dm–C–B♭–A, con el La flamenco y su
// novena menor). Una sola guitarra de nailon lleva toda la canción y pasa por las técnicas del
// toque: falseta, tema de rumba, picados (escalas), trémolo, rasgueos en tresillos y alzapúa.
// Acompañan palmas, cajón, zapateado, una guitarra de ritmo, bajo sin trastes y una flauta.

const BPM = 132;
const STEP = 60 / BPM / 4;
const BAR = 16 * STEP;

type ChordName = 'Dm' | 'C' | 'Bb' | 'A' | 'Gm';
type Style =
  | 'count'
  | 'falseta'
  | 'rumba'
  | 'rumbaB'
  | 'picado'
  | 'tremolo'
  | 'rasgueo'
  | 'alzapua'
  | 'flauta'
  | 'remate'
  | 'outro';

interface Chord extends ChordBase {
  bass: number;
  /** Acorde de la guitarra de ritmo, de la sexta cuerda a la primera. */
  voicing: readonly number[];
  /** Nota larga de la flauta sobre el tema en la octava alta. */
  pad: number;
}

const CHORDS: Record<ChordName, Chord> = {
  Dm: { bass: 38, pad: 77, voicing: [50, 57, 62, 65], lead: [62, 65, 69, 74] },
  C: { bass: 36, pad: 76, voicing: [48, 52, 55, 60, 64], lead: [60, 64, 67, 72] },
  Bb: { bass: 34, pad: 74, voicing: [46, 53, 58, 62, 65], lead: [58, 62, 65, 70] },
  // El La flamenco: con el si bemol (novena menor) en la segunda cuerda.
  A: { bass: 33, pad: 73, voicing: [45, 52, 57, 58, 61, 64], lead: [57, 61, 64, 69] },
  Gm: { bass: 31, pad: 74, voicing: [43, 50, 55, 58, 62, 67], lead: [55, 58, 62, 67] },
};

/** Re menor armónica (= la frigio dominante, el modo flamenco "por medio"). */
const HARM = [2, 4, 5, 7, 9, 10, 1];
/** Re menor natural, sobre Do y Si bemol. */
const NAT = [2, 4, 5, 7, 9, 10, 0];

// ───────────────────────────── Picados ─────────────────────────────

/** Escala en grupos de cuatro que suben: cada grupo empieza una nota más arriba (escaleras). */
function fours(pcs: readonly number[], from: number): BarData {
  const run = scaleRun(pcs, from, 7);
  return m('0123012301230123', [0, 1, 2, 3].flatMap((g) => run.slice(g, g + 4)));
}

/** Escala que baja en grupos con vuelta: tres notas abajo y regresa a la segunda. */
function turns(pcs: readonly number[], top: number): BarData {
  const run = scaleRun(pcs, top, 7, true);
  return m('3212321232123212', [0, 1, 2, 3].flatMap((g) => [run[g], run[g + 1], run[g + 2], run[g + 1]]));
}

/** Terceras quebradas que suben: nota, tercera arriba, segunda, cuarta. */
function thirds(pcs: readonly number[], from: number): BarData {
  const run = scaleRun(pcs, from, 7);
  return m('0213021302130213', [0, 1, 2, 3].flatMap((g) => [run[g], run[g + 2], run[g + 1], run[g + 3]]));
}

/** Nota pedal aguda alternada con una escala que baja. */
function pedal(pcs: readonly number[], high: number, from: number): BarData {
  const run = scaleRun(pcs, from, 8, true);
  return m('3231303231303231', run.flatMap((n) => [high, n]));
}

/** Ocho notas que suben y siete que bajan. */
function upDown(pcs: readonly number[], from: number): BarData {
  const run = scaleRun(pcs, from, 8);
  return m('012301232103210.', [...run, ...run.slice(0, 7).reverse()]);
}

/** Ocho notas que bajan y siete que suben. */
function downUp(pcs: readonly number[], top: number): BarData {
  const run = scaleRun(pcs, top, 8, true);
  return m('321032101230123.', [...run, ...run.slice(0, 7).reverse()]);
}

/** El remate de la cadencia: escala que cae al La y dos rasgueos. */
const remate = (top: number) => m('32103210f--.f---', scaleRun(HARM, top, 7, true).concat(57));

// ───────────────────────────── Secciones ─────────────────────────────

const ANDALUZA: readonly ChordName[] = ['Dm', 'C', 'Bb', 'A'];

const COUNT: Section<ChordName, Style> = rest('count', 'Dm', 1);

/** Falseta de entrada: la guitarra sola, arpegios que dejan sonar las cuerdas. */
const FALSETA = section<ChordName, Style>(
  'falseta',
  ANDALUZA,
  [
    m('0.1.2.3---2.1.0.', [50, 57, 62, 69, 65, 62, 57]),
    m('0.1.2.3-2-1-0---', [48, 55, 60, 67, 64, 60, 55]),
    m('3.2.1.0.1.2.3---', [70, 69, 67, 65, 67, 69, 70]),
    m('32103210f-------', [70, 69, 67, 65, 64, 62, 61, 57]),
  ],
  true,
);

/** El tema de la rumba: una frase que baja por la cadencia, con síncopas y rasgueos. */
const THEME: readonly BarData[] = [
  m('2-232-101-012---', [69, 69, 70, 69, 67, 65, 67, 65, 67, 69]),
  m('2-232-101-012---', [67, 67, 69, 67, 65, 64, 65, 64, 65, 67]),
  m('d..d..d.2-1-0---', [65, 64, 62]),
  m('0123210.f--.f---', [61, 62, 64, 65, 64, 62, 61]),
  m('2-232-101232c---', [69, 69, 70, 69, 67, 65, 67, 69, 70, 69]),
  m('b-.b..c-3210123-', [72, 70, 69, 67, 69, 70, 72]),
  m('2-232-101-012---', [65, 65, 67, 65, 64, 62, 64, 62, 64, 65]),
  remate(70),
];

const RUMBA_A = section<ChordName, Style>('rumba', ANDALUZA, THEME);

/** El tema una octava arriba, con más notas. */
const RUMBA_B = section<ChordName, Style>('rumbaB', ANDALUZA, [
  ...THEME.slice(0, 2).map((b) => transpose(b, 12)),
  m('d.dd.dd.2-1-0-1-', [77, 76, 74, 76]),
  transpose(THEME[3], 12),
  ...THEME.slice(4, 6).map((b) => transpose(b, 12)),
  m('2-232-1012321---', [77, 77, 79, 77, 76, 74, 76, 77, 79, 77, 76]),
  remate(70),
]);

const PICADO = section<ChordName, Style>(
  'picado',
  ANDALUZA,
  [
    fours(HARM, 62),
    turns(NAT, 79),
    thirds(NAT, 58),
    m('01230123f--f--f-', scaleRun(HARM, 57, 8)),
    pedal(HARM, 74, 73),
    downUp(NAT, 79),
    turns(NAT, 77),
    remate(70),
  ],
  true,
);

const PICADO_FINAL = section<ChordName, Style>(
  'picado',
  ANDALUZA,
  [
    thirds(HARM, 62),
    pedal(NAT, 79, 77),
    fours(NAT, 58),
    m('32103210f--f--f-', scaleRun(HARM, 81, 8, true)),
    m('0123012301230123', scaleRun(HARM, 57, 16)),
    turns(NAT, 84),
    upDown(NAT, 58),
    remate(70),
  ],
  true,
);

/** Trémolo: el pulgar en el bajo y tres notas repetidas de la melodía en cada tiempo. */
const TREMOLO = section<ChordName, Style>('tremolo', ANDALUZA, [
  m('0222133302221222', [50, 69, 69, 69, 57, 70, 70, 70, 50, 69, 69, 69, 57, 67, 67, 67]),
  m('0333122203331222', [48, 72, 72, 72, 55, 69, 69, 69, 48, 72, 72, 72, 55, 67, 67, 67]),
  m('0333122202221222', [46, 70, 70, 70, 53, 69, 69, 69, 46, 67, 67, 67, 53, 65, 65, 65]),
  m('022213330222f---', [45, 64, 64, 64, 52, 65, 65, 65, 45, 64, 64, 64]),
]);

/** Rasgueos en tresillos (abanico): acordes que ruedan por los carriles. */
const RASGUEO = section<ChordName, Style>('rasgueo', ['Dm', 'Bb', 'Gm', 'A'], [
  m('a.ab.bc.cf--'),
  m('c.cb.ba.af--'),
  m('abcbabcbf..f'),
  m('d.de.ef.ff--'),
]);

/** Alzapúa: el pulgar toca la melodía en los bajos y vuelve rasgueando hacia arriba. */
const ALZ_THUMBS: Record<ChordName, readonly number[]> = {
  Dm: [50, 57, 53, 57],
  C: [48, 55, 52, 55],
  Bb: [46, 53, 50, 53],
  A: [45, 52, 49, 52],
  Gm: [43, 50, 46, 50],
};
const ALZAPUA = section<ChordName, Style>('alzapua', ANDALUZA, [
  ...ANDALUZA.map((c) => m('0.cc1.cc0.cc1.cc', ALZ_THUMBS[c])),
  ...ANDALUZA.slice(0, 3).map((c) => m('0.cc1.ee0.cc1.e-', ALZ_THUMBS[c])),
  m('0.cc1.cc0123f---', [45, 52, 45, 49, 52, 57]),
]);

/** Respiro: acordes largos mientras canta la flauta. */
const FLAUTA = section<ChordName, Style>('flauta', ['Gm', 'A', 'Dm', 'A'], [
  m('d-------1---2---', [58, 62]),
  m('e-------2---1---', [64, 61]),
  m('d-------1---3---', [65, 74]),
  m('f---------------'),
]);

const REMATE: Section<ChordName, Style> = { style: 'remate', chords: ['Bb', 'A'], lead: ['f.ff.ff.ff--', 'f---------------'] };
const OUTRO: Section<ChordName, Style> = rest('outro', 'A', 1);

const SECTIONS = [COUNT, FALSETA, RUMBA_A, PICADO, TREMOLO, RASGUEO, ALZAPUA, FLAUTA, RUMBA_B, PICADO_FINAL, REMATE, OUTRO];

// ───────────────────────────── Acompañamiento ─────────────────────────────

/** [semicorchea, altura, duración en semicorcheas] por compás. */
type Line = readonly (readonly [number, number, number])[];

const FLUTE_MELODY: readonly Line[] = [
  [
    [0, 74, 6],
    [6, 72, 2],
    [8, 70, 4],
    [12, 69, 4],
  ],
  [
    [0, 70, 6],
    [6, 69, 2],
    [8, 67, 4],
    [12, 65, 2],
    [14, 64, 2],
  ],
  [
    [0, 65, 4],
    [4, 69, 4],
    [8, 74, 8],
  ],
  [
    [0, 73, 8],
    [8, 70, 4],
    [12, 69, 4],
  ],
];

export const duendeTablao = defineSynthSong<ChordName, Style, Chord>({
  id: 'duende-tablao',
  title: 'Duende del Tablao',
  subtitle: `Rumba flamenca sintética original · ${BPM} BPM · muy difícil`,
  bpm: BPM,
  chords: CHORDS,
  sections: SECTIONS,

  setupBacking(ctx) {
    const master = compressor(ctx, gainNode(ctx, 0.72, ctx.destination));
    const room = reverb(ctx, 1.8, 0.3, master);
    const bus = (level: number, send: number) => {
      const g = gainNode(ctx, level, master);
      g.connect(gainNode(ctx, send, room));
      return g;
    };
    const guitar = guitarBody(ctx, bus(0.5, 0.35));
    const palmas = bus(0.3, 0.55);
    const perc = bus(0.75, 0.2);
    const bassBus = gainNode(ctx, 0.85, master);
    const fluteBus = bus(0.9, 0.7);

    const strum = (c: Chord, t: number, down: boolean, vel = 0.5, hold = Infinity) =>
      strumStrings(ctx, guitar, c.voicing, t, NYLON_RHYTHM, { down, vel, hold, spread: down ? 0.012 : 0.008 });
    /** Rasgueo apagado con la palma: chasquido de cuerdas y golpe en la tapa. */
    const muted = (c: Chord, t: number) => {
      strumStrings(ctx, guitar, c.voicing, t, NYLON_RHYTHM, { vel: 0.35, hold: 0.03, spread: 0.005 });
      golpe(ctx, perc, t, 0.35);
    };
    const tri = (at: (s: number) => number, k: number) => at((k * 4) / 3);

    /** Rumba: el "ventilador" de la guitarra de ritmo, cajón, palmas a contratiempo y bajo. */
    const rumbaBar = (c: Chord, at: (s: number) => number, heavy: boolean) => {
      for (const half of [0, 8]) {
        strum(c, at(half), true);
        muted(c, at(half + 2));
        strum(c, at(half + 3), false, 0.35);
        strum(c, at(half + 5), false, 0.35);
        strum(c, at(half + 6), true, 0.45);
        strum(c, at(half + 7), false, 0.3);
      }
      for (const s of [0, 7, 8]) cajon(ctx, perc, at(s), false, s === 7 ? 0.6 : 1);
      for (const s of [4, 12]) cajon(ctx, perc, at(s), true);
      for (const s of [2, 6, 10, 14]) cajon(ctx, perc, at(s), true, 0.18);
      for (const s of [2, 6, 10, 14]) palma(ctx, palmas, at(s), 0.9);
      if (heavy) for (const s of [3, 11, 15]) palma(ctx, palmas, at(s), 0.6);
      for (const s of [0, 4, 8, 12]) palma(ctx, palmas, at(s), 0.45, true);
      const root = c.bass;
      const line: Line = [
        [0, root, 3],
        [3, root + 7, 3],
        [6, root + 12, 2],
        [8, root, 3],
        [11, root + 7, 3],
        [14, root + 10, 2],
      ];
      for (const [s, n, len] of line) fretlessBass(ctx, bassBus, n, at(s), STEP * len * 0.92);
    };

    /** Bajo y percusión en corcheas bajo los picados; la guitarra de ritmo solo marca el compás. */
    const drive = (c: Chord, at: (s: number) => number, zapateado: boolean) => {
      strum(c, at(0), true, 0.55, STEP * 6);
      strum(c, at(8), true, 0.45, STEP * 6);
      for (let s = 0; s < 16; s += 2) {
        cajon(ctx, perc, at(s), s % 8 === 4, s % 8 === 4 ? 0.9 : s % 8 === 0 ? 1 : 0.3);
        palma(ctx, palmas, at(s + 1), s % 4 === 2 ? 0.9 : 0.55);
        fretlessBass(ctx, bassBus, c.bass + (s % 4 === 2 ? 7 : 0), at(s), STEP * 1.8);
        if (zapateado) tacon(ctx, perc, at(s + 1), 0.35);
      }
    };

    return (barInfo, at) => {
      const c = barInfo.chord;
      const i = barInfo.index;
      switch (barInfo.style) {
        case 'count':
          for (const s of [0, 4, 8, 12]) palma(ctx, palmas, at(s), 1);
          return;

        case 'falseta':
          for (const s of [4, 12]) palma(ctx, palmas, at(s), 0.5, true);
          if (i >= 2) fretlessBass(ctx, bassBus, c.bass, at(0), BAR * 0.95, 0.8);
          if (barInfo.last) {
            cajon(ctx, perc, at(8), false);
            cajon(ctx, perc, at(8), true, 0.8);
            palma(ctx, palmas, at(8), 1);
          }
          return;

        case 'rumba':
        case 'rumbaB':
          rumbaBar(c, at, barInfo.style === 'rumbaB');
          if (barInfo.style === 'rumbaB') flute(ctx, fluteBus, c.pad, at(0), BAR * 0.95, 0.7);
          if (barInfo.last) for (const s of [12, 13, 14, 15]) tacon(ctx, perc, at(s), 0.6);
          return;

        case 'picado':
          drive(c, at, barInfo.number > 40);
          if (i % 4 === 0) cajon(ctx, perc, at(0), true, 0.7);
          return;

        case 'tremolo':
          fretlessBass(ctx, bassBus, c.bass, at(0), BAR * 0.95, 0.7);
          for (const s of [0, 8]) cajon(ctx, perc, at(s), false, 0.6);
          for (const s of [2, 6, 10, 14]) palma(ctx, palmas, at(s), 0.5, true);
          return;

        case 'rasgueo':
          // Abanico en tresillos con zapateado; cajón y palmas en los tiempos.
          for (let k = 0; k < 12; k++) {
            strum(c, tri(at, k), k % 2 === 0, k % 3 === 0 ? 0.55 : 0.3, STEP * 1.3);
            tacon(ctx, perc, tri(at, k), k % 3 === 0 ? 0.6 : 0.3);
          }
          for (let b = 0; b < 4; b++) {
            cajon(ctx, perc, at(b * 4), b % 2 === 1, 1);
            palma(ctx, palmas, at(b * 4), 1);
            fretlessBass(ctx, bassBus, c.bass + (b % 2 ? 12 : 0), at(b * 4), STEP * 3.6);
          }
          return;

        case 'alzapua':
          for (const s of [0, 3, 8, 11]) cajon(ctx, perc, at(s), false);
          for (const s of [4, 12]) cajon(ctx, perc, at(s), true);
          for (const s of [2, 6, 10, 14]) {
            cajon(ctx, perc, at(s), true, 0.2);
            palma(ctx, palmas, at(s), 1);
          }
          for (const s of [4, 12]) golpe(ctx, perc, at(s), 0.5);
          for (const [s, len] of [[0, 3], [3, 5], [8, 3], [11, 5]] as const) {
            fretlessBass(ctx, bassBus, c.bass + (s === 3 || s === 11 ? 7 : 0), at(s), STEP * len * 0.92);
          }
          return;

        case 'flauta':
          fretlessBass(ctx, bassBus, c.bass, at(0), BAR * 0.95, 0.7);
          for (const s of [2, 6, 10, 14]) palma(ctx, palmas, at(s), 0.35, true);
          cajon(ctx, perc, at(0), false, 0.5);
          cajon(ctx, perc, at(10), false, 0.35);
          for (const [s, n, len] of FLUTE_MELODY[i]) flute(ctx, fluteBus, n, at(s), STEP * len * 0.95);
          return;

        case 'remate':
          if (i === 0) {
            // Golpes del remate en tresillos: todos juntos con la guitarra principal.
            for (const k of [0, 2, 3, 5, 6, 8, 9]) {
              strum(c, tri(at, k), true, 0.6, STEP * 1.2);
              cajon(ctx, perc, tri(at, k), k % 3 !== 0, 1);
              tacon(ctx, perc, tri(at, k), 0.7);
              palma(ctx, palmas, tri(at, k), 1);
            }
            fretlessBass(ctx, bassBus, c.bass, at(0), BAR * 0.95);
            return;
          }
          strum(c, at(0), true, 0.8);
          cajon(ctx, perc, at(0), false);
          cajon(ctx, perc, at(0), true);
          tacon(ctx, perc, at(0), 1);
          palma(ctx, palmas, at(0), 1);
          palma(ctx, palmas, at(0.15), 0.8);
          fretlessBass(ctx, bassBus, c.bass, at(0), BAR * 1.5);
          flute(ctx, fluteBus, 69, at(0), BAR * 1.2, 0.8);
          return;

        case 'outro':
          return;
      }
    };
  },

  setupLead(ctx) {
    const out = gainNode(ctx, 1, ctx.destination);
    const room = reverb(ctx, 1.8, 0.28, out);
    const g = gainNode(ctx, 1.15, out);
    g.connect(gainNode(ctx, 0.45, room));
    return nylonLead(ctx, g);
  },
});
