import { makeNoise, mtof } from '../dsp';
import { filter, gainNode, release, type LeadVoice } from './core';

// Instrumentos "clásicos" sintetizados: piano (aditivo, con martillo y pedal), cuerdas, violín
// solista, coro, campana tubular, golpe de orquesta, clavecín y guitarra limpia. Cada función
// programa una nota (o un acorde) sobre un OfflineAudioContext.

const pianoNoise = new WeakMap<BaseAudioContext, AudioBuffer>();

/** Retardos de los filtros peine de la reverb (los de Freeverb, en segundos). */
const COMBS = [0.0253, 0.0269, 0.029, 0.0307, 0.0322, 0.0338];

/**
 * Reverb de sala ligera: seis filtros peine realimentados con amortiguación de agudos y dos
 * pasa-todo para difuminar (mucho más barata de renderizar que una convolución). `seconds` = tiempo
 * de caída a -60 dB. Devuelve la entrada del envío; la señal húmeda sale hacia `out` con nivel `wet`.
 */
export function reverb(ctx: BaseAudioContext, seconds: number, wet: number, out: AudioNode): AudioNode {
  const input = ctx.createGain();
  const diffuse = filter(ctx, 'allpass', 900, 0.7);
  diffuse.connect(filter(ctx, 'allpass', 2600, 0.7)).connect(gainNode(ctx, wet / COMBS.length, out));
  for (const d of COMBS) {
    const delay = ctx.createDelay(0.1);
    delay.delayTime.value = d;
    // Amortiguación de agudos con un filtro de un polo: el pasa-bajos biquad tiene un pico de
    // resonancia que, dentro del lazo, supera la ganancia 1 y hace crecer la reverb sin fin.
    const pole = Math.exp((-2 * Math.PI * 3800) / ctx.sampleRate);
    const damp = ctx.createIIRFilter([1 - pole], [1, -pole]);
    const fb = gainNode(ctx, Math.pow(10, (-3 * d) / seconds), delay);
    input.connect(delay);
    delay.connect(damp).connect(fb);
    damp.connect(diffuse);
  }
  return input;
}

/** Parciales del piano: amplitud relativa y cuánto más rápido decaen que el fundamental. */
const PIANO_PARTIALS = [
  [1, 1],
  [0.55, 1.6],
  [0.32, 2.2],
  [0.2, 2.9],
  [0.11, 3.6],
  [0.06, 4.4],
] as const;
/** Inarmonicidad de la cuerda: los parciales altos quedan un poco más agudos. */
const PIANO_B = 0.00035;

/**
 * Nota de piano. `dur` = cuánto se mantiene la tecla (o el pedal); al soltarla, los apagadores
 * cortan la nota en ~0.1 s. Las notas graves duran más que las agudas.
 */
