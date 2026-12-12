import { compressor, defineSynthSong, filter, gainNode, type ChordBase, type Section } from '../audio/synth/core';
import { acidLead, BreakKit, ePianoLead, impact, pad, pluckSynthLead, reese, riser } from '../audio/synth/electronic';
import { reverb } from '../audio/synth/orchestra';
import { m, rep, section, type BarData } from './compose';

// Drum & bass original en fa menor a 174 BPM (i–VI–VII–v). Intro de arpegios con los breaks
// filtrados, un build con redoble y riser, el primer drop con bajo reese y riffs de stabs, un
// breakdown con piano eléctrico, y un segundo drop con una línea acid tipo 303 que salta de
// octava, repite notas y se desliza entre ellas.

const BPM = 174;
const STEP = 60 / BPM / 4;
const BAR = 16 * STEP;

type ChordName = 'Fm' | 'Db' | 'Eb' | 'Cm';
type Style = 'count' | 'intro' | 'build' | 'dropA' | 'breakdown' | 'acidBuild' | 'dropB' | 'outro';

interface Chord extends ChordBase {
  /** Nota del sub (el reese suena una octava arriba). */
  bass: number;
  pad: readonly number[];
  /** Fundamental de la línea acid y las alturas de cada carril sobre ella. */
  acidRoot: number;
  acid: readonly [number, number, number, number];
}

const MINOR = [0, 3, 7, 12] as const;
const MAJOR = [0, 4, 7, 12] as const;

const CHORDS: Record<ChordName, Chord> = {
  Fm: { bass: 29, pad: [56, 60, 63, 67], lead: [65, 68, 72, 77], acidRoot: 53, acid: MINOR },
  Db: { bass: 25, pad: [56, 60, 63, 65], lead: [61, 65, 68, 73], acidRoot: 49, acid: MAJOR },
  Eb: { bass: 27, pad: [55, 58, 62, 65], lead: [63, 67, 70, 75], acidRoot: 51, acid: MAJOR },
  Cm: { bass: 24, pad: [51, 55, 58, 62], lead: [60, 63, 67, 72], acidRoot: 48, acid: MINOR },
};

/** Compás acid: cada carril es una nota fija sobre la fundamental (fundamental, tercera, quinta, octava). */
function acid(c: ChordName, lead: string): BarData {
  const { acidRoot, acid: offs } = CHORDS[c];
  return m(lead, [...lead].filter((ch) => '0123'.includes(ch)).map((ch) => acidRoot + offs[Number(ch)]));
}

// ───────────────────────────── Secciones ─────────────────────────────

const PROG: readonly ChordName[] = ['Fm', 'Db', 'Eb', 'Cm'];
const DROP_PROG: readonly ChordName[] = ['Fm', 'Fm', 'Db', 'Db', 'Eb', 'Eb', 'Cm', 'Cm'];

const COUNT: Section<ChordName, Style> = { style: 'count', chords: ['Fm'], lead: ['................'] };

/** Arpegios del sinte: escaleras de corcheas y luego grupos de tres que cruzan el compás. */
const INTRO = section<ChordName, Style>('intro', [...PROG, ...PROG], [
  m('0.1.2.3.0.1.2.3.', [65, 68, 72, 77, 65, 68, 72, 77]),
  m('3.2.1.0.3.2.1.0.', [73, 68, 65, 61, 73, 68, 65, 61]),
  m('0.1.2.3.0.1.2.3.', [63, 67, 70, 75, 63, 67, 70, 75]),
  m('3.2.1.0.1---2---', [72, 67, 63, 60, 63, 67]),
  m('0.120.120.120.12', rep([65, 68, 72], 4)),
  m('3.213.213.213.21', rep([73, 68, 65], 4)),
  m('0.120.120.120.12', rep([63, 67, 70], 4)),
  m('0123012301230123', rep([60, 63, 67, 72], 4)),
]);

/** Build: los arpegios se aceleran y suben hasta el acorde que cae en el drop. */
const BUILD = section<ChordName, Style>('build', PROG, [
  m('0.1.2.3.0.1.2.3.', [65, 68, 72, 77, 68, 72, 77, 80]),
  m('0.120.120.120.12', [61, 65, 68, 65, 68, 73, 68, 73, 77, 73, 77, 80]),
  m('0123012301230123', [63, 67, 70, 75, 67, 70, 75, 79, 70, 75, 79, 82, 75, 79, 82, 87]),
  m('01230123f-------', [60, 63, 67, 72, 75, 79, 84, 87]),
]);

/** Riff del drop: tres stabs a puntillo y una caída en semicorcheas. */
const riff = (pitches: readonly number[], dense = false) => m(dense ? 'c.cc..c.3.2.1210' : 'c..c..c.3.2.1210', pitches);
/** Respuesta: nota grave repetida, salto de octava y acordes. */
const answer = (root: number, run = false) =>
  run ? m('0.00.3.0.0123f--', [root, root, root, root + 12, root, root, root + 3, root + 7, root + 12]) : m('0.00.3.0..e-f---', [root, root, root, root + 12, root]);

