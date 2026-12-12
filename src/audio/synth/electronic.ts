import { mtof } from '../dsp';
import { filter, gainNode, release, shaper, type LeadVoice } from './core';
import { biquad, cached, depthOf, noise, normalize, playBuffer, saturate } from './samples';

// Instrumentos de drum & bass: batería de breaks (calculada muestra a muestra), bajo reese con
// sub, pads de sierras, stabs, risers, impactos y tres voces principales: un sinte pulsado, una
// línea acid tipo 303 y un piano eléctrico FM.

// ───────────────────────────── Batería ─────────────────────────────

function kickBuffer(ctx: BaseAudioContext): AudioBuffer {
  return cached(ctx, 'dnb-kick', (sr) => {
    const y = new Float32Array(Math.round(0.5 * sr));
    const click = biquad(noise(sr, 0.5, 41), 'highpass', 3000, 0.7, sr);
    let phase = 0;
    for (let i = 0; i < y.length; i++) {
      const t = i / sr;
      phase += (2 * Math.PI * (48 + 120 * Math.exp(-t / 0.035) + 40 * Math.exp(-t / 0.006))) / sr;
      y[i] = Math.sin(phase) * Math.exp(-t / 0.22) + click[i] * 0.4 * Math.exp(-t / 0.002);
    }
    return normalize(saturate(y, 2.5), 0.95);
  });
}

function snareBuffer(ctx: BaseAudioContext): AudioBuffer {
  return cached(ctx, 'dnb-snare', (sr) => {
    const body = biquad(noise(sr, 0.4, 43), 'highpass', 1200, 0.7, sr);
    const crack = biquad(noise(sr, 0.4, 47), 'bandpass', 4500, 0.8, sr);
    const y = new Float32Array(body.length);
    let phase = 0;
    for (let i = 0; i < y.length; i++) {
      const t = i / sr;
      phase += (2 * Math.PI * (180 + 60 * Math.exp(-t / 0.01))) / sr;
      y[i] =
        Math.sin(phase) * 0.7 * Math.exp(-t / 0.07) +
        Math.sin(2 * Math.PI * 330 * t) * 0.3 * Math.exp(-t / 0.04) +
        body[i] * 0.9 * Math.exp(-t / 0.12) +
        crack[i] * 0.8 * Math.exp(-t / 0.01);
    }
    return normalize(saturate(y, 1.8), 0.95);
  });
}

function hatBuffer(ctx: BaseAudioContext, open: boolean): AudioBuffer {
  return cached(ctx, `dnb-hat:${open}`, (sr) => {
    const y = noise(sr, open ? 0.5 : 0.1, open ? 53 : 59);
    biquad(y, 'highpass', 7500, 0.7, sr);
    biquad(y, 'highpass', 7500, 0.7, sr);
    for (let i = 0; i < y.length; i++) y[i] *= Math.exp(-i / sr / (open ? 0.13 : 0.02));
    return normalize(y, 0.8);
  });
}

function crashBuffer(ctx: BaseAudioContext): AudioBuffer {
  return cached(ctx, 'dnb-crash', (sr) => {
    const y = noise(sr, 2.5, 61);
    biquad(y, 'highpass', 3000, 0.7, sr);
    biquad(y, 'lowpass', 11000, 0.7, sr);
    for (let i = 0; i < y.length; i++) y[i] *= Math.exp(-i / sr / 0.9) * Math.min(1, i / sr / 0.002);
    return normalize(y, 0.8);
  });
}

export class BreakKit {
  constructor(
    private readonly ctx: BaseAudioContext,
    private readonly out: AudioNode,
  ) {}

  kick(t: number, v = 1): void {
    playBuffer(this.ctx, this.out, kickBuffer(this.ctx), t, v);
  }
  snare(t: number, v = 1): void {
    playBuffer(this.ctx, this.out, snareBuffer(this.ctx), t, v);
  }
  hat(t: number, v = 0.4, open = false): void {
    playBuffer(this.ctx, this.out, hatBuffer(this.ctx, open), t, v);
  }
  crash(t: number, v = 0.6): void {
    playBuffer(this.ctx, this.out, crashBuffer(this.ctx), t, v);
  }
}

// ───────────────────────────── Bajo, pads y efectos ─────────────────────────────

/**
 * Bajo reese: tres sierras desafinadas (el batido que "respira") por un pasa-bajos que ondula a
 * `wobble` Hz, saturado; debajo, un sub senoidal limpio una octava abajo. `midi` = nota del sub.
 */