export function pianoNote(ctx: BaseAudioContext, out: AudioNode, midi: number, t: number, dur: number, vel = 1): void {
  const f = mtof(midi);
  const decay = Math.min(4.5, Math.max(0.9, 4.2 - (midi - 36) * 0.07));
  const end = t + dur;
  const stop = end + 0.5;
  const note = ctx.createGain();
  note.gain.setValueAtTime(vel * 0.32, t);
  note.gain.setTargetAtTime(0, end, 0.09);
  note.connect(out);
  // Notas agudas y suaves: menos brillo.
  const bright = Math.min(1, 0.55 + vel * 0.45) * (midi > 84 ? 0.6 : 1);
  for (let k = 0; k < PIANO_PARTIALS.length; k++) {
    const [amp, speed] = PIANO_PARTIALS[k];
    const n = k + 1;
    const o = ctx.createOscillator();
    o.frequency.value = f * n * Math.sqrt(1 + PIANO_B * n * n);
    const g = ctx.createGain();
    const a = amp * (k === 0 ? 1 : bright);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(a, t + 0.003);
    g.gain.setTargetAtTime(a * 0.25, t + 0.003, 0.08 / speed);
    g.gain.setTargetAtTime(0, t + 0.15, decay / speed / 3);
    o.connect(g).connect(note);
    o.start(t);
    o.stop(stop);
    // El fundamental es el último en callar: al terminar se lleva también la ganancia de la nota.
    if (k === 0) release(o, note);
    else release(o, g);
  }
  // Golpe del martillo.
  let buf = pianoNoise.get(ctx);
  if (!buf) {
    buf = makeNoise(ctx, 0.5);
    pianoNoise.set(ctx, buf);
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const hg = ctx.createGain();
  hg.gain.setValueAtTime(0.12 * vel, t);
  hg.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
  src.connect(filter(ctx, 'bandpass', Math.min(6000, f * 4), 1.2)).connect(hg).connect(note);
  src.start(t, Math.random() * 0.4);
  src.stop(t + 0.05);
  release(src, hg);
}

/** Piano como guitarra principal: con pedal, cada nota sigue sonando un poco después de soltarla. */
export function pianoLead(ctx: BaseAudioContext, out: AudioNode, pedal = 0.8): LeadVoice {
  return (midi, t, dur, poly) => pianoNote(ctx, out, midi, t, dur + pedal, 0.85 / Math.sqrt(poly));
}

/** Vibrato compartido por las voces de una llamada (cuerdas, coro, violín). */
function vibrato(ctx: BaseAudioContext, t: number, stop: number, rate: number, cents: number, delay: number): GainNode {
  const lfo = ctx.createOscillator();
  lfo.frequency.value = rate;
  const depth = ctx.createGain();
  depth.gain.setValueAtTime(0, t);
  depth.gain.setValueAtTime(0, t + delay);
  depth.gain.linearRampToValueAtTime(cents, t + delay + 0.3);
  lfo.connect(depth);
  lfo.start(t);
  lfo.stop(stop);
  release(lfo, depth);
  return depth;
}

/** Sección de cuerdas: tres sierras desafinadas por nota, ataque lento y filtro que se abre. */
export function strings(ctx: BaseAudioContext, out: AudioNode, notes: readonly number[], t: number, dur: number, vel = 1, attack = 0.35): void {
  const stop = t + dur + 0.7;
  const lp = filter(ctx, 'lowpass', 900, 0.6);
  lp.frequency.setValueAtTime(900, t);
  lp.frequency.linearRampToValueAtTime(2400, t + attack + 0.2);
  lp.connect(out);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime((0.12 * vel) / Math.sqrt(notes.length), t + attack);
  g.gain.setValueAtTime((0.12 * vel) / Math.sqrt(notes.length), t + dur);
  g.gain.linearRampToValueAtTime(0, t + dur + 0.6);
  g.connect(lp);
  const vib = vibrato(ctx, t, stop, 5.3, 7, 0.1);
  for (const midi of notes) {
    for (const detune of [-11, 0, 12]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = mtof(midi);
      o.detune.value = detune;
      vib.connect(o.detune);
      o.connect(g);
      o.start(t);
      o.stop(stop);
      release(o, lp);
    }
  }
}

/** Violín solista: dos sierras con vibrato que entra tarde, arco suave. */
export function violin(ctx: BaseAudioContext, out: AudioNode, midi: number, t: number, dur: number, vel = 1): void {
  const stop = t + dur + 0.4;
  const lp = filter(ctx, 'lowpass', 3200, 0.8);
  const body = filter(ctx, 'peaking', 2800, 1.5);
  body.gain.value = 5;
  lp.connect(body).connect(out);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.13 * vel, t + 0.09);
  g.gain.setValueAtTime(0.13 * vel, t + dur);
  g.gain.linearRampToValueAtTime(0, t + dur + 0.25);
  g.connect(lp);
  const vib = vibrato(ctx, t, stop, 5.8, 22, 0.18);
  for (const detune of [-5, 5]) {
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = mtof(midi);
    o.detune.value = detune;
    vib.connect(o.detune);
    o.connect(g);
    o.start(t);
    o.stop(stop);
    release(o, body);
  }
}

