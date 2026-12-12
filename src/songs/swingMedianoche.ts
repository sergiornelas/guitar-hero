import { compressor, defineSynthSong, gainNode, type ChordBase, type Section } from '../audio/synth/core';
import { brass, brassLead, JazzKit, saxLead, uprightBody, vibesLead, walkingBass } from '../audio/synth/jazz';
import { pianoNote, reverb } from '../audio/synth/orchestra';
import { m, rest, section, type BarData } from './compose';

// Blues menor de big band en do menor, original, a 208 BPM con swing (la grilla es de tresillos:
// las corcheas "swing" caen en la primera y la tercera corchea de tresillo de cada tiempo). La
// línea principal cambia de instrumento: saxofón tenor en el tema y el solo, vibráfono en su
// solo y la sección de trompetas en el shout chorus y en los golpes de acordes. Acompañan
// contrabajo caminando, batería con baquetas, piano y metales.

const BPM = 208;
const BEAT = 60 / BPM;
const BAR = 4 * BEAT;

type ChordName = 'Cm7' | 'Fm7' | 'Ab7' | 'G7alt';
type Style = 'count' | 'intro' | 'head' | 'solo' | 'vibes' | 'drums' | 'shout' | 'tag' | 'outro';

interface Chord extends ChordBase {
  bass: number;
  /** Tercera menor (acordes menores) o mayor (dominantes), para el contrabajo. */
  third: 3 | 4;
  /** Voicing del piano y de los metales (sin fundamental, como en el jazz). */
  voicing: readonly number[];
}

const CHORDS: Record<ChordName, Chord> = {
  Cm7: { bass: 36, third: 3, voicing: [63, 67, 70, 74], lead: [60, 63, 67, 70] },
  Fm7: { bass: 41, third: 3, voicing: [56, 60, 63, 67], lead: [60, 63, 65, 68] },
  Ab7: { bass: 44, third: 4, voicing: [60, 66, 70, 75], lead: [60, 63, 66, 68] },
  G7alt: { bass: 43, third: 4, voicing: [59, 65, 68, 70], lead: [59, 62, 65, 68] },
};

/** Forma del blues menor de 12 compases. */
const BLUES: readonly ChordName[] = ['Cm7', 'Fm7', 'Cm7', 'Cm7', 'Fm7', 'Fm7', 'Cm7', 'Cm7', 'Ab7', 'G7alt', 'Cm7', 'G7alt'];

// ───────────────────────────── Secciones ─────────────────────────────

const COUNT: Section<ChordName, Style> = rest('count', 'G7alt', 1, 12);

/** Introducción sobre la dominante: golpes de la banda y una escala que sube al tema. */
const INTRO = section<ChordName, Style>('intro', ['G7alt', 'G7alt', 'Ab7', 'G7alt'], [
  m('f--..e..f---'),
  m('.....e..e.f-'),
  m('d--..d..d---'),
  m('e-.012301230', [55, 56, 58, 59, 61, 63, 65, 67, 68]),
]);

/** El tema (forma AAB del blues): un riff que sube y cae, transportado a la cuarta y una respuesta bebop. */
const HEAD_BARS: readonly BarData[] = [
  m('..01-23--2-1', [67, 70, 72, 75, 72, 70]),
  m('3--2-10--..1', [72, 68, 65, 63, 66]),
  m('3----21-0---', [67, 63, 62, 60]),
  m('...c....c012', [62, 63, 65]),
  m('..01-23--2-1', [72, 75, 77, 80, 77, 75]),
  m('3--2-10--..1', [77, 73, 70, 68, 71]),
  m('3----21-0---', [67, 63, 62, 60]),
  m('...c....c012', [63, 65, 66]),
  m('3.21.03.21.0', [75, 72, 70, 68, 66, 65, 63, 60]),
  m('01230123.e--', [59, 62, 65, 68, 71, 74, 77, 80]),
  m('3----21-01.2', [72, 70, 67, 63, 65, 66]),
  m('0-12-3e--...', [67, 68, 71, 74]),
];
const HEAD = section<ChordName, Style>('head', BLUES, HEAD_BARS, true);