const DROP_A = section<ChordName, Style>('dropA', [...DROP_PROG, ...DROP_PROG], [
  riff([80, 77, 75, 77, 75, 72]),
  answer(65),
  riff([80, 77, 73, 77, 73, 68]),
  answer(61),
  riff([82, 79, 75, 79, 75, 70]),
  answer(63),
  riff([79, 75, 72, 75, 72, 67]),
  m('0123012301230123', [60, 63, 67, 72, 63, 67, 72, 75, 67, 72, 75, 79, 72, 75, 79, 84]),
  riff([80, 77, 75, 77, 75, 72], true),
  answer(65, true),
  riff([80, 77, 73, 77, 73, 68], true),
  answer(61, true),
  riff([82, 79, 75, 79, 75, 70], true),
  answer(63, true),
  riff([79, 75, 72, 75, 72, 67], true),
  m('01230123f-------', [60, 63, 67, 72, 75, 79, 84, 87]),
]);

/** Breakdown: melodía lenta del piano eléctrico, con notas largas. */
const BREAKDOWN = section<ChordName, Style>('breakdown', ['Db', 'Eb', 'Fm', 'Fm', 'Db', 'Eb', 'Cm', 'Cm'], [
  m('2---1-0-1-------', [68, 65, 61, 65]),
  m('2---3-2-1-------', [70, 75, 70, 67]),
  m('3-------2-1-0---', [77, 72, 68, 65]),
  m('d---------------'),
  m('2---1-0-1-2-3---', [68, 65, 61, 65, 68, 73]),
  m('3---2-3-2-1-0---', [75, 70, 75, 70, 67, 63]),
  m('0-1-2-3-0-1-2-3-', [60, 63, 67, 72, 63, 67, 72, 75]),
  m('f---------------'),
]);

/** Entra la línea acid sobre el pedal de fa: la nota repetida se acelera y trepa. */
const ACID_BUILD = section<ChordName, Style>('acidBuild', ['Fm'], [
  acid('Fm', '0.0.0.0.0.0.0.0.'),
  acid('Fm', '0.0.0.0.00000000'),
  acid('Fm', '0000111122223333'),
  acid('Fm', '00112233f-------'),
]);

const AC_A = '0.03.0.20.3.0.21';
const AC_B = '00.300.30-2-1.0.';
const AC_C = '0.3.03.30.3.0123';
const AC_D = '0000.3.3.2.2.1-0';

const DROP_B = section<ChordName, Style>(
  'dropB',
  [...DROP_PROG, ...DROP_PROG],
  [
    acid('Fm', AC_A),
    acid('Fm', AC_B),
    acid('Db', AC_A),
    acid('Db', AC_C),
    acid('Eb', AC_A),
    acid('Eb', AC_B),
    acid('Cm', AC_D),
    acid('Cm', AC_C),
    acid('Fm', AC_B),
    acid('Fm', AC_C),
    acid('Db', AC_A),
    acid('Db', AC_D),
    acid('Eb', AC_C),
    acid('Eb', AC_B),
    acid('Cm', AC_D),
    acid('Cm', '0123012301230123'),
  ],
  true,
);

const OUTRO: Section<ChordName, Style> = {
  style: 'outro',
  chords: ['Fm'],
  lead: ['f---------------', '................', '................', '................'],
};

const SECTIONS = [COUNT, INTRO, BUILD, DROP_A, BREAKDOWN, ACID_BUILD, DROP_B, OUTRO];

const BAR_STYLES = SECTIONS.flatMap((s) => s.lead.map(() => s.style));
const styleAt = (t: number): Style => BAR_STYLES[Math.min(BAR_STYLES.length - 1, Math.floor(t / BAR + 1e-6))];

// ───────────────────────────── Acompañamiento ─────────────────────────────

/** Break de dos pasos: [semicorchea, golpe, intensidad]. */
const BREAK: readonly (readonly ['k' | 's' | 'g', number, number])[] = [
  ['k', 0, 1],
  ['s', 4, 1],
  ['g', 7, 0.25],
  ['g', 9, 0.2],
  ['k', 10, 0.95],
  ['s', 12, 1],
  ['g', 14, 0.3],
];

