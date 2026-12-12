import { mtof } from '../dsp';
import { filter, gainNode, release, shaper, type LeadVoice } from './core';
import { biquad, cached, depthOf, noise, normalize, playBuffer, pluckString, random, type StringTone } from './samples';

// Instrumentos de big band: batería de jazz (ride, hi-hat de pie, tarola, bombo, crash),
// contrabajo pulsado, sección de metales, saxofón tenor, vibráfono y trompetas.

/** Frecuencias de los osciladores cuadrados del platillo de la TR-808: suenan a metal inarmónico. */
const METAL = [205.3, 304.4, 369.6, 522.7, 540, 800];

function metal(sr: number, seconds: number, mult: number, seed: number): Float32Array<ArrayBuffer> {
  const rnd = random(seed);
  const y = new Float32Array(Math.ceil(seconds * sr));
  const phases = METAL.map(() => rnd() * 0.5 + 0.5);
  for (let i = 0; i < y.length; i++) {
    let s = 0;
    for (let k = 0; k < METAL.length; k++) {
      const p = (phases[k] + (METAL[k] * mult * i) / sr) % 1;
      s += p < 0.5 ? 1 : -1;
    }
    y[i] = s / METAL.length;
  }
  return y;
}

/** Ride: el "ping" del palillo sobre un lavado metálico largo. */
function rideBuffer(ctx: BaseAudioContext): AudioBuffer {
  return cached(ctx, 'ride', (sr) => {
    const y = metal(sr, 2.4, 2.1, 3);
    biquad(y, 'highpass', 4500, 0.7, sr);
    biquad(y, 'highpass', 4500, 0.7, sr);
    const hiss = biquad(noise(sr, 2.4, 5), 'highpass', 8000, 0.7, sr);
    for (let i = 0; i < y.length; i++) {
      const t = i / sr;
      const ping =
        Math.sin(2 * Math.PI * 3150 * t) * 0.3 + Math.sin(2 * Math.PI * 4730 * t) * 0.2 + Math.sin(2 * Math.PI * 6020 * t) * 0.12;
      y[i] =
        y[i] * (0.55 * Math.exp(-t / 0.9) + 0.45 * Math.exp(-t / 0.05)) +
        ping * Math.exp(-t / 0.3) +
        hiss[i] * 0.15 * Math.exp(-t / 0.5);
    }
    return normalize(y, 0.8);
  });
}

function chickBuffer(ctx: BaseAudioContext): AudioBuffer {
  return cached(ctx, 'chick', (sr) => {
    const y = metal(sr, 0.15, 2.4, 7);
    biquad(y, 'highpass', 6000, 0.7, sr);
    const body = biquad(noise(sr, 0.15, 9), 'bandpass', 900, 1, sr);
    for (let i = 0; i < y.length; i++) {
      const t = i / sr;
      y[i] = y[i] * Math.exp(-t / 0.022) + body[i] * 0.4 * Math.exp(-t / 0.012);
    }
    return normalize(y, 0.8);
  });
}

function crashBuffer(ctx: BaseAudioContext): AudioBuffer {
  return cached(ctx, 'jazz-crash', (sr) => {
    const y = metal(sr, 3, 1.7, 11);
    biquad(y, 'highpass', 3500, 0.7, sr);
    const hiss = biquad(noise(sr, 3, 13), 'highpass', 4000, 0.7, sr);
    for (let i = 0; i < y.length; i++) {
      const t = i / sr;
      y[i] = (y[i] * 0.6 + hiss[i] * 0.5) * Math.exp(-t / 1.1) * Math.min(1, t / 0.002);
    }
    return normalize(y, 0.8);
  });
}

function snareBuffer(ctx: BaseAudioContext): AudioBuffer {
  return cached(ctx, 'jazz-snare', (sr) => {
    const wires = biquad(noise(sr, 0.35, 17), 'bandpass', 2800, 0.6, sr);
    const y = new Float32Array(wires.length);
    for (let i = 0; i < y.length; i++) {
      const t = i / sr;
      y[i] = Math.sin(2 * Math.PI * 185 * t) * 0.5 * Math.exp(-t / 0.06) + wires[i] * 1.4 * Math.exp(-t / 0.13);
    }
    return normalize(y, 0.8);
  });
}

function kickBuffer(ctx: BaseAudioContext): AudioBuffer {
  return cached(ctx, 'jazz-kick', (sr) => {
    const y = new Float32Array(Math.round(0.4 * sr));
    let phase = 0;
    for (let i = 0; i < y.length; i++) {
      const t = i / sr;
      phase += (2 * Math.PI * (55 + 35 * Math.exp(-t / 0.03))) / sr;
      y[i] = Math.sin(phase) * Math.exp(-t / 0.2);
    }
    return normalize(y, 0.8);
  });
}

/** Batería de jazz tocada con baquetas. */
export class JazzKit {
  constructor(
    private readonly ctx: BaseAudioContext,
    private readonly out: AudioNode,
  ) {}

