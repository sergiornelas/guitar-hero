import { defineSynthSong, type ChordBase, type Section } from '../audio/synth/core';
import { bassNote, createRockRig, powerChord, rockLead } from '../audio/synth/rock';

// Metal extremo original en la menor, la canción más difícil: trinos y saltos en notas blancas,
// estrofas de doble púa rasgueadas, acordes a destiempo y una sección con blast beat.

const BPM = 184;
const STEP = 60 / BPM / 4;

type ChordName = 'Am' | 'F' | 'G' | 'E' | 'Dm';
type Style = 'count' | 'intro' | 'verse' | 'pre' | 'chorus' | 'blast' | 'solo' | 'outro';

interface Chord extends ChordBase {
  bass: number;
  power: number;
}

const CHORDS: Record<ChordName, Chord> = {
  Am: { bass: 45, power: 45, lead: [64, 69, 72, 76] },
  F: { bass: 41, power: 41, lead: [65, 69, 72, 77] },
  G: { bass: 43, power: 43, lead: [67, 71, 74, 79] },
  E: { bass: 40, power: 40, lead: [64, 68, 71, 76] },
  Dm: { bass: 38, power: 38, lead: [62, 65, 69, 74] },
};

type ExtremeSection = Section<ChordName, Style>;

const COUNT: ExtremeSection = { style: 'count', chords: ['Am'], lead: ['................'] };

const INTRO: ExtremeSection = {
  style: 'intro',
  hopo: true,
  chords: ['Am', 'F', 'G', 'E'],
  lead: ['0101010123232323', '3232323210101010', '0202131302021313', 'f---e---d---c---'],
};

/** Pares de semicorcheas rasgueadas que vuelven siempre a la nota pedal. */
const VERSE: ExtremeSection = {
  style: 'verse',
  chords: ['Am', 'Am', 'F', 'E', 'Am', 'Am', 'Dm', 'E'],
  lead: [
    '01.210.301.210.3',
    '01.210.301.2a...',
    '32.123.032.123.0',
    '32.123.032.1c...',
    '01.210.301.210.3',
    '01.210.301.2b...',
    '0.1.2.3.2.1.0.1.',
    'f-------e-------',
  ],
};

/** Acordes a destiempo antes del coro. */
const PRE: ExtremeSection = {
  style: 'pre',
  chords: ['F', 'G', 'F', 'E'],
  lead: ['a..b..c..b..a.c.', 'e..d..f..d..e.b.', 'a..b..c..b..a.c.', 'f..c..a..b..e.d.'],
};

const CHORUS: ExtremeSection = {
  style: 'chorus',
  hopo: true,
  chords: ['Am', 'F', 'G', 'E', 'Am', 'F', 'Dm', 'E'],
  lead: [
    'a---0123c---3210',
    'e---3210d---0123',
    'a---0123c---3210',
    'f-------0312----',
    'a---0123c---3210',
    'e---3210d---0123',
    'b---0213e---3120',
    'f---------------',
  ],
};

/** Blast beat: saltos cruzados a toda velocidad. */
const BLAST: ExtremeSection = {
  style: 'blast',
  hopo: true,
  chords: ['Am', 'F', 'Dm', 'E'],
  lead: ['0312031203120312', '2130213021302130', '0312031230213021', 'f.c.f.c.a.b.a.b.'],
};

/** Solo con nota pedal: vuelve siempre al mismo carril entre saltos. */
const SOLO: ExtremeSection = {
  style: 'solo',
  hopo: true,
  chords: ['Am', 'G', 'F', 'E', 'Am', 'G', 'Dm', 'E'],
  lead: [
    '1020302010203020',
    '2313031323130313',
    '1020302010203020',
    '2313031323130313',
    '0213021302130213',
    '3120312031203120',
    '0123123023013012',
    'f-------f-------',
  ],
};

const OUTRO: ExtremeSection = {
  style: 'outro',
  hopo: true,
  chords: ['Am', 'Am'],
  lead: ['0101232301012323', 'f---------------'],
};