/** Coro "aah": sierras pasadas por los formantes de la vocal A. */
export function choir(ctx: BaseAudioContext, out: AudioNode, notes: readonly number[], t: number, dur: number, vel = 1): void {
  const stop = t + dur + 1;
  const mix = ctx.createGain();
  mix.gain.setValueAtTime(0, t);
  mix.gain.linearRampToValueAtTime((0.5 * vel) / Math.sqrt(notes.length), t + 0.45);
  mix.gain.setValueAtTime((0.5 * vel) / Math.sqrt(notes.length), t + dur);
  mix.gain.linearRampToValueAtTime(0, t + dur + 0.8);
  mix.connect(out);
  const src = ctx.createGain();
  for (const [freq, q, amp] of [
    [730, 7, 1],
    [1090, 9, 0.5],
    [2440, 12, 0.22],
  ] as const) {
    const bp = filter(ctx, 'bandpass', freq, q);
    src.connect(bp).connect(gainNode(ctx, amp, mix));
  }
  const vib = vibrato(ctx, t, stop, 4.8, 12, 0.2);
  for (const midi of notes) {
    for (const detune of [-14, 9]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = mtof(midi);
      o.detune.value = detune;
      vib.connect(o.detune);
      o.connect(src);
      o.start(t);
      o.stop(stop);
      release(o, mix);
    }
  }
}

/** Campana tubular: parciales inarmónicos de decaimiento largo. */
export function bell(ctx: BaseAudioContext, out: AudioNode, midi: number, t: number, vel = 1): void {
  const f = mtof(midi);
  for (const [ratio, amp, decay] of [
    [0.5, 0.35, 3.5],
    [1, 1, 3],
    [1.19, 0.45, 2.2],
    [1.51, 0.5, 2],
    [2, 0.4, 1.6],
    [2.74, 0.3, 1.1],
    [4.07, 0.15, 0.7],
  ] as const) {
    const o = ctx.createOscillator();
    o.frequency.value = f * ratio;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.07 * amp * vel, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0005, t + decay);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + decay + 0.05);
    release(o, g);
  }
}

/** Golpe de orquesta: metales y cuerdas a la vez, ataque seco y caída rápida. */
export function orchestraHit(ctx: BaseAudioContext, out: AudioNode, notes: readonly number[], t: number, dur = 0.25, vel = 1): void {
  const lp = filter(ctx, 'lowpass', 600, 1);
  lp.frequency.setValueAtTime(600, t);
  lp.frequency.linearRampToValueAtTime(4200, t + 0.02);
  lp.frequency.setTargetAtTime(1400, t + 0.03, 0.12);
  lp.connect(out);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime((0.3 * vel) / Math.sqrt(notes.length), t + 0.008);
  g.gain.setTargetAtTime((0.12 * vel) / Math.sqrt(notes.length), t + 0.01, 0.08);
  g.gain.setTargetAtTime(0, t + dur, 0.06);
  g.connect(lp);
  for (const midi of notes) {
    for (const [type, detune, oct] of [
      ['sawtooth', -9, 0],
      ['sawtooth', 9, 0],
      ['square', 0, -12],
    ] as const) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = mtof(midi + oct);
      o.detune.value = detune;
      o.connect(g);
      o.start(t);
      o.stop(t + dur + 0.4);
      release(o, lp);
    }
  }
}

/** Clavecín: cuerdas pulsadas de 8' y 4', ataque muy brillante y caída corta. */
export function harpsichordLead(ctx: BaseAudioContext, out: AudioNode): LeadVoice {
  const input = filter(ctx, 'highpass', 200);
  input.connect(out);
  return (midi, t, dur, poly) => {
    const peak = 0.2 / Math.sqrt(poly);
    const lp = filter(ctx, 'lowpass', 7000, 1.5);
    lp.frequency.setValueAtTime(7000, t);
    lp.frequency.setTargetAtTime(2200, t, 0.06);
    lp.connect(input);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.002);
    g.gain.setTargetAtTime(peak * 0.3, t + 0.002, 0.12);
    g.gain.setTargetAtTime(0, t + dur + 0.05, 0.05);
    g.connect(lp);
    const f = mtof(midi);
    for (const [type, mult, level] of [
      ['sawtooth', 1, 1],
      ['square', 2, 0.35],
    ] as const) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f * mult;
      const lv = ctx.createGain();
      lv.gain.value = level;
      o.connect(lv).connect(g);
      o.start(t);
      o.stop(t + dur + 0.35);
      release(o, lp);
    }
  };
}