  ride(t: number, v = 0.5): void {
    playBuffer(this.ctx, this.out, rideBuffer(this.ctx), t, v);
  }
  chick(t: number, v = 0.4): void {
    playBuffer(this.ctx, this.out, chickBuffer(this.ctx), t, v);
  }
  crash(t: number, v = 0.6): void {
    playBuffer(this.ctx, this.out, crashBuffer(this.ctx), t, v);
  }
  snare(t: number, v = 0.6): void {
    playBuffer(this.ctx, this.out, snareBuffer(this.ctx), t, v);
  }
  kick(t: number, v = 0.6): void {
    playBuffer(this.ctx, this.out, kickBuffer(this.ctx), t, v);
  }
}

// ───────────────────────────── Contrabajo ─────────────────────────────

export const UPRIGHT: StringTone = { id: 'upright', decay: 2.2, bright: 0.22, pick: 0.22, length: 2.2 };

/** Cuerpo del contrabajo: graves redondos y sin brillo. Devuelve la entrada. */
export function uprightBody(ctx: BaseAudioContext, out: AudioNode): AudioNode {
  const input = filter(ctx, 'highpass', 32);
  const body = filter(ctx, 'peaking', 90, 1.2);
  body.gain.value = 4;
  input.connect(body).connect(filter(ctx, 'lowpass', 1500, 0.6)).connect(out);
  return input;
}

export function walkingBass(ctx: BaseAudioContext, body: AudioNode, midi: number, t: number, dur: number, vel = 1): void {
  pluckString(ctx, body, midi, t, UPRIGHT, vel, dur);
}

// ───────────────────────────── Metales ─────────────────────────────

/**
 * Una voz de metal: dos sierras con el filtro que se abre al soplar (el "blat" del ataque), una
 * pequeña subida de afinación al empezar y vibrato en las notas largas. `bright` 0..1.
 */
function brassVoice(ctx: BaseAudioContext, out: AudioNode, midi: number, t: number, dur: number, vel: number, bright: number): void {
  const f = mtof(midi);
  const end = t + dur;
  const stop = end + 0.3;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.13 * vel, t + 0.025);
  g.gain.setTargetAtTime(0.1 * vel, t + 0.025, 0.15);
  g.gain.setTargetAtTime(0, end, 0.045);
  g.connect(out);
  const lp = filter(ctx, 'lowpass', f * 2, 1.4);
  lp.frequency.setValueAtTime(f * 1.5, t);
  lp.frequency.linearRampToValueAtTime(Math.min(9000, f * (3 + 7 * bright)), t + 0.04);
  lp.frequency.setTargetAtTime(Math.min(7000, f * (2 + 4 * bright)), t + 0.04, 0.12);
  lp.frequency.setTargetAtTime(f, end, 0.05);
  lp.connect(g);
  let lfoDepth: GainNode | null = null;
  if (dur > 0.45) {
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 5.5;
    lfoDepth = ctx.createGain();
    lfoDepth.gain.setValueAtTime(0, t);
    lfoDepth.gain.setValueAtTime(0, t + 0.2);
    lfoDepth.gain.linearRampToValueAtTime(14, t + 0.45);
    lfo.connect(lfoDepth);
    lfo.start(t);
    lfo.stop(stop);
    release(lfo, lfoDepth);
  }
  for (const det of [-6, 6]) {
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = f;
    o.detune.setValueAtTime(det - 45, t);
    o.detune.linearRampToValueAtTime(det, t + 0.05);
    if (lfoDepth) lfoDepth.connect(o.detune);
    o.connect(lp);
    o.start(t);
    o.stop(stop);
    release(o, lp);
  }
}

/** Sección de metales tocando un acorde (`notes`), una voz por nota. */
export function brass(ctx: BaseAudioContext, out: AudioNode, notes: readonly number[], t: number, dur: number, vel = 1, bright = 0.6): void {
  for (const n of notes) brassVoice(ctx, out, n, t, dur, vel, bright);
}

/** Trompetas con trombones una octava abajo, como guitarra principal del shout chorus. */
export function brassLead(ctx: BaseAudioContext, out: AudioNode): LeadVoice {
  return (midi, t, dur, poly) => {
    const v = 1 / Math.sqrt(poly);
    brassVoice(ctx, out, midi, t, dur, 1.25 * v, 0.9);
    brassVoice(ctx, out, midi - 12, t, dur, 0.8 * v, 0.5);
  };
}

// ───────────────────────────── Saxofón ─────────────────────────────

/**
 * Saxofón tenor: sierra con un filtro que sigue al soplido, formantes de la campana, soplo y
 * saturación suave. Las notas ligadas se deslizan desde la anterior; las demás entran desde abajo.
 */
