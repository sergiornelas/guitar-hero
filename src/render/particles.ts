/** Pool fijo de partículas en arrays tipados: nunca asigna memoria mientras se juega. */
export class Particles {
  private readonly x: Float32Array;
  private readonly y: Float32Array;
  private readonly vx: Float32Array;
  private readonly vy: Float32Array;
  private readonly life: Float32Array;
  private readonly max: Float32Array;
  private readonly lane: Uint8Array;
  private count = 0;

  constructor(private readonly cap: number) {
    this.x = new Float32Array(cap);
    this.y = new Float32Array(cap);
    this.vx = new Float32Array(cap);
    this.vy = new Float32Array(cap);
    this.life = new Float32Array(cap);
    this.max = new Float32Array(cap);
    this.lane = new Uint8Array(cap);
  }

  spawn(x: number, y: number, vx: number, vy: number, life: number, lane: number): void {
    if (this.count >= this.cap) return;
    const i = this.count++;
    this.x[i] = x;
    this.y[i] = y;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.life[i] = life;
    this.max[i] = life;
    this.lane[i] = lane;
  }

  burst(x: number, y: number, lane: number, n: number, spread: number): void {
    for (let k = 0; k < n; k++) {
      const ang = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
      const sp = 180 + Math.random() * 420;
      this.spawn(x + (Math.random() - 0.5) * spread, y, Math.cos(ang) * sp, Math.sin(ang) * sp, 0.3 + Math.random() * 0.35, lane);
    }
  }

  clear(): void {
    this.count = 0;
  }

  update(dt: number): void {
    const damp = Math.exp(-dt * 2.5);
    for (let i = 0; i < this.count; ) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        const last = --this.count;
        this.x[i] = this.x[last];
        this.y[i] = this.y[last];
        this.vx[i] = this.vx[last];
        this.vy[i] = this.vy[last];
        this.life[i] = this.life[last];
        this.max[i] = this.max[last];
        this.lane[i] = this.lane[last];
        continue;
      }
      this.vy[i] += 1100 * dt;
      this.vx[i] *= damp;
      this.x[i] += this.vx[i] * dt;
      this.y[i] += this.vy[i] * dt;
      i++;
    }
  }

  /** Se espera globalCompositeOperation = 'lighter'. */
  draw(ctx: CanvasRenderingContext2D, sparks: readonly HTMLCanvasElement[], size: number): void {
    for (let i = 0; i < this.count; i++) {
      const f = this.life[i] / this.max[i];
      const sz = size * (0.35 + 0.65 * f);
      ctx.globalAlpha = f;
      ctx.drawImage(sparks[this.lane[i]], this.x[i] - sz / 2, this.y[i] - sz / 2, sz, sz);
    }
  }
}
