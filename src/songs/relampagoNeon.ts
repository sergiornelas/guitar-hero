import { defineSynthSong, type ChordBase, type Section } from '../audio/synth/core';
import { bassNote, createRockRig, powerChord, rockLead } from '../audio/synth/rock';

// Speed metal original: escaleras de semicorcheas J-K-L-Ñ / Ñ-L-K-J
// casi siempre en notas blancas (sin rasgueo), cortadas por acordes que sí hay que rasguear.

const BPM = 160;
const STEP = 60 / BPM / 4;

type ChordName = 'Em' | 'C' | 'D' | 'Am' | 'B';
type Style = 'count' | 'intro' | 'verse' | 'chorus' | 'solo' | 'bridge' | 'outro';

interface Chord extends ChordBase {
  bass: number;
  power: number;
}

const CHORDS: Record<ChordName, Chord> = {
  Em: { bass: 40, power: 40, lead: [64, 67, 71, 76] },
  C: { bass: 36, power: 48, lead: [64, 67, 72, 76] },
  D: { bass: 38, power: 50, lead: [66, 69, 74, 78] },
  Am: { bass: 45, power: 45, lead: [64, 69, 72, 76] },
  B: { bass: 35, power: 47, lead: [63, 66, 71, 75] },
};

type MetalSection = Section<ChordName, Style>;

const COUNT: MetalSection = { style: 'count', chords: ['Em'], lead: ['................'] };

const INTRO: MetalSection = {
  style: 'intro',
  hopo: true,
  chords: ['Em', 'Em', 'C', 'B'],
  lead: ['0123012301230123', '3210321032103210', '0123321001233210', 'c-------c-------'],
};

const VERSE: MetalSection = {
  style: 'verse',
  hopo: true,
  chords: ['Em', 'C', 'Am', 'B', 'Em', 'C', 'Am', 'B'],
  lead: [
    'a...0123a...3210',
    'b...0123b...3210',
    'a...0123a...3210',
    'c---3210c---0123',
    'a...0123a...3210',
    'b...0123b...3210',
    '0123012332103210',
    'e-------c-------',
  ],
};

const CHORUS: MetalSection = {
  style: 'chorus',
  hopo: true,
  chords: ['C', 'D', 'Em', 'Em', 'C', 'D', 'B', 'B'],
  lead: [
    'a---0123b---3210',
    'c---3210b---0123',
    'a---0123b---3210',
    'c-------0123----',
    'a---0123b---3210',
    'c---3210b---0123',
    'd---0123e---3210',
    'c---------------',
  ],
};

const SOLO: MetalSection = {
  style: 'solo',
  hopo: true,
  chords: ['Am', 'Em', 'Am', 'B', 'Am', 'Em', 'C', 'B'],
  lead: [
    '0123012301230123',
    '3210321032103210',
    '0123321001233210',
    '3210012332100123',
    '0101232301012323',
    '3232101032321010',
    '0123012332103210',
    'c-------3210----',
  ],
};

/** Respiro: acordes rasgueados a medio tiempo, sin notas blancas. */
const BRIDGE: MetalSection = {
  style: 'bridge',
  chords: ['Em', 'C', 'D', 'B'],
  lead: ['a.a.a...c.c.c...', 'b.b.b...e.e.e...', 'a.a.a...c.c.c...', 'f---------------'],
};

const SOLO_FINAL: MetalSection = {
  style: 'solo',
  hopo: true,
  chords: ['Em', 'C', 'D', 'B', 'Em', 'C', 'B', 'B'],
  lead: [
    '0123321001233210',
    '0123012301230123',
    '3210321032103210',
    '0123012332103210',
    '0123321001233210',
    '3210012332100123',
    '0123012301230123',
    '3210321032103210',
  ],
};

const OUTRO: MetalSection = {
  style: 'outro',
  hopo: true,
  chords: ['Em', 'Em'],
  lead: ['0123012301230123', 'c---------------'],
};