/** Guitarra limpia con chorus: ataque brillante que se redondea, para arpegios. */
export function cleanGuitarLead(ctx: BaseAudioContext, out: AudioNode): LeadVoice {
  const input = filter(ctx, 'highpass', 120);
  input.connect(out);
  return (midi, t, dur, poly) => {
    const peak = 0.26 / Math.sqrt(poly);
    const lp = filter(ctx, 'lowpass', 5000, 1);
    lp.frequency.setValueAtTime(5000, t);
    lp.frequency.setTargetAtTime(1600, t, 0.1);
    lp.connect(input);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.003);
    g.gain.setTargetAtTime(peak * 0.45, t + 0.003, 0.18);
    // Deja sonar un poco las notas del arpegio, como con la mano izquierda apoyada.
    g.gain.setTargetAtTime(0, t + dur + 0.25, 0.12);
    g.connect(lp);
    const f = mtof(midi);
    for (const [type, detune] of [
      ['triangle', -7],
      ['triangle', 7],
      ['sawtooth', 0],
    ] as const) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f;
      o.detune.value = detune;
      o.connect(g);
      o.start(t);
      o.stop(t + dur + 0.9);
      release(o, lp);
    }
  };
}

const stormNoise = new WeakMap<BaseAudioContext, AudioBuffer>();

function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  let buf = stormNoise.get(ctx);
  if (!buf) {
    buf = makeNoise(ctx, 4);
    stormNoise.set(ctx, buf);
  }
  return buf;
}

/**
 * Violín solista como guitarra principal: ataque rápido con raspado de arco (aguanta semicorcheas
 * muy rápidas) y vibrato solo en las notas largas, que además entran con un arco más suave.
 */
export function violinLead(ctx: BaseAudioContext, out: AudioNode): LeadVoice {
  const body = filter(ctx, 'peaking', 2600, 1.4);
  body.gain.value = 6;
  body.connect(filter(ctx, 'lowpass', 6500, 0.7)).connect(out);
  return (midi, t, dur, poly) => {
    const long = dur > 0.3;
    const peak = 0.17 / Math.sqrt(poly);
    const stop = t + dur + 0.25;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + (long ? 0.06 : 0.008));
    g.gain.setTargetAtTime(peak * (long ? 0.9 : 0.6), t + 0.03, 0.08);
    g.gain.setTargetAtTime(0, t + dur, long ? 0.06 : 0.02);
    g.connect(body);
    const vib = long ? vibrato(ctx, t, stop, 5.9, 20, 0.15) : null;
    for (const detune of [-4, 4]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = mtof(midi);
      o.detune.value = detune;
      vib?.connect(o.detune);
      o.connect(g);
      o.start(t);
      o.stop(stop);
      release(o, g);
    }
    // Raspado del arco al empezar la nota.
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(ctx);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(peak * 0.5, t);
    sg.gain.exponentialRampToValueAtTime(0.0005, t + 0.035);
    src.connect(filter(ctx, 'bandpass', 3500, 1.5)).connect(sg).connect(body);
    src.start(t, Math.random() * 3);
    src.stop(t + 0.05);
    release(src, sg);
  };
}

