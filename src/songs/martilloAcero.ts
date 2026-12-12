import { defineSynthSong, type ChordBase, type Section } from '../audio/synth/core';
import { bassNote, createRockRig, powerChord, rockLead } from '../audio/synth/rock';

// Thrash metal original en re: casi todo se rasguea (galopes, chugs y acordes en corcheas), con un
// breakdown sincopado y un solo de saltos en notas blancas.

const BPM = 176;
const STEP = 60 / BPM / 4;

type ChordName = 'Dm' | 'F' | 'G' | 'A' | 'Bb' | 'C';
type Style = 'count' | 'intro' | 'riff' | 'verse' | 'chorus' | 'breakdown' | 'solo' | 'outro';

interface Chord extends ChordBase {
  bass: number;
  power: number;
}

const CHORDS: Record<ChordName, Chord> = {
  Dm: { bass: 38, power: 38, lead: [62, 65, 69, 74] },
  F: { bass: 41, power: 41, lead: [60, 65, 69, 72] },
  G: { bass: 43, power: 43, lead: [62, 67, 71, 74] },
  A: { bass: 45, power: 45, lead: [64, 69, 73, 76] },
  Bb: { bass: 46, power: 46, lead: [62, 65, 70, 74] },
  C: { bass: 36, power: 48, lead: [64, 67, 72, 76] },
};

type ThrashSection = Section<ChordName, Style>;

const COUNT: ThrashSection = { style: 'count', chords: ['Dm'], lead: ['................'] };

const INTRO: ThrashSection = {
  style: 'intro',
  chords: ['Dm', 'Bb', 'C', 'A'],
  lead: ['a-----b-----c---', 'b-----a-----e---', 'a-----d-----c---', 'f.c.f.c.a.b.c.e.'],
};

/** Galope que cambia de carril en cada golpe, con acordes de acento: todo rasgueado. */
const RIFF: ThrashSection = {
  style: 'riff',
  chords: ['Dm', 'Dm', 'Dm', 'A'],
  lead: ['0.12a.120.12c.23', '0.12b.210.12e.32', '0.13a.130.13c.32', 'a.b.c.f.c.b.a.f-'],
};

const VERSE: ThrashSection = {
  style: 'verse',
  chords: ['Dm', 'Dm', 'Bb', 'A', 'Dm', 'Dm', 'G', 'A'],
  lead: [
    '0.120.120.12a...',
    '1.231.231.23b...',
    '0.130.130.13c...',
    '3.213.213.21f...',
    '0.120.120.12a...',
    '1.231.231.23b...',
    '0123.0123.0123..',
    'c---b---a---f---',
  ],
};

const CHORUS: ThrashSection = {
  style: 'chorus',
  chords: ['Dm', 'Bb', 'F', 'C', 'Dm', 'Bb', 'G', 'A'],
  lead: [
    'f.c.f.c.a.b.a.b.',
    'a.e.a.e.d.b.d.b.',
    'f.c.f.c.a.b.a.b.',
    'd.e.d.e.b-------',
    'f.c.f.c.a.b.a.b.',
    'a.e.a.e.d.b.d.b.',
    'd.b.e.c.f.a.b.c.',
    'f---------------',
  ],
};

/** Medio tiempo sincopado: golpes a destiempo que hay que clavar. */
const BREAKDOWN: ThrashSection = {
  style: 'breakdown',
  chords: ['Dm', 'Dm', 'Bb', 'A'],
  lead: ['0..1..a..2..c...', '1..2..b..3..e...', '0..1..a..2..c...', 'f..c..a..b..e.d.'],
};

/** Solo de saltos entre carriles lejanos, en notas blancas. */
const SOLO: ThrashSection = {
  style: 'solo',
  hopo: true,
  chords: ['Dm', 'Bb', 'C', 'A', 'Dm', 'Bb', 'G', 'A'],
  lead: [
    '0213021302130213',
    '3120312031203120',
    '0303121203031212',
    '3030212130302121',
    '0123210301232103',
    '0312031203120312',
    '3021302130213021',
    'c-------f-------',
  ],
};

const OUTRO: ThrashSection = {
  style: 'outro',
  chords: ['Dm', 'Dm'],
  lead: ['a.c.a.c.b.e.d.c.', 'f---------------'],
};