export function reese(ctx: BaseAudioContext, out: AudioNode, midi: number, t: number, dur: number, vel = 1, wobble = 0): void {
  const end = t + dur;
  const stop = end + 0.2;
  const env = (level: number) => {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + 0.01);
    g.gain.setTargetAtTime(0, end, 0.03);
    g.connect(out);
    return g;
  };
  const top = env(0.2 * vel);
  const lp = filter(ctx, 'lowpass', 650, 4);
  lp.connect(shaper(ctx, 2.5)).connect(filter(ctx, 'lowpass', 2600)).connect(top);
  if (wobble > 0) {
    const lfo = ctx.createOscillator();
    lfo.frequency.value = wobble;
    const depth = depthOf(ctx, 420, lp.frequency);
    lfo.connect(depth);
    lfo.start(t);
    lfo.stop(stop);
    release(lfo, depth);
  }
  const f = mtof(midi + 12);
  for (const det of [-17, 0, 17]) {
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = f;
    o.detune.value = det;
    o.connect(lp);
    o.start(t);
    o.stop(stop);
    release(o, lp);
  }
  const sub = ctx.createOscillator();
  sub.frequency.value = mtof(midi);
  const subGain = env(0.5 * vel);
  sub.connect(subGain);
  sub.start(t);
  sub.stop(stop);
  release(sub, subGain);
}

/** Pad de sierras desafinadas con ataque lento. */
export function pad(ctx: BaseAudioContext, out: AudioNode, notes: readonly number[], t: number, dur: number, vel = 1, cutoff = 2200): void {
  const end = t + dur;
  const stop = end + 1.5;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.05 * vel, t + Math.min(0.6, dur / 2));
  g.gain.setTargetAtTime(0, end, 0.35);
  const lp = filter(ctx, 'lowpass', cutoff, 0.5);
  lp.connect(g).connect(out);
  for (const n of notes) {
    for (const det of [-11, 0, 11]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = mtof(n);
      o.detune.value = det;
      o.connect(lp);
      o.start(t);
      o.stop(stop);
      release(o, lp);
    }
  }
}

/** Stab de acorde: sierras con el filtro que se cierra de golpe. */
export function stab(ctx: BaseAudioContext, out: AudioNode, notes: readonly number[], t: number, vel = 1): void {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.09 * vel, t);
  g.gain.setTargetAtTime(0, t + 0.02, 0.09);
  const lp = filter(ctx, 'lowpass', 4000, 3);
  lp.frequency.setValueAtTime(4500, t);
  lp.frequency.setTargetAtTime(500, t, 0.07);
  lp.connect(g).connect(out);
  for (const n of notes) {
    for (const det of [-8, 8]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = mtof(n);
      o.detune.value = det;
      o.connect(lp);
      o.start(t);
      o.stop(t + 0.5);
      release(o, lp);
    }
  }
}

/** Riser: ruido con un pasa-banda que sube y crece hasta `t + dur`. */
export function riser(ctx: BaseAudioContext, out: AudioNode, t: number, dur: number, vel = 1): void {
  const src = ctx.createBufferSource();
  src.buffer = cached(ctx, 'riser-noise', (sr) => noise(sr, 2, 67));
  src.loop = true;
  const bp = filter(ctx, 'bandpass', 400, 3);
  bp.frequency.setValueAtTime(400, t);
  bp.frequency.exponentialRampToValueAtTime(9000, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.001, t);
  g.gain.exponentialRampToValueAtTime(0.5 * vel, t + dur);
  g.gain.setTargetAtTime(0, t + dur, 0.02);
  src.connect(bp).connect(g).connect(out);
  src.start(t);
  src.stop(t + dur + 0.15);
  release(src, g);
}

/** Impacto al caer el drop: un sub que baja y una cola de ruido. */
export function impact(ctx: BaseAudioContext, out: AudioNode, t: number, vel = 1): void {
  const o = ctx.createOscillator();
  o.frequency.setValueAtTime(90, t);
  o.frequency.exponentialRampToValueAtTime(32, t + 0.9);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.7 * vel, t);
  g.gain.setTargetAtTime(0, t, 0.35);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + 2);
  release(o, g);
  playBuffer(ctx, out, crashBuffer(ctx), t, 0.5 * vel, 0.7);
}

// ───────────────────────────── Voces principales ─────────────────────────────

/** Eco rítmico para una voz principal; devuelve la entrada. */
function withDelay(ctx: BaseAudioContext, out: AudioNode, time: number, feedback: number, wet: number): AudioNode {
  const input = gainNode(ctx, 1, out);
  const delay = ctx.createDelay(1);
  delay.delayTime.value = time;
  input.connect(delay);
  delay.connect(gainNode(ctx, feedback, delay));
  delay.connect(filter(ctx, 'lowpass', 3500)).connect(gainNode(ctx, wet, out));
  return input;
}

