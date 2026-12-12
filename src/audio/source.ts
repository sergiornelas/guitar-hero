/**
 * Fuente de audio de una canción. Hoy: stems sintetizados (backing + guitarra principal).
 * Para "My Name Is Jonas" bastará con `new StemSongAudio(bufferDelMp3)` (sin stem de guitarra).
 */
export interface SongAudio {
  readonly duration: number;
  play(ctx: AudioContext, when: number): void;
  stop(fade?: number): void;
  /** Silencia la guitarra principal al fallar, como en Guitar Hero. */
  setLeadAudible(on: boolean): void;
}

export class StemSongAudio implements SongAudio {
  readonly duration: number;
  private sources: AudioBufferSourceNode[] = [];
  private master: GainNode | null = null;
  private leadGain: GainNode | null = null;
  private leadOn = true;

  constructor(
    private readonly backing: AudioBuffer,
    private readonly lead: AudioBuffer | null = null,
  ) {
    this.duration = backing.duration;
  }

  play(ctx: AudioContext, when: number): void {
    this.stop();
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -4;
    limiter.knee.value = 4;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.15;
    limiter.connect(ctx.destination);

    const master = ctx.createGain();
    master.connect(limiter);
    this.master = master;

    const backing = ctx.createBufferSource();
    backing.buffer = this.backing;
    backing.connect(master);
    backing.start(when);
    this.sources.push(backing);

    if (this.lead) {
      const leadGain = ctx.createGain();
      leadGain.connect(master);
      const lead = ctx.createBufferSource();
      lead.buffer = this.lead;
      lead.connect(leadGain);
      lead.start(when);
      this.sources.push(lead);
      this.leadGain = leadGain;
    }
    this.leadOn = true;
  }

  stop(fade = 0): void {
    const master = this.master;
    if (!master) return;
    const now = master.context.currentTime;
    if (fade > 0) master.gain.setTargetAtTime(0, now, fade / 4);
    for (const s of this.sources) s.stop(fade > 0 ? now + fade : 0);
    this.sources = [];
    this.master = null;
    this.leadGain = null;
  }

  setLeadAudible(on: boolean): void {
    if (on === this.leadOn || !this.leadGain) return;
    this.leadOn = on;
    const now = this.leadGain.context.currentTime;
    this.leadGain.gain.setTargetAtTime(on ? 1 : 0.05, now, on ? 0.006 : 0.03);
  }
}
