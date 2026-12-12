import { mtof } from '../dsp';
import { filter, gainNode, release, type LeadVoice } from './core';
import { biquad, cached, noise, normalize, playBuffer, pluckString, random, saturate, type StringTone } from './samples';

// Instrumentos flamencos: guitarra de nailon (Karplus-Strong con la resonancia de la caja),
// palmas, cajón, zapateado, bajo sin trastes y flauta.

export const NYLON: StringTone = { id: 'nylon', decay: 3.4, bright: 0.4, pick: 0.14, length: 3.2 };
/** Cuerdas de la guitarra de acompañamiento: más brillantes y con menos sustain. */
export const NYLON_RHYTHM: StringTone = { id: 'nylon-r', decay: 1.6, bright: 0.6, pick: 0.2, length: 1.6 };

/** Caja de la guitarra: resonancia de aire y de la tapa, y menos agudos ásperos. Devuelve la entrada. */
export function guitarBody(ctx: BaseAudioContext, out: AudioNode): AudioNode {
  const input = filter(ctx, 'highpass', 75);
  const air = filter(ctx, 'peaking', 105, 1.4);
  air.gain.value = 5;
  const wood = filter(ctx, 'peaking', 230, 1.2);
  wood.gain.value = 2.5;
  const presence = filter(ctx, 'peaking', 2600, 0.9);
  presence.gain.value = 2.5;
  input.connect(air).connect(wood).connect(presence).connect(filter(ctx, 'lowpass', 7500)).connect(out);
  return input;
}

/** Guitarra de nailon como guitarra principal: los acordes se rasguean del grave al agudo. */
export function nylonLead(ctx: BaseAudioContext, out: AudioNode): LeadVoice {
  const body = guitarBody(ctx, out);
  let lastT = -1;
  let k = 0;
  return (midi, t, dur, poly) => {
    k = t === lastT ? k + 1 : 0;
    lastT = t;
    pluckString(ctx, body, midi, t + k * 0.012, NYLON, 0.8 / Math.sqrt(poly), Math.max(dur + 0.12, 0.3));
  };
}

// ───────────────────────────── Percusión ─────────────────────────────

/** Palmas de un grupo de palmeros: claras (agudas, secas) o sordas (con la mano ahuecada). */
function palmaBuffer(ctx: BaseAudioContext, sorda: boolean, variant: number): AudioBuffer {
  return cached(ctx, `palma:${sorda}:${variant}`, (sr) => {
    const rnd = random(31 + variant * 17 + (sorda ? 500 : 0));
    const y = new Float32Array(Math.round(0.2 * sr));
    const offsets = [0, 0.006 + rnd() * 0.003, 0.013 + rnd() * 0.004];
    offsets.forEach((o, c) => {
      const start = Math.round(o * sr);
      const amp = c === 0 ? 1 : 0.65;
      for (let i = start; i < y.length; i++) {
        const tt = (i - start) / sr;
        y[i] += amp * rnd() * (Math.exp(-tt / (sorda ? 0.014 : 0.009)) + 0.08 * Math.exp(-tt / 0.05));
      }
    });
    if (sorda) {
      biquad(y, 'lowpass', 1000, 0.7, sr);
      biquad(y, 'bandpass', 650, 0.9, sr);
    } else {
      biquad(y, 'bandpass', 1500, 0.9, sr);
      biquad(y, 'highpass', 700, 0.7, sr);
    }
    return normalize(y);
  });
}

let palmaVariant = 0;
export function palma(ctx: BaseAudioContext, out: AudioNode, t: number, vel = 1, sorda = false): void {
  palmaVariant = (palmaVariant + 1) % 4;
  playBuffer(ctx, out, palmaBuffer(ctx, sorda, palmaVariant), t, vel);
}

/** Cajón: golpe grave en el centro de la tapa, o agudo en la orilla (con las bordonas). */
function cajonBuffer(ctx: BaseAudioContext, slap: boolean): AudioBuffer {
  return cached(ctx, `cajon:${slap}`, (sr) => {
    const len = Math.round(0.4 * sr);
    const y = new Float32Array(len);
    if (!slap) {
      let phase = 0;
      const thump = biquad(noise(sr, 0.4, 7), 'lowpass', 400, 0.7, sr);
      for (let i = 0; i < len; i++) {
        const tt = i / sr;
        phase += (2 * Math.PI * (60 + 45 * Math.exp(-tt / 0.025))) / sr;
        y[i] = Math.sin(phase) * Math.exp(-tt / 0.15) + thump[i] * 0.6 * Math.exp(-tt / 0.012);
      }
      return normalize(saturate(y, 1.6));
    }
    const wires = biquad(noise(sr, 0.4, 11), 'bandpass', 2800, 0.7, sr);
    const crack = biquad(noise(sr, 0.4, 13), 'highpass', 3500, 0.7, sr);
    for (let i = 0; i < len; i++) {
      const tt = i / sr;
      y[i] =
        Math.sin(2 * Math.PI * 220 * tt) * 0.5 * Math.exp(-tt / 0.045) +
        wires[i] * 1.6 * Math.exp(-tt / 0.08) +
        crack[i] * 1.2 * Math.exp(-tt / 0.006);
    }
    return normalize(saturate(y, 1.3));
  });
}