/** Solo de saxofón: líneas de corcheas bebop con tresillos. */
const SOLO = section<ChordName, Style>(
  'solo',
  BLUES,
  [
    m('3.21.01.21.0', [72, 71, 70, 67, 70, 72, 70, 67]),
    m('0123.23.21--', [65, 67, 68, 72, 68, 72, 70, 68]),
    m('3.21.01.23.2', [67, 63, 62, 60, 62, 63, 67, 63]),
    m('1.01.23.21.0', [67, 66, 67, 70, 75, 74, 72, 70]),
    m('3.21.01.23--', [72, 68, 65, 63, 65, 68, 72]),
    m('0123-21.0---', [75, 77, 79, 80, 77, 75, 72]),
    m('0--1.23.21.0', [67, 70, 72, 75, 74, 72, 70]),
    m('3.21.01--2.3', [75, 72, 70, 67, 70, 72, 74]),
    m('3210.12321.0', [78, 75, 72, 68, 72, 75, 78, 75, 72, 70]),
    m('0.12.32.10--', [71, 74, 77, 80, 79, 77, 75]),
    m('3--2101.23--', [72, 70, 67, 63, 65, 67, 70]),
    m('e..e..e-.012', [59, 62, 65]),
  ],
  true,
);

/** Solo de vibráfono: arpegios en tresillos que suben y bajan, y notas repetidas. */
const VIBES = section<ChordName, Style>(
  'vibes',
  BLUES,
  [
    m('01230123.c--', [60, 63, 67, 70, 74, 75, 79, 82]),
    m('32103210.a--', [80, 77, 75, 72, 68, 65, 63, 60]),
    m('1112.23332.1', [67, 67, 67, 70, 70, 72, 72, 72, 70, 67]),
    m('012323210123', [60, 63, 67, 70, 67, 70, 67, 63, 60, 63, 67, 72]),
    m('01230123.c--', [65, 68, 72, 75, 77, 80, 84, 87]),
    m('32103210.a--', [84, 80, 77, 75, 72, 68, 65, 63]),
    m('1112.23332.1', [72, 72, 72, 75, 75, 79, 79, 79, 75, 72]),
    m('012323210123', [72, 75, 79, 82, 79, 82, 79, 75, 72, 75, 79, 84]),
    m('321032103210', [78, 75, 72, 68, 75, 72, 68, 66, 72, 68, 66, 63]),
    m('01230123.e--', [59, 62, 65, 68, 71, 74, 77, 80]),
    m('3----2-1-0--', [84, 79, 75, 72]),
    m('e..e..e..f--'),
  ],
  true,
);

/** Break de batería: la línea descansa. */
const DRUMS: Section<ChordName, Style> = rest('drums', 'G7alt', 2, 12);

/** Shout chorus: la banda entera con golpes de acordes y unísonos. */
const SHOUT = section<ChordName, Style>('shout', BLUES, [
  m('c-.e.c--.c.e'),
  m('f--..de-...c'),
  m('3.21.03.21.0', [79, 77, 75, 74, 72, 70, 67, 63]),
  m('c-.c.c-.c.f-'),
  m('b-.b.c--.e.f'),
  m('012301230c--', [60, 63, 65, 68, 72, 75, 77, 80, 84]),
  m('f-.f-.f-.f-.'),
  m('3.21.0..ee.f', [75, 72, 70, 67]),
  m('d-.d.e--.f--'),
  m('012301230123', [59, 62, 65, 68, 62, 65, 68, 71, 65, 68, 71, 74]),
  m('f---------..'),
  m('e.ee.ee.ef--'),
]);

const HEAD_OUT = section<ChordName, Style>('head', BLUES.slice(0, 10), HEAD_BARS.slice(0, 10), true);

/** Final: la vuelta bebop, un acorde largo con redoble y el golpe final. */
const TAG = section<ChordName, Style>(
  'tag',
  ['Ab7', 'G7alt', 'Cm7', 'Cm7'],
  [
    m('3.21.03.21.0', [75, 72, 70, 68, 66, 65, 63, 60]),
    m('01230123.e--', [59, 62, 65, 68, 71, 74, 77, 80]),
    m('c-----------'),
    m('.........f--'),
  ],
  true,
);

const OUTRO: Section<ChordName, Style> = rest('outro', 'Cm7', 2, 12);

const SECTIONS = [COUNT, INTRO, HEAD, SOLO, VIBES, DRUMS, SHOUT, HEAD_OUT, TAG, OUTRO];

/** Acorde, patrón y estilo de cada compás de la canción. */
const BARS = SECTIONS.flatMap((s) => s.lead.map((lead, b) => ({ lead, chord: CHORDS[s.chords[b % s.chords.length]], style: s.style })));
const styleAt = (t: number): Style => BARS[Math.min(BARS.length - 1, Math.floor(t / BAR + 1e-6))].style;

