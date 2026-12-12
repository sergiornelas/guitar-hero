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
import { bassNote } from '../audio/synth/rock';

// Math rock original en fa mayor: guitarra limpia con tapping y eco, acordes de séptima y figuras
// que no caben en el compás (grupos de 3, 5, 7 y 9 semicorcheas sobre un 4/4). La batería sigue
// los grupos de la guitarra, no el tiempo fuerte.

const BPM = 148;
const STEP = 60 / BPM / 4;

type ChordName = 'Fmaj7' | 'Am7' | 'Dm9' | 'Bbmaj7' | 'C6' | 'Gsus';
type Style = 'count' | 'intro' | 'verse' | 'chorus' | 'interlude' | 'solo' | 'outro';

interface Chord extends ChordBase {
  bass: number;
}

const CHORDS: Record<ChordName, Chord> = {
  Fmaj7: { bass: 41, lead: [65, 72, 76, 81] },
  Am7: { bass: 45, lead: [64, 69, 72, 79] },
  Dm9: { bass: 38, lead: [62, 69, 72, 76] },
  Bbmaj7: { bass: 46, lead: [65, 70, 74, 81] },
  C6: { bass: 36, lead: [64, 67, 72, 81] },
  Gsus: { bass: 43, lead: [62, 67, 72, 74] },
};

/**
 * Repite una célula de `cell.length` semicorcheas a lo largo de varios compases sin reiniciarla
 * en cada compás: el acento cae cada vez en un lugar distinto.
 */
function polymeter(cell: string, bars: number): string[] {
  const line = cell.repeat(Math.ceil((bars * 16) / cell.length)).slice(0, bars * 16);
  return Array.from({ length: bars }, (_, i) => line.slice(i * 16, i * 16 + 16));
}

/** Largo de la célula de cada compás, para que la batería acentúe donde empieza cada grupo. */
const SOLO_CELLS = [7, 7, 7, 0, 9, 9, 9, 0];

type MathSection = Section<ChordName, Style>;

const COUNT: MathSection = { style: 'count', chords: ['Fmaj7'], lead: ['................'] };

/** Grupos de 3 contra el 4/4, en tapping, y acordes que también caen cada 6. */
const INTRO: MathSection = {
  style: 'intro',
  hopo: true,
  chords: ['Fmaj7', 'Am7', 'Dm9', 'Bbmaj7'],
  lead: ['0310310310310312', '1321321321321323', '0210210210210213', 'f-----c-----b---'],
};

/** Grupos de 5 + 5 + 6. */
const VERSE: MathSection = {
  style: 'verse',
  hopo: true,
  chords: ['Fmaj7', 'Am7', 'Dm9', 'Bbmaj7', 'Fmaj7', 'Am7', 'Dm9', 'Bbmaj7'],
  lead: [
    '02.3102.3102.312',
    '13.2013.2013.201',
    '01.3201.3201.320',
    'e---.d---.c-----',
    '02.3102.3102.312',
    '13.2013.2013.201',
    '31.0231.0231.023',
    'f---.e---.d-----',
  ],
};

/** Explosión: acorde y nota suelta en grupos de 3, todo rasgueado. */
const CHORUS: MathSection = {
  style: 'chorus',
  chords: ['Bbmaj7', 'C6', 'Am7', 'Dm9', 'Bbmaj7', 'C6', 'Gsus', 'Gsus'],
  lead: [
    'a.2b.3c.0e.1d.2.',
    'b.0c.1a.3d.2e.0.',
    'a.2b.3c.0e.1d.2.',
    'c-----b-----e-..',
    'a.2b.3c.0e.1d.2.',
    'b.0c.1a.3d.2e.0.',
    'd.3e.0d.3e.0f.1.',
    'f---------------',
  ],
};

/** Respiro: armónicos largos que duran 6 + 6 + 4. */
const INTERLUDE: MathSection = {
  style: 'interlude',
  chords: ['Dm9', 'Bbmaj7', 'Fmaj7', 'C6'],
  lead: ['3-----1-----2---', '0-----3-----1---', '2-----0-----3---', 'e-----d-----c---'],
};