export function cajon(ctx: BaseAudioContext, out: AudioNode, t: number, slap: boolean, vel = 1): void {
  playBuffer(ctx, out, cajonBuffer(ctx, slap), t, vel);
}

/** Zapateado: golpe seco del tacón sobre la tarima. */
export function tacon(ctx: BaseAudioContext, out: AudioNode, t: number, vel = 1): void {
  const buf = cached(ctx, 'tacon', (sr) => {
    const y = biquad(noise(sr, 0.15, 17), 'highpass', 1200, 0.7, sr);
    for (let i = 0; i < y.length; i++) {
      const tt = i / sr;
      y[i] = y[i] * Math.exp(-tt / 0.008) + Math.sin(2 * Math.PI * 380 * tt) * 0.5 * Math.exp(-tt / 0.03);
    }
    return normalize(y);
  });
  playBuffer(ctx, out, buf, t, vel);
}

/** Golpe de la mano sobre la tapa de la guitarra al rasguear. */
export function golpe(ctx: BaseAudioContext, out: AudioNode, t: number, vel = 1): void {
  const buf = cached(ctx, 'golpe', (sr) => {
    const y = biquad(noise(sr, 0.1, 19), 'bandpass', 900, 1.2, sr);
    for (let i = 0; i < y.length; i++) {
      const tt = i / sr;
      y[i] = y[i] * Math.exp(-tt / 0.012) + Math.sin(2 * Math.PI * 140 * tt) * 0.3 * Math.exp(-tt / 0.03);
    }
    return normalize(y);
  });
  playBuffer(ctx, out, buf, t, vel);
}

// ───────────────────────────── Bajo y flauta ─────────────────────────────

/** Bajo eléctrico sin trastes, redondo; `from` = nota desde la que se desliza. */
export function fretlessBass(ctx: BaseAudioContext, out: AudioNode, midi: number, t: number, dur: number, vel = 1, from?: number): void {
  const f = mtof(midi);
  const end = t + dur;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.5 * vel, t + 0.012);
  g.gain.setTargetAtTime(0.32 * vel, t + 0.012, 0.4);
  g.gain.setTargetAtTime(0, end, 0.05);
  const lp = filter(ctx, 'lowpass', 1400, 1.5);
  lp.frequency.setValueAtTime(1500, t);
  lp.frequency.setTargetAtTime(480, t, 0.12);
  lp.connect(g).connect(out);
  for (const [type, level] of [['triangle', 1], ['sine', 0.7]] as const) {
    const o = ctx.createOscillator();
    o.type = type;
    if (from !== undefined) {
      o.frequency.setValueAtTime(mtof(from), t);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.07);
    } else {
      o.frequency.value = f;
    }
    const lvl = gainNode(ctx, level, lp);
    o.connect(lvl);
    o.start(t);
    o.stop(end + 0.3);
    release(o, lvl);
  }
}

/** Flauta: senoide con un poco de triangular, soplo al atacar y vibrato en las notas largas. */
export function flute(ctx: BaseAudioContext, out: AudioNode, midi: number, t: number, dur: number, vel = 1): void {
  const f = mtof(midi);
  const end = t + dur;
  const stop = end + 0.25;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.2 * vel, t + 0.05);
  g.gain.setTargetAtTime(0, end, 0.06);
  g.connect(out);
  const oscs: OscillatorNode[] = [];
  for (const [type, ratio, level] of [['sine', 1, 1], ['triangle', 1, 0.25], ['sine', 2, 0.12]] as const) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = f * ratio;
    const lvl = gainNode(ctx, level, g);
    o.connect(lvl);
    o.start(t);
    o.stop(stop);
    release(o, lvl);
    oscs.push(o);
  }
  if (dur > 0.4) {
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 5.2;
    const depth = ctx.createGain();
    depth.gain.setValueAtTime(0, t);
    depth.gain.setValueAtTime(0, t + 0.25);
    depth.gain.linearRampToValueAtTime(14, t + 0.55);
    lfo.connect(depth);
    for (const o of oscs) depth.connect(o.detune);
    lfo.start(t);
    lfo.stop(stop);
    release(lfo, depth);
  }
  // Soplo: ruido filtrado, más fuerte en el ataque.
  const breath = ctx.createBufferSource();
  breath.buffer = cached(ctx, 'breath', (sr) => noise(sr, 2, 23));
  breath.loop = true;
  const bg = ctx.createGain();
  bg.gain.setValueAtTime(0, t);
  bg.gain.linearRampToValueAtTime(0.05 * vel, t + 0.02);
  bg.gain.setTargetAtTime(0.012 * vel, t + 0.02, 0.06);
  bg.gain.setTargetAtTime(0, end, 0.05);
  breath.connect(filter(ctx, 'bandpass', Math.min(8000, f * 3), 0.8)).connect(bg).connect(out);
  breath.start(t, Math.random() * 1.5);
  breath.stop(stop);
  release(breath, bg);
}