/** Acordes de la línea en un compás: [corchea de tresillo, duración]. */
function chordHits(lead: string): [number, number][] {
  const hits: [number, number][] = [];
  for (let k = 0; k < lead.length; k++) {
    if (!'abcdef'.includes(lead[k])) continue;
    let len = 1;
    while (lead[k + len] === '-') len++;
    hits.push([k, len]);
  }
  return hits;
}

/** Figuras del contrabajo caminando: intervalos sobre la fundamental (el cuarto tiempo se aproxima al siguiente acorde). */
const WALKS: readonly ((c: Chord) => number[])[] = [
  (c) => [0, c.third, 7],
  () => [0, 7, 10],
  (c) => [0, 2, c.third],
  () => [12, 10, 7],
];

/** Ritmos del piano (charleston y variantes): [corchea de tresillo, duración]. */
const COMPS: readonly (readonly (readonly [number, number])[])[] = [
  [
    [0, 2],
    [5, 4],
  ],
  [
    [2, 3],
    [8, 2],
  ],
  [
    [5, 3],
    [11, 1],
  ],
  [
    [0, 1],
    [3, 2],
    [8, 3],
  ],
];

/** Golpes de tarola acompañando: [corchea de tresillo, intensidad]. */
const SNARE_COMPS: readonly (readonly (readonly [number, number])[])[] = [
  [
    [5, 0.22],
    [11, 0.3],
  ],
  [
    [2, 0.18],
    [8, 0.28],
  ],
  [[8, 0.3]],
  [
    [5, 0.25],
    [10, 0.18],
    [11, 0.3],
  ],
];

const fold = (n: number) => {
  while (n > 50) n -= 12;
  while (n < 31) n += 12;
  return n;
};