/** Solo: una célula de 7 y luego una de 9 que atraviesan los compases. */
const SOLO: MathSection = {
  style: 'solo',
  hopo: true,
  chords: ['Fmaj7', 'Am7', 'Dm9', 'Bbmaj7', 'Fmaj7', 'Am7', 'C6', 'Gsus'],
  lead: [
    ...polymeter('0231323', 3),
    '0231323.e---d---',
    ...polymeter('032131202', 3),
    'f---------------',
  ],
};

const OUTRO: MathSection = {
  style: 'outro',
  hopo: true,
  chords: ['Fmaj7', 'Fmaj7'],
  lead: ['031031031031c---', 'f---------------'],
};

export const ecuacionImposible = defineSynthSong<ChordName, Style, Chord>({
  id: 'ecuacion-imposible',
  title: 'Ecuación Imposible',
  subtitle: `Math rock sintético original · ${BPM} BPM · muy difícil`,
  bpm: BPM,
  chords: CHORDS,
  sections: [COUNT, INTRO, VERSE, CHORUS, VERSE, CHORUS, INTERLUDE, SOLO, CHORUS, OUTRO],

  setupBacking(ctx) {
    const master = compressor(ctx, gainNode(ctx, 0.9, ctx.destination));
    const kit = new Kit(ctx, gainNode(ctx, 0.8, master));
    const bass = filter(ctx, 'lowpass', 900);
    bass.connect(gainNode(ctx, 0.5, master));
    const padBus = filter(ctx, 'lowpass', 2200);
    padBus.connect(gainNode(ctx, 0.07, master));

    /** Colchón de acordes suave (triángulo), una octava abajo de la guitarra. */
    const pad = (c: Chord, t: number, dur: number) => {
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(1, t + 0.25);
      g.gain.setValueAtTime(1, t + dur);
      g.gain.linearRampToValueAtTime(0, t + dur + 0.3);
      g.connect(padBus);
      for (const midi of c.lead) {
        for (const detune of [-6, 6]) {
          const o = ctx.createOscillator();
          o.type = 'triangle';
          o.frequency.value = mtof(midi - 12);
          o.detune.value = detune;
          o.connect(g);
          o.start(t);
          o.stop(t + dur + 0.35);
          release(o, g);
        }
      }
    };

    /** Bombo y bajo donde empieza cada grupo; el platillo marca el tiempo con "ride". */
    const groups = (c: Chord, at: (s: number) => number, starts: readonly number[]) => {
      for (let k = 0; k < starts.length; k++) {
        const s = starts[k];
        kit.kick(at(s), k === 0 ? 1 : 0.8);
        bassNote(ctx, bass, c.bass + (k % 2 === 1 ? 12 : 0), at(s), STEP * ((starts[k + 1] ?? 16) - s) * 0.9);
      }
      for (let s = 0; s < 16; s += 2) kit.hat(at(s), s % 4 === 0 ? 0.16 : 0.09, true);
    };

    const every = (n: number, offset = 0) => {
      const out: number[] = [];
      for (let s = offset; s < 16; s += n) out.push(s);
      return out;
    };

    return (bar, at) => {
      const c = bar.chord;

      switch (bar.style) {
        case 'count':
          for (const s of [0, 4, 8, 12]) kit.stick(at(s));
          return;

        case 'intro':
          if (bar.index === 0) kit.crash(at(0), 0.4);
          if (bar.last) {
            for (const s of [0, 6, 12]) {
              kit.kick(at(s));
              kit.crash(at(s), 0.35);
              bassNote(ctx, bass, c.bass, at(s), STEP * 5);
            }
            pad(c, at(0), STEP * 16);
            return;
          }
          groups(c, at, every(3));
          for (const s of [4, 12]) kit.snare(at(s), 0.7);
          pad(c, at(0), STEP * 16);
          return;

        case 'verse':
          if (bar.index % 4 === 0) kit.crash(at(0), 0.4);
          if (bar.index % 4 === 3) {
            for (const s of [0, 5, 10]) {
              kit.kick(at(s));
              kit.snare(at(s), 0.6);
              kit.crash(at(s), 0.3);
              bassNote(ctx, bass, c.bass, at(s), STEP * 4.5);
            }
            pad(c, at(0), STEP * 16);
            return;
          }
          groups(c, at, [0, 5, 10]);
          for (const s of [4, 12]) kit.snare(at(s), 0.75);
          return;

        case 'chorus':
          if (bar.index % 2 === 0) kit.crash(at(0), 0.5);
          pad(c, at(0), STEP * 16);
          if (bar.index === 3) {
            for (const s of [0, 6, 12]) {
              kit.kick(at(s));
              kit.crash(at(s), 0.35);
              bassNote(ctx, bass, c.bass, at(s), STEP * 5.5);
            }
            for (const s of [13, 14, 15]) kit.snare(at(s), 0.5 + (s - 13) * 0.2);
            return;
          }
          if (bar.last) {
            kit.kick(at(0));
            bassNote(ctx, bass, c.bass, at(0), STEP * 16);
            for (let s = 8; s < 16; s++) kit.snare(at(s), 0.3 + (s - 8) * 0.08);
            return;
          }
          // Los golpes de la guitarra caen cada 3: bombo y bajo con ellos, tarola en 2 y 4.
          groups(c, at, every(3));
          for (const s of [4, 12]) kit.snare(at(s));
          for (let s = 1; s < 16; s += 2) kit.hat(at(s), 0.07);
          return;

        case 'interlude':
          // Solo platillo y colchón; el bajo sostiene.
          for (let s = 0; s < 16; s += 2) kit.hat(at(s), 0.08, true);
          if (bar.index % 2 === 1) kit.stick(at(12));
          bassNote(ctx, bass, c.bass, at(0), STEP * 15);
          pad(c, at(0), STEP * 16);
          return;

        case 'solo': {
          const cell = SOLO_CELLS[bar.index];
          if (bar.index % 4 === 0) kit.crash(at(0), 0.45);
          if (cell === 0) {
            for (const s of [0, 8, 12]) {
              kit.kick(at(s));
              kit.crash(at(s), 0.3);
              bassNote(ctx, bass, c.bass, at(s), STEP * 3.5);
            }
            for (const s of [4, 6]) kit.snare(at(s), 0.5);
            return;
          }
          // La célula no se reinicia en cada compás: el acento se recorre.
          const offset = (bar.index % 4) * 16;
          const starts = every(1).filter((s) => (offset + s) % cell === 0);
          groups(c, at, starts.length > 0 && starts[0] === 0 ? starts : [0, ...starts]);
          for (const s of [4, 12]) kit.snare(at(s), 0.75);
          return;
        }

        case 'outro':
          kit.crash(at(0), 0.55);
          if (bar.index === 0) {
            groups(c, at, every(3));
            for (const s of [4, 12]) kit.snare(at(s));
          } else {
            kit.kick(at(0));
            bassNote(ctx, bass, c.bass, at(0), STEP * 20);
            pad(c, at(0), STEP * 20);
          }
          return;
      }
    };
  },

  setupLead(ctx) {
    const out = gainNode(ctx, 0.55, ctx.destination);
    const input = filter(ctx, 'highpass', 150);
    input.connect(out);
    // Eco a tres semicorcheas: el brillo típico de la guitarra limpia del math rock.
    const delay = ctx.createDelay(1);
    delay.delayTime.value = STEP * 3;
    out.connect(delay);
    delay.connect(gainNode(ctx, 0.35, delay));
    delay.connect(gainNode(ctx, 0.24, ctx.destination));

    return (midi, t, dur, poly) => {
      const peak = 0.3 / Math.sqrt(poly);
      // Ataque brillante que se apaga rápido hacia un tono redondo.
      const f = filter(ctx, 'lowpass', 4500, 1);
      f.frequency.setValueAtTime(4500, t);
      f.frequency.setTargetAtTime(1500, t, 0.09);
      f.connect(input);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.003);
      g.gain.setTargetAtTime(peak * 0.4, t + 0.003, 0.15);
      g.gain.setTargetAtTime(0, t + dur, 0.05);
      g.connect(f);

      const freq = mtof(midi);
      for (const [type, detune] of [['triangle', -6], ['triangle', 6], ['sawtooth', 0]] as const) {
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.value = freq;
        o.detune.value = detune;
        o.connect(g);
        o.start(t);
        o.stop(t + dur + 0.3);
        release(o, f);
      }
    };
  },
});
