import { defineSynthSong, type ChordBase, type Section } from '../audio/synth/core';
import { bassNote, createRockRig, powerChord, rockLead } from '../audio/synth/rock';

// Pista de rock original: guitarra principal con distorsión, power chords, bajo y batería.

const BPM = 140;
const STEP = 60 / BPM / 4;

type ChordName = 'Em' | 'C' | 'G' | 'D' | 'Am' | 'B';
type Style = 'count' | 'intro' | 'verse' | 'chorus' | 'solo' | 'outro';

interface Chord extends ChordBase {
  bass: number;
  power: number;
}

const CHORDS: Record<ChordName, Chord> = {
  Em: { bass: 40, power: 52, lead: [64, 67, 71, 76] },
  C: { bass: 36, power: 48, lead: [60, 64, 67, 72] },
  G: { bass: 43, power: 55, lead: [62, 67, 71, 74] },
  D: { bass: 38, power: 50, lead: [62, 66, 69, 74] },
  Am: { bass: 45, power: 57, lead: [60, 64, 69, 72] },
  B: { bass: 35, power: 47, lead: [63, 66, 71, 75] },
};

type RockSection = Section<ChordName, Style>;

const COUNT: RockSection = { style: 'count', chords: ['Em'], lead: ['................'] };

const INTRO: RockSection = {
  style: 'intro',
  chords: ['Em', 'C', 'G', 'D'],
  lead: ['0---1---2---3---', '3---2---1---0---', '0---1---2---3---', 'c-------c---3-2-'],
};

const VERSE: RockSection = {
  style: 'verse',
  chords: ['Em', 'C', 'G', 'D', 'Em', 'C', 'G', 'D'],
  lead: [
    '0.0.1.0.2.0.1.0.',
    '0.0.1.0.2.0.3.2.',
    '1.1.2.1.3.1.2.1.',
    '2.1.0.1.2---3---',
    '0.0.1.0.2.0.1.0.',
    '0.0.1.0.2.0.3.2.',
    '1.1.2.1.3.2.1.0.',
    'a-------b---c---',
  ],
};

const CHORUS: RockSection = {
  style: 'chorus',
  chords: ['C', 'G', 'D', 'Em', 'C', 'G', 'D', 'D'],
  lead: [
    'a---..1.2---..1.',
    'b---..2.3---..2.',
    'c---..2.1---0---',
    'a-------..1.2.3.',
    'a---..1.2---..1.',
    'b---..2.3---..2.',
    'c---..2.1---2---',
    'e-------c-------',
  ],
};

const SOLO: RockSection = {
  style: 'solo',
  hopo: true,
  chords: ['Am', 'Em', 'Am', 'B', 'Am', 'Em', 'C', 'B'],
  lead: [
    '0.1.2.3.2.1.0123',
    '3.2.1.0.1.2.3210',
    '0.1.0.1.2.3.2.3.',
    '3.2.3.2.1.0.1012',
    '0.2.1.3.0.2.1.3.',
    '3.1.2.0.3.1.2.0.',
    '0.1.2.3.0123-...',
    'c-------3-2-1-0-',
  ],
};

const OUTRO: RockSection = {
  style: 'outro',
  chords: ['Em', 'Em'],
  lead: ['a---b---c-------', '----------------'],
};

export const rockPractice = defineSynthSong<ChordName, Style, Chord>({
  id: 'rock-practica',
  title: 'Pista de práctica',
  subtitle: `Rock sintético original · ${BPM} BPM`,
  bpm: BPM,
  chords: CHORDS,
  sections: [COUNT, INTRO, VERSE, CHORUS, VERSE, CHORUS, SOLO, CHORUS, OUTRO],

  setupBacking(ctx) {
    const { kit, bass: bassLp, open: openBus, mute: muteBus } = createRockRig(ctx);

    return (bar, at) => {
      const { bass, power } = bar.chord;
      const fill = bar.last && (bar.style === 'verse' || bar.style === 'chorus' || bar.style === 'intro');

      switch (bar.style) {
        case 'count':
          for (const s of [0, 4, 8, 12]) kit.stick(at(s));
          break;

        case 'intro':
          if (bar.index === 0) kit.crash(at(0));
          for (const s of [0, 8, 10]) kit.kick(at(s));
          for (let s = 0; s < 16; s += 2) if (!fill || s < 12) kit.hat(at(s), s % 4 === 0 ? 0.3 : 0.18);
          for (const s of [0, 4, 8, 12]) bassNote(ctx, bassLp, bass, at(s), STEP * 3.5);
          powerChord(ctx, openBus, power, at(0), STEP * 8, false);
          powerChord(ctx, openBus, power, at(8), STEP * 8, false);
          break;

        case 'verse':
          if (bar.index === 0) kit.crash(at(0));
          for (const s of [0, 6, 8, 11]) kit.kick(at(s));
          for (let s = 0; s < 16; s += 2) {
            if (!fill || s < 12) kit.hat(at(s), s % 4 === 0 ? 0.3 : 0.18);
            bassNote(ctx, bassLp, bass, at(s), STEP * 1.8);
            powerChord(ctx, muteBus, power, at(s), STEP, true);
          }
          break;

        case 'chorus':
          if (bar.index % 4 === 0) kit.crash(at(0), 0.5);
          for (const s of [0, 8, 10]) kit.kick(at(s));
          for (const s of [2, 6, 10, 14]) if (!fill || s < 12) kit.hat(at(s), 0.22, true);
          for (let s = 0; s < 16; s += 2) bassNote(ctx, bassLp, bass, at(s), STEP * 1.8);
          powerChord(ctx, openBus, power, at(0), STEP * 8, false);
          powerChord(ctx, openBus, power, at(8), STEP * 8, false);
          break;

        case 'solo':
          if (bar.index % 4 === 0) kit.crash(at(0), 0.5);
          for (const s of [0, 2, 8, 10]) kit.kick(at(s));
          for (let s = 0; s < 16; s++) kit.hat(at(s), s % 2 === 0 ? 0.22 : 0.1);
          for (let s = 0; s < 16; s += 2) bassNote(ctx, bassLp, bass, at(s), STEP * 1.8);
          powerChord(ctx, openBus, power, at(0), STEP * 8, false);
          powerChord(ctx, openBus, power, at(8), STEP * 8, false);
          break;

        case 'outro':
          kit.crash(at(0), 0.55);
          kit.kick(at(0));
          if (bar.index === 0) {
            kit.kick(at(8));
            for (const s of [12, 13, 14, 15]) kit.snare(at(s), 0.5 + (s - 12) * 0.15);
            bassNote(ctx, bassLp, bass, at(0), STEP * 16);
            powerChord(ctx, openBus, power, at(0), STEP * 16, false);
          } else {
            bassNote(ctx, bassLp, bass, at(0), STEP * 20);
            powerChord(ctx, openBus, power, at(0), STEP * 24, false);
          }
          break;
      }

      if (bar.style !== 'count' && bar.style !== 'outro') {
        for (const s of [4, 12]) kit.snare(at(s));
        if (fill) for (const s of [13, 14, 15]) kit.snare(at(s), 0.45 + (s - 13) * 0.2);
      }
    };
  },

  setupLead: (ctx) => rockLead(ctx, STEP * 3),
});