/** Cuerdas en spiccato (arco saltado): notas cortas y secas de toda la sección. */
export function spiccato(ctx: BaseAudioContext, out: AudioNode, notes: readonly number[], t: number, dur: number, vel = 1): void {
  const lp = filter(ctx, 'lowpass', 3200, 0.7);
  lp.connect(out);
  const g = ctx.createGain();
  const peak = (0.16 * vel) / Math.sqrt(notes.length);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + 0.005);
  g.gain.setTargetAtTime(0, t + 0.01, Math.max(0.03, dur * 0.45));
  g.connect(lp);
  for (const midi of notes) {
    for (const detune of [-9, 9]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = mtof(midi);
      o.detune.value = detune;
      o.connect(g);
      o.start(t);
      o.stop(t + dur + 0.25);
      release(o, lp);
    }
  }
}

/** Timbal: tono grave con caída de afinación al golpe y el ruido de la baqueta. */
export function timpani(ctx: BaseAudioContext, out: AudioNode, midi: number, t: number, vel = 1): void {
  const f = mtof(midi);
  for (const [ratio, amp, decay] of [
    [1, 1, 1.4],
    [1.5, 0.35, 0.8],
    [1.98, 0.2, 0.5],
  ] as const) {
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(f * ratio * 1.04, t);
    o.frequency.exponentialRampToValueAtTime(f * ratio, t + 0.06);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.45 * amp * vel, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0005, t + decay);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + decay + 0.05);
    release(o, g);
  }
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.25 * vel, t);
  ng.gain.exponentialRampToValueAtTime(0.0005, t + 0.06);
  src.connect(filter(ctx, 'lowpass', 900)).connect(ng).connect(out);
  src.start(t, Math.random() * 3);
  src.stop(t + 0.08);
  release(src, ng);
}

/** Trueno: un chasquido y un retumbo grave que va y viene durante varios segundos. */
export function thunder(ctx: BaseAudioContext, out: AudioNode, t: number, size = 1, length = 3.5): void {
  const buf = noiseBuffer(ctx);
  // Chasquido.
  const crack = ctx.createBufferSource();
  crack.buffer = buf;
  const cg = ctx.createGain();
  cg.gain.setValueAtTime(0.5 * size, t);
  cg.gain.exponentialRampToValueAtTime(0.0005, t + 0.25);
  crack.connect(filter(ctx, 'highpass', 1800)).connect(cg).connect(out);
  crack.start(t, Math.random());
  crack.stop(t + 0.3);
  release(crack, cg);
  // Retumbo: ruido grave con filtro que se va cerrando y ráfagas irregulares.
  const rumble = ctx.createBufferSource();
  rumble.buffer = buf;
  rumble.loop = true;
  const lp = filter(ctx, 'lowpass', 900, 0.5);
  lp.frequency.setValueAtTime(900, t);
  lp.frequency.exponentialRampToValueAtTime(110, t + length);
  const rg = ctx.createGain();
  rg.gain.setValueAtTime(0, t);
  let at = t + 0.03;
  rg.gain.linearRampToValueAtTime(0.9 * size, at);
  while (at < t + length) {
    at += 0.15 + Math.random() * 0.35;
    const fade = 1 - (at - t) / length;
    rg.gain.linearRampToValueAtTime(Math.max(0, size * fade * (0.35 + Math.random() * 0.65)), at);
  }
  rg.gain.linearRampToValueAtTime(0, t + length + 0.2);
  rumble.connect(lp).connect(rg).connect(out);
  rumble.start(t, Math.random() * 2);
  rumble.stop(t + length + 0.3);
  release(rumble, rg);
}

/** Lluvia: ruido agudo y suave durante `dur` segundos. */
export function rain(ctx: BaseAudioContext, out: AudioNode, t: number, dur: number, level = 1): void {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  src.loop = true;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.05 * level, t);
  g.gain.setValueAtTime(0.05 * level, t + dur);
  g.gain.linearRampToValueAtTime(0, t + dur + 0.05);
  src.connect(filter(ctx, 'highpass', 2500)).connect(filter(ctx, 'lowpass', 9000)).connect(g).connect(out);
  src.start(t, Math.random() * 3);
  src.stop(t + dur + 0.1);
  release(src, g);
}