/** Sinte pulsado: dos sierras y una cuadrada una octava abajo, con el filtro que se cierra rápido. */
export function pluckSynthLead(ctx: BaseAudioContext, out: AudioNode, delayTime: number): LeadVoice {
  const input = withDelay(ctx, out, delayTime, 0.3, 0.25);
  return (midi, t, dur, poly) => {
    const f = mtof(midi);
    const end = t + dur;
    const stop = end + 0.3;
    const v = 0.17 / Math.sqrt(poly);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + 0.003);
    g.gain.setTargetAtTime(v * 0.45, t + 0.003, 0.2);
    g.gain.setTargetAtTime(0, end, 0.04);
    g.connect(input);
    const lp = filter(ctx, 'lowpass', 6000, 3);
    lp.frequency.setValueAtTime(Math.min(12000, f * 14), t);
    lp.frequency.setTargetAtTime(Math.max(700, f * 2.2), t, 0.1);
    lp.connect(g);
    for (const [type, ratio, det, level] of [
      ['sawtooth', 1, -9, 1],
      ['sawtooth', 1, 9, 1],
      ['square', 0.5, 0, 0.5],
    ] as const) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f * ratio;
      o.detune.value = det;
      const lvl = gainNode(ctx, level, lp);
      o.connect(lvl);
      o.start(t);
      o.stop(stop);
      release(o, lvl);
    }
  };
}

/**
 * Línea acid tipo TB-303: una sierra por un pasa-bajos muy resonante cuyo barrido se abre en cada
 * nota (más en las agudas, como acento) y glissando hacia la nota que sigue a una nota larga
 * (de al menos `slideAfter` segundos).
 */
export function acidLead(ctx: BaseAudioContext, out: AudioNode, delayTime: number, slideAfter: number): LeadVoice {
  const input = ctx.createGain();
  input
    .connect(shaper(ctx, 3))
    .connect(filter(ctx, 'lowpass', 6000))
    .connect(filter(ctx, 'highpass', 60))
    .connect(withDelay(ctx, out, delayTime, 0.25, 0.18));
  let prevEnd = -1;
  let prevDur = 0;
  let prevMidi = 0;
  return (midi, t, dur, poly) => {
    const f = mtof(midi);
    const end = t + dur;
    const stop = end + 0.15;
    const slide = poly === 1 && t - prevEnd < 0.03 && prevDur >= slideAfter;
    const accent = midi - 53 >= 10;
    const v = 0.22 / Math.sqrt(poly);
    const g = ctx.createGain();
    g.gain.setValueAtTime(slide ? v : 0, t);
    g.gain.linearRampToValueAtTime(v * (accent ? 1.25 : 1), t + 0.003);
    g.gain.setTargetAtTime(0, end, 0.02);
    g.connect(input);
    const lp = filter(ctx, 'lowpass', 400, 16);
    lp.frequency.setValueAtTime(accent ? 4200 : 2600, t);
    lp.frequency.setTargetAtTime(320, t, accent ? 0.12 : 0.08);
    lp.connect(g);
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    if (slide) {
      o.frequency.setValueAtTime(mtof(prevMidi), t);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.05);
    } else {
      o.frequency.value = f;
    }
    o.connect(lp);
    o.start(t);
    o.stop(stop);
    release(o, lp);
    prevEnd = end;
    prevDur = dur;
    prevMidi = midi;
  };
}

/** Piano eléctrico FM (tipo Rhodes): el índice de modulación cae tras el golpe; trémolo suave. */
export function ePianoLead(ctx: BaseAudioContext, out: AudioNode): LeadVoice {
  const trem = ctx.createGain();
  trem.gain.value = 0.85;
  trem.connect(out);
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 4.2;
  lfo.connect(depthOf(ctx, 0.15, trem.gain));
  lfo.start(0);
  return (midi, t, dur, poly) => {
    const f = mtof(midi);
    const v = 0.3 / Math.sqrt(poly);
    const decay = Math.max(0.6, 2.4 - (midi - 60) * 0.05);
    const end = t + dur + 0.15;
    const stop = Math.min(t + decay * 5, end + 0.5);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + 0.003);
    g.gain.setTargetAtTime(0, t + 0.003, decay);
    g.gain.setTargetAtTime(0, end, 0.1);
    g.connect(trem);
    const car = ctx.createOscillator();
    car.frequency.value = f;
    const mod = ctx.createOscillator();
    mod.frequency.value = f;
    const index = ctx.createGain();
    index.gain.setValueAtTime(f * 2.2, t);
    index.gain.setTargetAtTime(f * 0.35, t, 0.25);
    mod.connect(index).connect(car.frequency);
    car.connect(g);
    // La "campanita" del ataque.
    const tine = ctx.createOscillator();
    tine.frequency.value = f * 14;
    const tg = ctx.createGain();
    tg.gain.setValueAtTime(v * 0.08, t);
    tg.gain.setTargetAtTime(0, t, 0.02);
    tine.connect(tg).connect(trem);
    for (const o of [car, mod, tine]) {
      o.start(t);
      o.stop(o === tine ? t + 0.15 : stop);
    }
    release(car, g);
    release(mod, index);
    release(tine, tg);
  };
}
