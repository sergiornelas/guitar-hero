import { mtof } from '../audio/dsp';
import {
  compressor,
  defineSynthSong,
  filter,
  gainNode,
  Kit,
  release,
  type ChordBase,
  type Section,
} from '../audio/synth/core';

// Polka norteña original: acordeón en terceras, bajo sexto en contratiempo, tuba "um-pa" y
// batería de polka (bombo en el tiempo, tarola en el contratiempo).

const BPM = 125;
const STEP = 60 / BPM / 4;

type ChordName = 'G' | 'C' | 'D' | 'Em';
type Style = 'count' | 'intro' | 'verse' | 'chorus' | 'solo' | 'outro';

interface Chord extends ChordBase {
  /** Tuba: tónica y quinta alternadas. */
  root: number;
  fifth: number;
  /** Cuerdas del bajo sexto. */
  strum: readonly number[];
}

const CHORDS: Record<ChordName, Chord> = {
  G: { root: 43, fifth: 50, strum: [43, 55, 59, 62, 67], lead: [67, 71, 74, 79] },
  C: { root: 36, fifth: 43, strum: [48, 55, 60, 64, 67], lead: [64, 67, 72, 76] },
  D: { root: 38, fifth: 45, strum: [50, 54, 57, 62, 66], lead: [66, 69, 74, 78] },
  Em: { root: 40, fifth: 47, strum: [40, 52, 55, 59, 64], lead: [64, 67, 71, 76] },
};

type PolkaSection = Section<ChordName, Style>;

const COUNT: PolkaSection = { style: 'count', chords: ['G'], lead: ['................'] };

const INTRO: PolkaSection = {
  style: 'intro',
  chords: ['G', 'C', 'D', 'G'],
  lead: ['b-..b-..c---b.a.', 'a-..a-..b---a.0.', '0.1.2.3.c-..b-..', 'a---..........32'],
};

const VERSE: PolkaSection = {
  style: 'verse',
  chords: ['G', 'G', 'D', 'D', 'D', 'D', 'G', 'G'],
  lead: [
    '0.1.2.2.2.1.0...',
    '0.1.2.3.2---....',
    '2.1.0.0.0.1.2...',
    '2.1.2.3.2---....',
    '0.1.2.2.2.1.0...',
    '0.1.2.3.3.2.1.0.',
    '2.2.1.1.0.0.1.2.',
    'a-------......10',
  ],
};

const CHORUS: PolkaSection = {
  style: 'chorus',
  chords: ['C', 'C', 'G', 'G', 'D', 'D', 'G', 'G'],
  lead: [
    'b---b.b.c---b...',
    'a.b.c.b.a---....',
    'b---b.b.c---b...',
    'a.b.c.b.a---....',
    'b.b.b.b.c.c.c.c.',
    'e---c---b---a...',
    'a.b.c.b.a.b.c.b.',
    'a-------....3210',
  ],
};

const SOLO: PolkaSection = {
  style: 'solo',
  hopo: true,
  chords: ['G', 'C', 'G', 'D', 'G', 'C', 'D', 'G'],
  lead: [
    '0121012101210123',
    '3232101232321012',
    '0123012301230123',
    '3210.0123210.012',
    '0121012101210123',
    '2323121201012323',
    '3210321032103210',
    'a-------3.2.1.0.',
  ],
};

const OUTRO: PolkaSection = {
  style: 'outro',
  chords: ['D', 'G'],
  lead: ['3210321032.1.0..', 'b...a-------....'],
};

function tuba(ctx: BaseAudioContext, out: AudioNode, midi: number, t: number, dur: number): void {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.8, t + 0.02);
  g.gain.setTargetAtTime(0.5, t + 0.02, 0.08);
  g.gain.setTargetAtTime(0, t + dur, 0.04);
  g.connect(out);
  const f = mtof(midi);
  for (const type of ['sawtooth', 'sine'] as const) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    o.connect(g);
    o.start(t);
    o.stop(t + dur + 0.25);
    release(o, g);
  }
}

/** Rasgueo del bajo sexto: cuerdas escalonadas unos milisegundos, ataque seco. */
function sexto(ctx: BaseAudioContext, out: AudioNode, strings: readonly number[], t: number, dur: number, v = 1): void {
  for (let k = 0; k < strings.length; k++) {
    const ts = t + k * 0.007;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, ts);
    g.gain.linearRampToValueAtTime(0.22 * v, ts + 0.002);
    g.gain.exponentialRampToValueAtTime(0.001, ts + dur);
    g.connect(out);
    for (const detune of [-5, 6]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = mtof(strings[k]);
      o.detune.value = detune;
      o.connect(g);
      o.start(ts);
      o.stop(ts + dur + 0.02);
      release(o, g);
    }
  }
}

