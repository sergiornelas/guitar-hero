// Tormenta eléctrica en el fondo con rachas de 100: relámpagos que caen del cielo sobre el
// escenario, a los lados de la autopista, con un destello que ilumina toda la pantalla. Caen al
// ritmo (en los tiempos de la canción) y de vez en cuando entre tiempos. Pool fijo de rayos con
// arrays preasignados: cero asignaciones al jugar. Se dibuja detrás de la autopista.

const MAX_BOLTS = 4;
const POINTS = 22;
const BRANCHES = 2;
const BRANCH_POINTS = 7;
/** Duración de un relámpago (s), incluido el parpadeo. */
const LIFE = 0.42;
/** Separación mínima entre dos relámpagos (s). */
const COOLDOWN = 0.22;
/** Probabilidad de que caiga uno en cada tiempo de la canción. */
const BEAT_CHANCE = 0.6;

export class SkyStorm {
  private readonly px = new Float32Array(MAX_BOLTS * POINTS);
  private readonly py = new Float32Array(MAX_BOLTS * POINTS);
  private readonly bx = new Float32Array(MAX_BOLTS * BRANCHES * BRANCH_POINTS);
  private readonly by = new Float32Array(MAX_BOLTS * BRANCHES * BRANCH_POINTS);
  private readonly age = new Float32Array(MAX_BOLTS).fill(LIFE);
  private next = 0;
  private sinceStrike = COOLDOWN;
  /** Próximo relámpago fuera de tiempo (s). */
  private offbeat = 1.5;
  private flash = 0;
  private w = 1;
  private h = 1;
  private scale = 1;

  resize(w: number, h: number): void {
    this.w = w;
    this.h = h;
    this.scale = Math.max(1, Math.min(w, h) / 600);
  }

  clear(): void {
    this.age.fill(LIFE);
    this.flash = 0;
  }

  /**
   * `level` 0..1 (0 = sin tormenta); `beat` = empezó un tiempo de la canción en este frame.
   * Se espera globalCompositeOperation = 'lighter'.
   */
  draw(ctx: CanvasRenderingContext2D, dt: number, level: number, beat: boolean): void {
    this.sinceStrike += dt;
    this.flash *= Math.exp(-dt / 0.09);
    for (let i = 0; i < MAX_BOLTS; i++) this.age[i] += dt;

    if (level > 0.5 && this.sinceStrike >= COOLDOWN) {
      this.offbeat -= dt;
      if ((beat && Math.random() < BEAT_CHANCE) || this.offbeat <= 0) {
        this.strike();
        this.offbeat = 1 + Math.random() * 2;
      }
    }
    if (level <= 0.01) return;

    if (this.flash > 0.01) {
      ctx.globalAlpha = this.flash * level;
      ctx.fillStyle = 'rgba(147,197,253,0.16)';
      ctx.fillRect(0, 0, this.w, this.h);
    }

    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const s = this.scale;
    for (let i = 0; i < MAX_BOLTS; i++) {
      const a = this.age[i];
      if (a >= LIFE) continue;
      // Parpadeo: destello, casi se apaga, segundo destello y se desvanece.
      const flicker = a < 0.06 ? 1 : a < 0.1 ? 0.25 : a < 0.16 ? 0.9 : Math.exp(-(a - 0.16) / 0.08);
      const alpha = level * flicker;
      this.stroke(ctx, i, 'rgba(167,139,250,0.28)', 12 * s, alpha);
      this.stroke(ctx, i, 'rgba(103,232,249,0.6)', 4.5 * s, alpha);
      this.stroke(ctx, i, '#f0f9ff', 1.8 * s, alpha);
    }
    ctx.globalAlpha = 1;
  }

  private strike(): void {
    const i = this.next;
    this.next = (i + 1) % MAX_BOLTS;
    this.age[i] = 0;
    this.sinceStrike = 0;
    this.flash = 1;

    const { w, h } = this;
    // A un lado de la autopista: del cielo hasta el escenario.
    const left = Math.random() < 0.5;
    let x = w * (left ? 0.04 + Math.random() * 0.24 : 0.72 + Math.random() * 0.24);
    let y = -10;
    const endY = h * (0.4 + Math.random() * 0.35);
    const drift = (Math.random() - 0.5) * w * 0.1;
    const stepY = (endY - y) / (POINTS - 1);
    const p = i * POINTS;
    for (let k = 0; k < POINTS; k++) {
      this.px[p + k] = x;
      this.py[p + k] = y;
      x += drift / POINTS + (Math.random() - 0.5) * stepY * 1.4;
      y += stepY * (0.7 + Math.random() * 0.6);
    }

    // Ramas que se desprenden hacia abajo y hacia un lado.
    for (let b = 0; b < BRANCHES; b++) {
      const from = 3 + Math.floor(Math.random() * (POINTS - 8));
      let bx = this.px[p + from];
      let by = this.py[p + from];
      const dir = Math.random() < 0.5 ? -1 : 1;
      const q = (i * BRANCHES + b) * BRANCH_POINTS;
      for (let k = 0; k < BRANCH_POINTS; k++) {
        this.bx[q + k] = bx;
        this.by[q + k] = by;
        bx += dir * stepY * (0.4 + Math.random() * 0.7);
        by += stepY * (0.5 + Math.random() * 0.6);
      }
    }
  }

  private stroke(ctx: CanvasRenderingContext2D, i: number, color: string, width: number, alpha: number): void {
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    const p = i * POINTS;
    ctx.moveTo(this.px[p], this.py[p]);
    for (let k = 1; k < POINTS; k++) ctx.lineTo(this.px[p + k], this.py[p + k]);
    for (let b = 0; b < BRANCHES; b++) {
      const q = (i * BRANCHES + b) * BRANCH_POINTS;
      ctx.moveTo(this.bx[q], this.by[q]);
      for (let k = 1; k < BRANCH_POINTS; k++) ctx.lineTo(this.bx[q + k], this.by[q + k]);
    }
    ctx.stroke();
  }
}