export const relampagoNeon = defineSynthSong<ChordName, Style, Chord>({
  id: 'relampago-neon',
  title: 'Relámpago de Neón',
  subtitle: `Speed metal sintético original · ${BPM} BPM · difícil`,
  bpm: BPM,
  chords: CHORDS,
  sections: [COUNT, INTRO, VERSE, CHORUS, SOLO, BRIDGE, VERSE, CHORUS, SOLO_FINAL, OUTRO],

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
          for (let s = 0; s < 16; s += 2) kit.kick(at(s), 0.85);
          for (let s = 0; s < 16; s += 2) kit.hat(at(s), 0.2);
          powerChord(ctx, open, c.power, at(0), STEP * 8, false);
          powerChord(ctx, open, c.power, at(8), STEP * 8, false);
          for (const s of [0, 4, 8, 12]) bassNote(ctx, bass, c.bass, at(s), STEP * 3.5);
          break;

        case 'verse':
          // Galope: corchea + dos semicorcheas, en palm mute, con el bombo doblándolo.
          if (bar.index === 0) kit.crash(at(0), 0.5);
          for (let beat = 0; beat < 16; beat += 4) {
            for (const s of [beat, beat + 2, beat + 3]) {
              kit.kick(at(s), 0.75);
              powerChord(ctx, mute, c.power, at(s), STEP, true);
            }
            if (!fill || beat < 12) kit.hat(at(beat), 0.24);
            bassNote(ctx, bass, c.bass, at(beat), STEP * 1.8);
            bassNote(ctx, bass, c.bass, at(beat + 2), STEP * 1.8);
          }
          break;

        case 'chorus':
          if (bar.index % 4 === 0) kit.crash(at(0), 0.55);
          for (let s = 0; s < 16; s += 2) kit.kick(at(s), 0.8);
          for (const s of [2, 6, 10, 14]) if (!fill || s < 12) kit.hat(at(s), 0.22, true);
          for (let s = 0; s < 16; s += 2) bassNote(ctx, bass, c.bass, at(s), STEP * 1.8);
          powerChord(ctx, open, c.power, at(0), STEP * 8, false);
          powerChord(ctx, open, c.power, at(8), STEP * 8, false);
          break;

        case 'solo':
          // Doble bombo en semicorcheas.
          if (bar.index % 4 === 0) kit.crash(at(0), 0.55);
          for (let s = 0; s < 16; s++) kit.kick(at(s), s % 2 === 0 ? 0.8 : 0.6);
          for (let s = 0; s < 16; s += 2) kit.hat(at(s), 0.18);
          for (let s = 0; s < 16; s += 2) bassNote(ctx, bass, c.bass, at(s), STEP * 1.8);
          powerChord(ctx, open, c.power, at(0), STEP * 8, false);
          powerChord(ctx, open, c.power, at(8), STEP * 8, false);
          break;

        case 'bridge':
          // Medio tiempo: bombo en 1, tarola en 3.
          kit.crash(at(0), 0.4);
          kit.kick(at(0));
          kit.kick(at(6), 0.7);
          kit.snare(at(8));
          for (let s = 0; s < 16; s += 4) kit.hat(at(s), 0.2, true);
          bassNote(ctx, bass, c.bass, at(0), STEP * 7);
          bassNote(ctx, bass, c.bass, at(8), STEP * 7);
          powerChord(ctx, open, c.power, at(0), STEP * (bar.last ? 16 : 8), false);
          if (!bar.last) powerChord(ctx, open, c.power, at(8), STEP * 8, false);
          else for (const s of [12, 13, 14, 15]) kit.snare(at(s), 0.5 + (s - 12) * 0.15);
          return;

        case 'outro':
          kit.crash(at(0), 0.6);
          kit.kick(at(0));
          if (bar.index === 0) {
            for (let s = 0; s < 16; s++) kit.kick(at(s), 0.7);
            for (const s of [4, 12]) kit.snare(at(s));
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

  setupLead: (ctx) => rockLead(ctx, STEP * 3),
});