export const martilloAcero = defineSynthSong<ChordName, Style, Chord>({
  id: 'martillo-acero',
  title: 'Martillo de Acero',
  subtitle: `Thrash metal sintético original · ${BPM} BPM · muy difícil`,
  bpm: BPM,
  chords: CHORDS,
  sections: [COUNT, INTRO, RIFF, VERSE, CHORUS, RIFF, VERSE, CHORUS, BREAKDOWN, SOLO, CHORUS, OUTRO],

  setupBacking(ctx) {
    const { kit, bass, open, mute } = createRockRig(ctx);

    return (bar, at) => {
      const c = bar.chord;
      const fill = bar.last && (bar.style === 'verse' || bar.style === 'chorus' || bar.style === 'riff');

      switch (bar.style) {
        case 'count':
          for (const s of [0, 4, 8, 12]) kit.stick(at(s));
          return;

        case 'intro':
          kit.crash(at(0), 0.55);
          if (bar.last) {
            for (let s = 0; s < 16; s++) kit.kick(at(s), 0.75);
            for (let s = 8; s < 16; s++) kit.snare(at(s), 0.4 + (s - 8) * 0.07);
            for (let s = 0; s < 16; s += 2) powerChord(ctx, mute, c.power, at(s), STEP, true);
            bassNote(ctx, bass, c.bass, at(0), STEP * 15);
            return;
          }
          for (const s of [0, 6, 12]) {
            kit.kick(at(s));
            powerChord(ctx, open, c.power, at(s), STEP * (s === 12 ? 4 : 6), false);
            bassNote(ctx, bass, c.bass, at(s), STEP * 5.5);
          }
          kit.snare(at(12));
          return;

        case 'riff':
          // Galope (corchea + dos semicorcheas) en palm mute, doblado por el bombo.
          if (bar.index === 0) kit.crash(at(0), 0.5);
          for (let beat = 0; beat < 16; beat += 4) {
            for (const s of [beat, beat + 2, beat + 3]) {
              kit.kick(at(s), 0.8);
              powerChord(ctx, mute, c.power, at(s), STEP, true);
              bassNote(ctx, bass, c.bass, at(s), STEP * 0.9);
            }
            kit.hat(at(beat), 0.22);
          }
          break;

        case 'verse':
          // Ritmo thrash: bombo en corcheas y chug en semicorcheas.
          if (bar.index % 4 === 0) kit.crash(at(0), 0.5);
          for (let s = 0; s < 16; s += 2) {
            kit.kick(at(s), 0.8);
            kit.hat(at(s), 0.2);
            bassNote(ctx, bass, c.bass, at(s), STEP * 1.8);
          }
          for (let s = 0; s < 16; s++) powerChord(ctx, mute, c.power, at(s), STEP, true);
          break;

        case 'chorus':
          if (bar.index % 2 === 0) kit.crash(at(0), 0.55);
          for (let s = 0; s < 16; s += 2) {
            kit.kick(at(s), 0.85);
            bassNote(ctx, bass, c.bass, at(s), STEP * 1.8);
          }
          for (const s of [2, 6, 10, 14]) kit.hat(at(s), 0.22, true);
          powerChord(ctx, open, c.power, at(0), STEP * 8, false);
          powerChord(ctx, open, c.power, at(8), STEP * 8, false);
          break;

        case 'breakdown':
          // Medio tiempo: los golpes del bombo y la guitarra van con la síncopa de la línea.
          kit.crash(at(0), 0.45);
          for (const s of [0, 3, 6, 9, 12]) {
            kit.kick(at(s));
            powerChord(ctx, s === 6 || s === 12 ? open : mute, c.power, at(s), STEP * 3, s !== 6 && s !== 12);
            bassNote(ctx, bass, c.bass, at(s), STEP * 2.6);
          }
          kit.snare(at(8));
          for (let s = 0; s < 16; s += 4) kit.hat(at(s), 0.2, true);
          if (bar.last) for (const s of [12, 13, 14, 15]) kit.snare(at(s), 0.5 + (s - 12) * 0.15);
          return;

        case 'solo':
          // Doble bombo en semicorcheas.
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
            for (let s = 8; s < 16; s++) kit.snare(at(s), 0.4 + (s - 8) * 0.07);
            for (let s = 0; s < 16; s += 2) powerChord(ctx, mute, c.power, at(s), STEP, true);
            bassNote(ctx, bass, c.bass, at(0), STEP * 16);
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
