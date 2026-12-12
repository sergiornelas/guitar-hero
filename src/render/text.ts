/** Texto renderizado una vez en un canvas propio; solo se vuelve a dibujar cuando cambia. */
export class CachedText {
  private readonly canvas = document.createElement('canvas');
  private readonly g: CanvasRenderingContext2D;
  private text: string | null = null;
  private w = 0;
  private h = 0;
  private scale = 1;

  constructor(
    private readonly font: string,
    private readonly color: string,
    private readonly size: number,
    private readonly glow = '',
  ) {
    this.g = this.canvas.getContext('2d')!;
  }

  set(text: string): void {
    if (text === this.text) return;
    this.text = text;
    const g = this.g;
    const d = Math.min(window.devicePixelRatio || 1, 2);
    const pad = this.glow ? 16 : 3;
    g.font = this.font;
    const w = Math.ceil(g.measureText(text).width) + pad * 2;
    const h = Math.ceil(this.size * 1.35) + pad * 2;
    const cw = Math.ceil(w * d);
    const ch = Math.ceil(h * d);
    // Solo se agranda: reasignar el backing store en cada cambio sería caro.
    if (cw > this.canvas.width || ch > this.canvas.height) {
      this.canvas.width = Math.max(cw, this.canvas.width);
      this.canvas.height = Math.max(ch, this.canvas.height);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    g.setTransform(d, 0, 0, d, 0, 0);
    g.font = this.font;
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    g.fillStyle = this.color;
    g.shadowColor = this.glow || 'transparent';
    g.shadowBlur = this.glow ? 14 : 0;
    g.fillText(text, pad, h / 2);
    this.w = w;
    this.h = h;
    this.scale = d;
  }

  /** `align`: 0 = izquierda, 0.5 = centro, 1 = derecha. `y` es el centro vertical. */
  draw(ctx: CanvasRenderingContext2D, x: number, y: number, align = 0, scale = 1): void {
    if (!this.w) return;
    const w = this.w * scale;
    const h = this.h * scale;
    const d = this.scale;
    ctx.drawImage(this.canvas, 0, 0, this.w * d, this.h * d, x - w * align, y - h / 2, w, h);
  }
}
