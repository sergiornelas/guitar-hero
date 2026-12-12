/**
 * Reloj de canción con el audio como fuente de verdad.
 *
 * Se estima `offset = tiempoDeAudio - tiempoDePerformance` (incluye la latencia de salida
 * vía getOutputTimestamp) y se filtra con un paso-bajo. Así el tiempo de canción avanza
 * exactamente al ritmo de performance.now() (scroll perfectamente lineal, sin los saltos
 * de 128 muestras de `currentTime`) pero sin desfasarse del audio.
 */
export class AudioClock {
  /** Calibración manual en segundos: positivo = el audio se oye más tarde. */
  calibration = 0;
  private offset = 0;
  private synced = false;
  private startCtx = 0;

  constructor(private readonly ctx: AudioContext) {}

  /** `ctxTime` = instante (en tiempo del AudioContext) en que suena la posición 0 de la canción. */
  start(ctxTime: number): void {
    this.startCtx = ctxTime;
    this.synced = false;
  }

  resync(): void {
    this.synced = false;
  }

  update(perfMs: number, dt: number): void {
    const raw = this.measure(perfMs);
    if (!this.synced || Math.abs(raw - this.offset) > 0.04) {
      this.offset = raw;
      this.synced = true;
      return;
    }
    this.offset += (raw - this.offset) * (1 - Math.exp(-dt / 0.6));
  }

  songTimeAt(perfMs: number): number {
    return perfMs / 1000 + this.offset - this.startCtx - this.calibration;
  }

  private measure(perfMs: number): number {
    const ctx = this.ctx;
    if (typeof ctx.getOutputTimestamp === 'function') {
      const ts = ctx.getOutputTimestamp();
      if (ts.contextTime && ts.performanceTime) return ts.contextTime - ts.performanceTime / 1000;
    }
    const latency = (ctx.outputLatency || 0) + (ctx.baseLatency || 0);
    return ctx.currentTime - latency - perfMs / 1000;
  }
}