export const polkaNortena = defineSynthSong<ChordName, Style, Chord>({
  id: 'polka-nortena',
  title: 'Polka del Rancho',
  subtitle: `Norteño sintético original · ${BPM} BPM`,
  bpm: BPM,
  chords: CHORDS,
  sections: [COUNT, INTRO, VERSE, CHORUS, VERSE, CHORUS, SOLO, CHORUS, OUTRO],

  setupBacking(ctx) {
    const master = compressor(ctx, gainNode(ctx, 0.9, ctx.destination));
    const kit = new Kit(ctx, gainNode(ctx, 0.7, master));
    const tubaBus = filter(ctx, 'lowpass', 520);
    tubaBus.connect(gainNode(ctx, 0.6, master));
    const sextoBus = filter(ctx, 'highpass', 140);
    sextoBus.connect(filter(ctx, 'lowpass', 2600)).connect(gainNode(ctx, 0.5, master));

    /** "Um-pa": tuba en los tiempos (tónica/quinta) y bajo sexto en los contratiempos. */
    const oomPah = (c: Chord, at: (s: number) => number, until = 16) => {
      for (let s = 0; s < until; s += 4) {
        tuba(ctx, tubaBus, s % 8 === 0 ? c.root : c.fifth, at(s), STEP * 2.6);
        sexto(ctx, sextoBus, c.strum, at(s + 2), STEP * 1.4);
      }
    };

    return (bar, at) => {
      const c = bar.chord;
      const fill = bar.last && (bar.style === 'verse' || bar.style === 'chorus' || bar.style === 'intro');

      switch (bar.style) {
        case 'count':
          for (const s of [0, 4, 8, 12]) kit.stick(at(s));
          return;

        case 'outro':
          if (bar.index === 0) {
            kit.crash(at(0), 0.5);
            oomPah(c, at, 8);
            for (const s of [0, 4]) kit.kick(at(s), 0.8);
            for (const s of [2, 6]) kit.snare(at(s), 0.4);
            for (const s of [8, 10, 12, 13, 14, 15]) kit.snare(at(s), 0.35 + (s - 8) * 0.08);
          } else {
            // El remate: "chan... chan!"
            kit.crash(at(0), 0.6);
            kit.kick(at(0));
            kit.snare(at(0), 0.7);
            tuba(ctx, tubaBus, c.root, at(0), STEP * 1.5);
            sexto(ctx, sextoBus, c.strum, at(0), STEP * 1.5, 1.2);
            kit.kick(at(4));
            kit.crash(at(4), 0.6);
            tuba(ctx, tubaBus, c.root, at(4), STEP * 10);
            sexto(ctx, sextoBus, c.strum, at(4), STEP * 12, 1.2);
          }
          return;

        default: {
          const lively = bar.style === 'chorus' || bar.style === 'solo';
          if (bar.index === 0 || (lively && bar.index % 4 === 0)) kit.crash(at(0), 0.45);
          oomPah(c, at);
          for (const s of [0, 4, 8, 12]) kit.kick(at(s), 0.8);
          for (const s of [2, 6, 10, 14]) {
            if (fill && s >= 10) continue;
            kit.snare(at(s), 0.42);
            kit.hat(at(s), lively ? 0.2 : 0.14, lively);
          }
          if (fill) for (const s of [10, 12, 13, 14, 15]) kit.snare(at(s), 0.35 + (s - 10) * 0.1);
        }
      }
    };
  },

  setupLead(ctx) {
    const input = ctx.createGain();
    input.gain.value = 0.9;
    const out = gainNode(ctx, 0.5, ctx.destination);
    input.connect(filter(ctx, 'highpass', 220)).connect(filter(ctx, 'lowpass', 3800, 0.9)).connect(out);
    // Un poco de sala.
    const room = ctx.createDelay(0.5);
    room.delayTime.value = 0.085;
    const feedback = gainNode(ctx, 0.18, room);
    out.connect(room);
    room.connect(feedback);
    room.connect(gainNode(ctx, 0.16, ctx.destination));

    return (midi, t, dur, poly) => {
      const peak = 0.2 / Math.sqrt(poly);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.012);
      g.gain.setTargetAtTime(peak * 0.85, t + 0.012, 0.2);
      g.gain.setTargetAtTime(0, t + dur, 0.04);

      // Trémolo del fuelle en notas largas.
      let dest: AudioNode = g;
      if (dur > 0.4) {
        const trem = ctx.createGain();
        const lfo = ctx.createOscillator();
        lfo.frequency.value = 6.2;
        const depth = ctx.createGain();
        depth.gain.setValueAtTime(0, t);
        depth.gain.linearRampToValueAtTime(0.18, t + 0.35);
        lfo.connect(depth).connect(trem.gain);
        lfo.start(t);
        lfo.stop(t + dur + 0.2);
        release(lfo, depth);
        trem.connect(g);
        dest = trem;
      }
      g.connect(input);

      // Tres lengüetas: una afinada y dos desafinadas (musette), el sonido típico del acordeón.
      const f = mtof(midi);
      for (const [type, detune] of [['square', 0], ['sawtooth', 13], ['sawtooth', -11]] as const) {
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.value = f;
        o.detune.value = detune;
        o.connect(dest);
        o.start(t);
        o.stop(t + dur + 0.2);
        release(o, g);
      }
    };
  },
});
