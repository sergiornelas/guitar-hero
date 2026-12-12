import { mtof } from '../dsp';
import { compressor, filter, gainNode, Kit, release, shaper, type LeadVoice } from './core';

// Instrumentos de rock compartidos: bajo, power chords (abiertos o con palm mute) y la guitarra
// principal con distorsión y delay.

export interface RockRig {
  /** Compresor general: lo demás del acompañamiento se conecta aquí. */
  master: AudioNode;
  kit: Kit;
  bass: AudioNode;
  /** Power chords abiertos. */
  open: AudioNode;
  /** Power chords con palm mute. */
  mute: AudioNode;
}

export function createRockRig(ctx: BaseAudioContext): RockRig {
  const master = compressor(ctx, gainNode(ctx, 0.9, ctx.destination));
  const kit = new Kit(ctx, gainNode(ctx, 0.85, master));
  const bass = filter(ctx, 'lowpass', 700);
  bass.connect(gainNode(ctx, 0.5, master));
  const open = ctx.createGain();
  open.connect(shaper(ctx, 6)).connect(filter(ctx, 'lowpass', 3000)).connect(gainNode(ctx, 0.15, master));
  const mute = ctx.createGain();
  mute
    .connect(filter(ctx, 'lowpass', 1000))
    .connect(shaper(ctx, 8))
    .connect(filter(ctx, 'lowpass', 2200))
    .connect(gainNode(ctx, 0.2, master));
  return { master, kit, bass, open, mute };
}

export function bassNote(ctx: BaseAudioContext, out: AudioNode, midi: number, t: number, dur: number): void {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.7, t + 0.006);
  g.gain.setTargetAtTime(0.45, t + 0.006, 0.12);
  g.gain.setTargetAtTime(0, t + dur, 0.025);
  g.connect(out);
  const f = mtof(midi);
  for (const type of ['sawtooth', 'triangle'] as const) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    o.connect(g);
    o.start(t);
    o.stop(t + dur + 0.2);
    release(o, g);
  }
}

export function powerChord(ctx: BaseAudioContext, out: AudioNode, root: number, t: number, dur: number, muted: boolean): void {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(muted ? 0.9 : 0.7, t + 0.004);
  if (muted) {
    g.gain.setTargetAtTime(0, t + 0.01, 0.05);
  } else {
    g.gain.setTargetAtTime(0.5, t + 0.004, 0.3);
    g.gain.setTargetAtTime(0, t + dur, 0.04);
  }
  g.connect(out);
  const stop = t + (muted ? 0.35 : dur + 0.3);
  for (const interval of [0, 7, 12]) {
    for (const detune of [-9, 9]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = mtof(root + interval);
      o.detune.value = detune;
      o.connect(g);
      o.start(t);
      o.stop(stop);
      release(o, g);
    }
  }
}

/** Guitarra principal distorsionada; `delayTime` en segundos (eco rítmico). */
export function rockLead(ctx: BaseAudioContext, delayTime: number): LeadVoice {

  const input = ctx.createGain();
  input.gain.value = 0.9;
  const out = gainNode(ctx, 0.42, ctx.destination);
  input.connect(shaper(ctx, 2.2)).connect(filter(ctx, 'lowpass', 4200, 0.8)).connect(out);
  const delay = ctx.createDelay(1);
  delay.delayTime.value = delayTime;
  const feedback = gainNode(ctx, 0.3, delay);
  out.connect(delay);
  delay.connect(feedback);
  delay.connect(gainNode(ctx, 0.22, ctx.destination));

  return (midi, t, dur, poly) => {
    const peak = 0.3 / Math.sqrt(poly);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.005);
    g.gain.setTargetAtTime(peak * 0.55, t + 0.005, 0.09);
    g.gain.setTargetAtTime(0, t + dur, 0.03);
    g.connect(input);

    const f = mtof(midi);
    const stop = t + dur + 0.25;
    const oscs: OscillatorNode[] = [];
    for (const [type, detune] of [['sawtooth', -7], ['sawtooth', 7], ['square', 0]] as const) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f;
      o.detune.value = detune;
      o.connect(g);
      o.start(t);
      o.stop(stop);
      release(o, g);
      oscs.push(o);
    }
    if (dur > 0.3) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 5.6;
      const depth = ctx.createGain();
      depth.gain.setValueAtTime(0, t);
      depth.gain.linearRampToValueAtTime(16, t + 0.4);
      lfo.connect(depth);
      for (const o of oscs) depth.connect(o.detune);
      lfo.start(t);
      lfo.stop(stop);
      release(lfo, depth);
    }
  };
}
