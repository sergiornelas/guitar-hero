// Electricidad constante a lo largo de los dos bordes de la autopista (la "guitarra") con rachas
// largas. Cada borde es una línea quebrada que se regenera ~20 veces por segundo (por eso se ve
// viva y crepitante, sin apagarse), con una rama que salta hacia afuera. Arrays fijos: cero
// asignaciones al jugar. Se dibuja con halo ancho + núcleo blanco (sin shadowBlur por frame).

const POINTS = 28;
const BRANCH = 5;
/** Cada cuánto se regenera la forma quebrada (s). */
const REJITTER = 0.05;
/** Qué tanto se quiebra la línea hacia los lados (fracción del largo del borde). */
const JAG = 0.025;

export class RailLightning {
  private readonly px = new Float32Array(2 * POINTS);
  private readonly py = new Float32Array(2 * POINTS);
  private readonly bx = new Float32Array(2 * BRANCH);
  private readonly by = new Float32Array(2 * BRANCH);
  /** Extremos de cada borde: x0, y0 (cerca), x1, y1 (lejos), para el lado 0 (izq.) y 1 (der.). */
  private readonly ends = new Float32Array(8);
  private scale = 1;
  private timer = REJITTER;

  /** Bordes de la autopista (se llama al cambiar el tamaño de pantalla). */
  setRails(rails: ArrayLike<number>, scale: number): void {
    for (let i = 0; i < 8; i++) this.ends[i] = rails[i];
    this.scale = scale;
    this.timer = REJITTER;
  }

  /**
   * `level` 0..1 (0 = apagada) y `pulse` 0..1 (sube en cada tiempo de la canción).
   * Se espera globalCompositeOperation = 'lighter'.
   */
  draw(ctx: CanvasRenderingContext2D, dt: number, level: number, pulse: number): void {
    if (level <= 0.01) return;
    this.timer += dt;
    if (this.timer >= REJITTER) {
      this.timer = 0;
      this.regenerate(0);
      this.regenerate(1);
    }
    // Constante, con un crepitar leve y un brillo extra en cada tiempo.
    const alpha = level * Math.min(1, 0.7 + 0.15 * Math.random() + 0.25 * pulse);
    const w = this.scale * (0.85 + 0.3 * level);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    this.stroke(ctx, 'rgba(167,139,250,0.3)', 9 * w, alpha);
    this.stroke(ctx, 'rgba(103,232,249,0.65)', 3.5 * w, alpha);
    this.stroke(ctx, '#f0f9ff', 1.5 * w, alpha);
    ctx.globalAlpha = 1;
  }

  private regenerate(side: number): void {
    const e = side * 4;
    const x0 = this.ends[e];
    const y0 = this.ends[e + 1];
    const dx = this.ends[e + 2] - x0;
    const dy = this.ends[e + 3] - y0;
    const len = Math.hypot(dx, dy) || 1;
    let nx = -dy / len;
    let ny = dx / len;
    // La normal apunta hacia afuera de la autopista (izquierda para el borde 0, derecha para el 1).
    if ((side === 0 && nx > 0) || (side === 1 && nx < 0)) {
      nx = -nx;
      ny = -ny;
    }
    const p = side * POINTS;
    for (let k = 0; k < POINTS; k++) {
      const f = k / (POINTS - 1);
      // Más quebrado cerca de los aros (más grande en pantalla), más fino hacia el fondo.
      const jitter = (Math.random() - 0.5) * len * JAG * (1.4 - f);
      this.px[p + k] = x0 + dx * f + nx * jitter;
      this.py[p + k] = y0 + dy * f + ny * jitter;
    }
    // Rama que salta hacia afuera desde un punto al azar.
    const from = 2 + Math.floor(Math.random() * (POINTS - 6));
    let x = this.px[p + from];
    let y = this.py[p + from];
    const step = len * 0.025 * (1.2 - from / POINTS);
    const b = side * BRANCH;
    for (let k = 0; k < BRANCH; k++) {
      this.bx[b + k] = x;
      this.by[b + k] = y;
      x += (dx / len) * step * 0.6 + nx * step * (0.7 + Math.random() * 0.6);
      y += (dy / len) * step * 0.6 + ny * step * (0.7 + Math.random() * 0.6);
    }
  }

  private stroke(ctx: CanvasRenderingContext2D, color: string, width: number, alpha: number): void {
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (let side = 0; side < 2; side++) {
      const p = side * POINTS;
      ctx.moveTo(this.px[p], this.py[p]);
      for (let k = 1; k < POINTS; k++) ctx.lineTo(this.px[p + k], this.py[p + k]);
      const b = side * BRANCH;
      ctx.moveTo(this.bx[b], this.by[b]);
      for (let k = 1; k < BRANCH; k++) ctx.lineTo(this.bx[b + k], this.by[b + k]);
    }
    ctx.stroke();
  }
}