export const furiaVolcanica = defineSynthSong<ChordName, Style, Chord>({
  id: 'furia-volcanica',
  title: 'Furia Volcánica',
  subtitle: `Metal extremo sintético original · ${BPM} BPM · la más difícil`,
  bpm: BPM,
  chords: CHORDS,
  sections: [COUNT, INTRO, VERSE, PRE, CHORUS, BLAST, VERSE, PRE, CHORUS, SOLO, BLAST, CHORUS, OUTRO],

  setupBacking(ctx) {
    const { kit, bass, open, mute } = createRockRig(ctx);

    return (bar, at) => {
      const c = bar.chord;
      const fill = bar.last && (bar.style === 'verse' || bar.style === 'chorus');

      switch (bar.style) {
        case 'count':
          for (const s of [0, 4, 8, 12]) kit.stick(at(s));
          return;

        case 'intro':
          if (bar.index === 0) kit.crash(at(0), 0.55);
          for (let s = 0; s < 16; s++) kit.kick(at(s), s % 2 === 0 ? 0.8 : 0.55);
          for (let s = 0; s < 16; s += 4) kit.hat(at(s), 0.2);
          powerChord(ctx, open, c.power, at(0), STEP * 8, false);
          powerChord(ctx, open, c.power, at(8), STEP * 8, false);
          for (const s of [0, 4, 8, 12]) bassNote(ctx, bass, c.bass, at(s), STEP * 3.5);
          break;

        case 'verse':
          // Ritmo skank: bombo y tarola alternados en corcheas, guitarra en semicorcheas muteadas.
          if (bar.index % 4 === 0) kit.crash(at(0), 0.5);
          for (let s = 0; s < 16; s += 4) {
            kit.kick(at(s), 0.85);
            if (!fill || s < 12) kit.snare(at(s + 2), 0.7);
          }
          for (let s = 0; s < 16; s += 2) kit.hat(at(s), 0.18);
          for (let s = 0; s < 16; s++) powerChord(ctx, mute, c.power, at(s), STEP, true);
          for (let s = 0; s < 16; s += 2) bassNote(ctx, bass, c.bass, at(s), STEP * 1.8);
          if (fill) for (const s of [13, 14, 15]) kit.snare(at(s), 0.45 + (s - 13) * 0.2);
          return;

        case 'pre':
          // Golpes a destiempo junto con los acordes de la línea.
          if (bar.index === 0) kit.crash(at(0), 0.55);
          for (const s of [0, 3, 6, 9, 12, 14]) {
            kit.kick(at(s));
            powerChord(ctx, open, c.power, at(s), STEP * (s >= 12 ? 2 : 3), false);
            bassNote(ctx, bass, c.bass, at(s), STEP * 1.8);
          }
          for (let s = 0; s < 16; s += 2) kit.hat(at(s), 0.2, s % 4 === 2);
          if (bar.last) for (let s = 8; s < 16; s++) kit.snare(at(s), 0.4 + (s - 8) * 0.07);
          else kit.snare(at(8));
          return;

        case 'chorus':
          if (bar.index % 2 === 0) kit.crash(at(0), 0.55);
          for (let s = 0; s < 16; s++) kit.kick(at(s), s % 2 === 0 ? 0.8 : 0.6);
          for (const s of [2, 6, 10, 14]) kit.hat(at(s), 0.22, true);
          for (let s = 0; s < 16; s += 2) bassNote(ctx, bass, c.bass, at(s), STEP * 1.8);
          powerChord(ctx, open, c.power, at(0), STEP * 8, false);
          powerChord(ctx, open, c.power, at(8), STEP * 8, false);
          break;

        case 'blast':
          // Blast beat: bombo en semicorcheas, tarola en cada corchea y platillo cada medio compás.
          kit.crash(at(0), 0.5);
          kit.crash(at(8), 0.35);
          for (let s = 0; s < 16; s++) kit.kick(at(s), 0.7);
          for (let s = 1; s < 16; s += 2) kit.snare(at(s), 0.55);
          for (let s = 0; s < 16; s += 2) powerChord(ctx, mute, c.power, at(s), STEP, true);
          for (let s = 0; s < 16; s += 2) bassNote(ctx, bass, c.bass, at(s), STEP * 1.8);
          return;

        case 'solo':
          if (bar.index % 4 === 0) kit.crash(at(0), 0.55);
          for (let s = 0; s < 16; s++) kit.kick(at(s), s % 2 === 0 ? 0.8 : 0.6);
          for (let s = 0; s < 16; s += 2) kit.hat(at(s), 0.18);
          for (let s = 0; s < 16; s += 2) bassNote(ctx, bass, c.bass, at(s), STEP * 1.8);
          powerChord(ctx, open, c.power, at(0), STEP * 8, false);
          powerChord(ctx, open, c.power, at(8), STEP * 8, false);
          break;

        case 'outro':
          kit.crash(at(0), 0.6);
          kit.kick(at(0));
          if (bar.index === 0) {
            for (let s = 0; s < 16; s++) kit.kick(at(s), 0.7);
            for (let s = 1; s < 16; s += 2) kit.snare(at(s), 0.5);
            bassNote(ctx, bass, c.bass, at(0), STEP * 16);
            powerChord(ctx, open, c.power, at(0), STEP * 16, false);
          } else {
            bassNote(ctx, bass, c.bass, at(0), STEP * 20);
            powerChord(ctx, open, c.power, at(0), STEP * 24, false);
          }
          return;
      }

      // Tarola en 2 y 4 (y redoble al cerrar sección).
      for (const s of [4, 12]) kit.snare(at(s));
      if (fill) for (const s of [13, 14, 15]) kit.snare(at(s), 0.45 + (s - 13) * 0.2);
    };
  },

  setupLead: (ctx) => rockLead(ctx, STEP * 2),
});