export function saxLead(ctx: BaseAudioContext, out: AudioNode): LeadVoice {
  const input = ctx.createGain();
  const f1 = filter(ctx, 'peaking', 1100, 1.2);
  f1.gain.value = 5;
  const f2 = filter(ctx, 'peaking', 2600, 1.5);
  f2.gain.value = 3;
  input.connect(shaper(ctx, 1.6)).connect(f1).connect(f2).connect(filter(ctx, 'lowpass', 5200, 0.7)).connect(out);
  const breathBuf = cached(ctx, 'sax-breath', (sr) => noise(sr, 2, 29));
  let prevEnd = -1;
  let prevMidi = 0;

  return (midi, t, dur, poly) => {
    const f = mtof(midi);
    const end = t + dur;
    const stop = end + 0.25;
    const legato = poly === 1 && t - prevEnd < 0.06;
    const amp = 0.3 / Math.sqrt(poly);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(amp, t + (legato ? 0.012 : 0.03));
    g.gain.setTargetAtTime(amp * 0.8, t + 0.03, 0.15);
    g.gain.setTargetAtTime(0, end, 0.035);
    g.connect(input);
    const lp = filter(ctx, 'lowpass', f * 4, 2);
    lp.frequency.setValueAtTime(f * (legato ? 4 : 2.5), t);
    lp.frequency.linearRampToValueAtTime(Math.min(7000, f * 9), t + 0.03);
    lp.frequency.setTargetAtTime(Math.min(5000, f * 5), t + 0.04, 0.1);
    lp.connect(g);

    let lfoDepth: GainNode | null = null;
    if (dur > 0.3) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 5;
      lfoDepth = ctx.createGain();
      lfoDepth.gain.setValueAtTime(0, t);
      lfoDepth.gain.setValueAtTime(0, t + 0.15);
      lfoDepth.gain.linearRampToValueAtTime(20, t + 0.4);
      lfo.connect(lfoDepth);
      lfo.start(t);
      lfo.stop(stop);
      release(lfo, lfoDepth);
    }
    for (const [type, level] of [['sawtooth', 1], ['square', 0.25]] as const) {
      const o = ctx.createOscillator();
      o.type = type;
      if (legato) {
        o.frequency.setValueAtTime(mtof(prevMidi), t);
        o.frequency.exponentialRampToValueAtTime(f, t + 0.03);
      } else {
        o.frequency.value = f;
        o.detune.setValueAtTime(-70, t);
        o.detune.linearRampToValueAtTime(0, t + 0.07);
      }
      if (lfoDepth) lfoDepth.connect(o.detune);
      const lvl = gainNode(ctx, level, lp);
      o.connect(lvl);
      o.start(t);
      o.stop(stop);
      release(o, lvl);
    }

    const breath = ctx.createBufferSource();
    breath.buffer = breathBuf;
    breath.loop = true;
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(amp * (legato ? 0.1 : 0.35), t);
    bg.gain.setTargetAtTime(amp * 0.08, t, 0.04);
    bg.gain.setTargetAtTime(0, end, 0.04);
    breath.connect(filter(ctx, 'bandpass', Math.min(6000, f * 3), 1)).connect(bg).connect(f1);
    breath.start(t, (midi * 0.137) % 1.5);
    breath.stop(stop);
    release(breath, bg);

    prevEnd = end;
    prevMidi = midi;
  };
}

// ───────────────────────────── Vibráfono ─────────────────────────────

/** Parciales de la lámina del vibráfono: [relación, amplitud, fracción del decaimiento]. */
const VIBES_PARTIALS = [
  [1, 1, 1],
  [4, 0.22, 0.12],
  [9.9, 0.07, 0.03],
] as const;

/** Vibráfono: láminas con el trémolo del motor; el pedal deja sonar un poco las notas. */
export function vibesLead(ctx: BaseAudioContext, out: AudioNode): LeadVoice {
  const trem = ctx.createGain();
  trem.gain.value = 0.8;
  trem.connect(out);
  const motor = ctx.createOscillator();
  motor.frequency.value = 5.2;
  motor.connect(depthOf(ctx, 0.2, trem.gain));
  motor.start(0);
  const mallet = cached(ctx, 'mallet', (sr) => {
    const y = biquad(noise(sr, 0.02, 31), 'bandpass', 2500, 1, sr);
    for (let i = 0; i < y.length; i++) y[i] *= Math.exp(-i / sr / 0.004);
    return normalize(y, 1);
  });

  return (midi, t, dur, poly) => {
    const f = mtof(midi);
    const v = 0.38 / Math.sqrt(poly);
    const tau = Math.max(0.45, 2 - (midi - 53) * 0.045);
    const end = t + Math.max(dur + 0.3, 0.5);
    for (const [ratio, amp, speed] of VIBES_PARTIALS) {
      if (f * ratio > 16000) continue;
      const o = ctx.createOscillator();
      o.frequency.value = f * ratio;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(amp * v, t + 0.002);
      g.gain.setTargetAtTime(0, t + 0.002, tau * speed);
      g.gain.setTargetAtTime(0, end, 0.07);
      o.connect(g).connect(trem);
      o.start(t);
      o.stop(Math.min(t + tau * speed * 6, end + 0.4));
      release(o, g);
    }
    playBuffer(ctx, trem, mallet, t, v * 0.25);
  };
}