export const swingMedianoche = defineSynthSong<ChordName, Style, Chord>({
  id: 'swing-medianoche',
  title: 'Swing de Medianoche',
  subtitle: `Big band sintética original · ${BPM} BPM swing · muy difícil`,
  bpm: BPM,
  chords: CHORDS,
  sections: SECTIONS,

  setupBacking(ctx) {
    const master = compressor(ctx, gainNode(ctx, 0.95, ctx.destination));
    const room = reverb(ctx, 2.2, 0.3, master);
    const bus = (level: number, send: number) => {
      const g = gainNode(ctx, level, master);
      g.connect(gainNode(ctx, send, room));
      return g;
    };
    const drums = new JazzKit(ctx, bus(0.85, 0.25));
    const bass = uprightBody(ctx, gainNode(ctx, 1.5, master));
    const pianoBus = bus(0.75, 0.4);
    const brassBus = bus(0.6, 0.45);

    const walk = (n: number, c: Chord, tri: (k: number) => number, pedal = false) => {
      const next = BARS[n + 1]?.chord ?? c;
      if (pedal) {
        for (let b = 0; b < 4; b++) walkingBass(ctx, bass, fold(c.bass), tri(b * 3), BEAT * 0.9, b === 0 ? 1 : 0.8);
        return;
      }
      const [a, b2, b3] = WALKS[n % WALKS.length](c);
      const approach = fold(next.bass) + (n % 2 === 0 ? -1 : 1);
      [c.bass + a, c.bass + b2, c.bass + b3].forEach((x, b) => walkingBass(ctx, bass, fold(x), tri(b * 3), BEAT * 0.9, b === 0 ? 1 : 0.8));
      walkingBass(ctx, bass, approach, tri(9), BEAT * 0.9, 0.85);
    };

    /** Ride con swing, hi-hat de pie en 2 y 4, bombo pluma y tarola acompañando. */
    const swing = (n: number, tri: (k: number) => number, level: number) => {
      for (const k of [0, 3, 5, 6, 9, 11]) drums.ride(tri(k), (k % 3 === 0 ? 0.5 : 0.32) * level);
      for (const k of [3, 9]) drums.chick(tri(k), 0.45);
      for (const k of [0, 3, 6, 9]) drums.kick(tri(k), 0.12);
      for (const [k, v] of SNARE_COMPS[n % SNARE_COMPS.length]) drums.snare(tri(k), v * level);
    };

    const comp = (n: number, c: Chord, tri: (k: number) => number, vel: number) => {
      for (const [k, len] of COMPS[n % COMPS.length]) {
        for (const note of c.voicing) pianoNote(ctx, pianoBus, note, tri(k), len * (BEAT / 3) * 0.9, vel);
      }
    };

    /** La banda subraya los acordes de la línea: metales, bombo, tarola y platillo. */
    const kicks = (lead: string, c: Chord, tri: (k: number) => number, loud: boolean) => {
      for (const [k, len] of chordHits(lead)) {
        const dur = len * (BEAT / 3) * 0.92;
        brass(ctx, brassBus, c.voicing, tri(k), dur, loud ? 0.6 : 0.5, loud ? 0.7 : 0.55);
        brass(ctx, brassBus, [c.voicing[0] - 12, c.voicing[2] - 12], tri(k), dur, loud ? 0.7 : 0.5, 0.4);
        drums.kick(tri(k), loud ? 0.6 : 0.4);
        drums.snare(tri(k), loud ? 0.55 : 0.35);
        if (loud || len >= 3) drums.crash(tri(k), loud ? 0.5 : 0.35);
      }
    };

    return (barInfo, at) => {
      const c = barInfo.chord;
      const n = barInfo.number;
      const i = barInfo.index;
      const tri = (k: number) => at((k * 4) / 3);
      const lead = BARS[n].lead;

      switch (barInfo.style) {
        case 'count':
          for (const k of [0, 3, 6, 9]) drums.chick(tri(k), 0.7);
          return;

        case 'intro':
          walk(n, c, tri, true);
          swing(n, tri, 0.8);
          kicks(lead, c, tri, false);
          if (i === 3) for (let k = 3; k < 12; k++) drums.snare(tri(k), 0.15 + k * 0.03);
          return;

        case 'head':
        case 'solo':
        case 'vibes':
          walk(n, c, tri);
          swing(n, tri, barInfo.style === 'vibes' ? 0.8 : 1);
          comp(n, c, tri, barInfo.style === 'vibes' ? 0.4 : 0.5);
          kicks(lead, c, tri, false);
          if (i === 0) drums.crash(tri(0), 0.4);
          // Fondos de los metales durante el solo de saxofón.
          if (barInfo.style === 'solo' && i >= 4 && i < 11) brass(ctx, brassBus, c.voicing, tri(0), BAR * 0.95, 0.45, 0.2);
          return;

        case 'drums':
          // Solo de batería: tresillos en la tarola con acentos, bombo y platillos.
          for (let k = 0; k < 12; k++) {
            const accent = (k + i) % 3 === 0;
            drums.snare(tri(k), accent ? 0.75 : 0.3 + i * 0.1);
            if (accent) drums.kick(tri(k), 0.6);
          }
          drums.crash(tri(i === 0 ? 0 : 6), 0.5);
          return;

        case 'shout':
          walk(n, c, tri);
          swing(n, tri, 1.25);
          comp(n, c, tri, 0.55);
          kicks(lead, c, tri, true);
          if (i % 4 === 0) drums.crash(tri(0), 0.55);
          if (i === 10) for (let k = 8; k < 12; k++) drums.snare(tri(k), 0.4 + (k - 8) * 0.12);
          return;

        case 'tag':
          if (i < 2) {
            walk(n, c, tri);
            swing(n, tri, 1);
            comp(n, c, tri, 0.5);
            kicks(lead, c, tri, false);
            return;
          }
          if (i === 2) {
            // Acorde largo con redoble creciente.
            kicks(lead, c, tri, true);
            walkingBass(ctx, bass, fold(c.bass), tri(0), BAR);
            for (let k = 0; k < 12; k++) drums.snare(tri(k), 0.15 + k * 0.05);
            for (const note of c.voicing) pianoNote(ctx, pianoBus, note, tri(0), BAR, 0.6);
            return;
          }
          kicks(lead, c, tri, true);
          walkingBass(ctx, bass, fold(c.bass), tri(9), BAR);
          drums.crash(tri(9), 0.7);
          for (const note of [...c.voicing, 72]) pianoNote(ctx, pianoBus, note, tri(9), BAR, 0.7);
          return;

        case 'outro':
          return;
      }
    };
  },

  setupLead(ctx) {
    const out = gainNode(ctx, 1, ctx.destination);
    const room = reverb(ctx, 2, 0.3, out);
    const withRoom = (level: number, send: number) => {
      const g = gainNode(ctx, level, out);
      g.connect(gainNode(ctx, send, room));
      return g;
    };
    const sax = saxLead(ctx, withRoom(0.6, 0.35));
    const vibes = vibesLead(ctx, withRoom(0.65, 0.5));
    const trumpets = brassLead(ctx, withRoom(1.8, 0.35));

    return (midi, t, dur, poly) => {
      const style = styleAt(t);
      if (style === 'vibes') return vibes(midi, t, dur, poly);
      // El saxofón no toca acordes: los golpes de acordes son de las trompetas.
      if (style === 'shout' || poly > 1) return trumpets(midi, t, dur, poly);
      return sax(midi, t, dur, poly);
    };
  },
});