export const pulsoSubterraneo = defineSynthSong<ChordName, Style, Chord>({
  id: 'pulso-subterraneo',
  title: 'Pulso Subterráneo',
  subtitle: `Drum & bass sintético original · ${BPM} BPM · muy difícil`,
  bpm: BPM,
  chords: CHORDS,
  sections: SECTIONS,

  setupBacking(ctx) {
    const master = compressor(ctx, gainNode(ctx, 0.8, ctx.destination));
    const room = reverb(ctx, 3, 0.35, master);
    const bus = (level: number, send: number) => {
      const g = gainNode(ctx, level, master);
      g.connect(gainNode(ctx, send, room));
      return g;
    };
    const drumBus = bus(0.8, 0.12);
    const kit = new BreakKit(ctx, drumBus);
    // Breaks filtrados para la intro.
    const muffled = filter(ctx, 'lowpass', 900);
    muffled.connect(drumBus);
    const filtered = new BreakKit(ctx, muffled);
    const bassBus = gainNode(ctx, 0.9, master);
    const padBus = bus(0.8, 0.8);
    const fxBus = bus(0.6, 0.5);

    const breakBar = (k: BreakKit, at: (s: number) => number, fill: boolean, level = 1) => {
      for (const [type, s, v] of BREAK) {
        if (fill && s >= 12) continue;
        if (type === 'k') k.kick(at(s), v * level);
        else k.snare(at(s), v * level);
      }
      for (let s = 0; s < 16; s++) {
        if (s % 2 === 0) k.hat(at(s), 0.32 * level, s === 6);
        else k.hat(at(s), 0.12 * level);
      }
      if (fill) for (let s = 12; s < 16; s++) k.snare(at(s), (0.45 + (s - 12) * 0.15) * level);
    };

    return (barInfo, at) => {
      const c = barInfo.chord;
      const i = barInfo.index;
      switch (barInfo.style) {
        case 'count':
          for (const s of [0, 4, 8, 12]) kit.hat(at(s), 0.6, s === 12);
          return;

        case 'intro':
          pad(ctx, padBus, c.pad, at(0), BAR, 0.8, 1200 + i * 200);
          if (i >= 4) {
            breakBar(filtered, at, false, 0.8);
            reese(ctx, bassBus, c.bass, at(0), BAR * 0.98, 0.35);
          }
          return;

        case 'build': {
          pad(ctx, padBus, c.pad, at(0), BAR, 0.9, 2500);
          if (i === 0) riser(ctx, fxBus, at(0), BAR * 4 - STEP * 8, 0.8);
          // Redoble que se acelera: negras, corcheas, semicorcheas, y un silencio antes del drop.
          const every = [4, 2, 1, 1][i];
          const end = i === 3 ? 8 : 16;
          for (let s = 0; s < end; s += every) kit.snare(at(s), 0.35 + (i * 16 + s) / 64 * 0.6);
          if (i < 2) for (const s of [0, 8]) kit.kick(at(s), 0.8);
          reese(ctx, bassBus, c.bass, at(0), i === 3 ? STEP * 8 : BAR * 0.98, 0.5);
          return;
        }

        case 'dropA':
          if (i === 0 || i === 8) impact(ctx, fxBus, at(0));
          if (i % 4 === 0) kit.crash(at(0), 0.55);
          breakBar(kit, at, i % 4 === 3);
          if (i % 2 === 0) reese(ctx, bassBus, c.bass, at(0), BAR * 2 - STEP * 0.5, 1, BPM / 60 / 2);
          pad(ctx, padBus, c.pad, at(0), BAR, 0.45, 1800);
          return;

        case 'breakdown':
          pad(ctx, padBus, c.pad, at(0), BAR, 1.1, 3200);
          reese(ctx, bassBus, c.bass, at(0), BAR * 0.98, 0.3);
          if (i >= 4) for (let s = 0; s < 16; s += 2) kit.hat(at(s), 0.06 + i * 0.02);
          if (i === 7) riser(ctx, fxBus, at(0), BAR, 0.5);
          return;

        case 'acidBuild':
          pad(ctx, padBus, c.pad, at(0), BAR, 0.7, 1500 + i * 600);
          if (i === 0) riser(ctx, fxBus, at(0), BAR * 4 - STEP * 8, 0.9);
          for (const s of [0, 4, 8, 12]) kit.kick(at(s), i === 3 && s >= 8 ? 0 : 0.85);
          for (let s = 0; s < (i === 3 ? 8 : 16); s += i < 2 ? 2 : 1) kit.snare(at(s), 0.3 + i * 0.12);
          return;

        case 'dropB':
          if (i === 0 || i === 8) impact(ctx, fxBus, at(0));
          if (i % 4 === 0) kit.crash(at(0), 0.6);
          breakBar(kit, at, i % 4 === 3);
          kit.kick(at(7), 0.6);
          if (i % 2 === 0) reese(ctx, bassBus, c.bass, at(0), BAR * 2 - STEP * 0.5, 1, BPM / 60);
          pad(ctx, padBus, c.pad, at(0), BAR, 0.4, 1500);
          return;

        case 'outro':
          if (i > 0) return;
          impact(ctx, fxBus, at(0));
          kit.crash(at(0), 0.6);
          kit.kick(at(0));
          reese(ctx, bassBus, c.bass, at(0), BAR * 1.5, 0.8);
          pad(ctx, padBus, c.pad, at(0), BAR * 3, 1, 2600);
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
    const pluck = pluckSynthLead(ctx, withRoom(1.8, 0.4), STEP * 3);
    const keys = ePianoLead(ctx, withRoom(0.85, 0.6));
    const acidLine = acidLead(ctx, withRoom(0.8, 0.2), STEP * 3, STEP * 1.5);

    return (midi, t, dur, poly) => {
      switch (styleAt(t)) {
        case 'breakdown':
          return keys(midi, t, dur, poly);
        case 'acidBuild':
        case 'dropB':
          return acidLine(midi, t, dur, poly);
        default:
          return pluck(midi, t, dur, poly);
      }
    };
  },
});
