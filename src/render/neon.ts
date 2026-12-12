import { rgba } from './sprites';

// Fondo de escenario con luces de neón: sol de neón, cuadrícula de suelo, láseres que barren el
// escenario y reflectores en las esquinas. Su intensidad (`energy`, 0..1) crece con la racha del
// jugador: con más energía brilla más y se encienden más láseres. Todo lo que brilla se
// pre-renderiza (shadowBlur una sola vez por resize); en cada frame solo hay unos pocos drawImage
// que laten con el pulso de la canción.

const PINK = '#ff2bd6';
const CYAN = '#22d3ee';
const VIOLET = '#a855f7';
const ORANGE = '#fb923c';

const BEAM_W = 180;
const BEAM_H = 1000;

/**
 * Láseres: origen (fracción del ancho), ángulo base, amplitud, velocidad, desfase, color y la
 * energía a partir de la cual se encienden (más racha → más láseres).
 */
const LASERS = [
  [0.1, -0.45, 0.32, 0.45, 0.0, 0, 0],
  [0.9, 0.45, 0.32, 0.5, 0.9, 1, 0],
  [0.1, -0.2, 0.3, 0.6, 1.7, 1, 0.3],
  [0.9, 0.2, 0.3, 0.38, 2.6, 0, 0.3],
  [0.5, -0.65, 0.5, 0.7, 0.4, 0, 0.65],
  [0.5, 0.65, 0.5, 0.66, 2.1, 1, 0.65],
] as const;

function makeBloom(color: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, 'rgba(255,255,255,0.9)');
  grad.addColorStop(0.15, rgba(color, 0.7));
  grad.addColorStop(1, rgba(color, 0));
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  return c;
}

function makeBeam(color: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = BEAM_W;
  c.height = BEAM_H;
  const g = c.getContext('2d')!;
  // Haz cónico: capas concéntricas, más anchas y tenues hacia afuera.
  for (const [width, alpha] of [
    [1, 0.18],
    [0.55, 0.35],
    [0.18, 0.9],
  ] as const) {
    const grad = g.createLinearGradient(0, 0, 0, BEAM_H);
    grad.addColorStop(0, rgba(color, alpha));
    grad.addColorStop(0.6, rgba(color, alpha * 0.35));
    grad.addColorStop(1, rgba(color, 0));
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(BEAM_W / 2 - 2, 0);
    g.lineTo(BEAM_W / 2 + 2, 0);
    g.lineTo(BEAM_W / 2 + (BEAM_W / 2) * width, BEAM_H);
    g.lineTo(BEAM_W / 2 - (BEAM_W / 2) * width, BEAM_H);
    g.closePath();
    g.fill();
  }
  return c;
}

/** Trazo de neón: halo ancho con desenfoque + núcleo claro. */
function neonStroke(g: CanvasRenderingContext2D, color: string, width: number, path: () => void): void {
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.shadowColor = color;
  g.shadowBlur = width * 6;
  g.strokeStyle = rgba(color, 0.85);
  g.lineWidth = width * 2.2;
  path();
  g.stroke();
  g.shadowBlur = width * 2;
  g.strokeStyle = '#ffffff';
  g.globalAlpha = 0.8;
  g.lineWidth = width * 0.7;
  path();
  g.stroke();
  g.restore();
}

export class NeonBackdrop {
  private readonly tubes = document.createElement('canvas');
  private readonly beams = [makeBeam(PINK), makeBeam(CYAN)];
  /** Reflectores de las esquinas superiores (se encienden con rachas altas). */
  private readonly blooms = [makeBloom(PINK), makeBloom(CYAN)];
  private w = 0;
  private h = 0;

  /** Pre-renderiza la escena de neón para el tamaño actual. `horizonY` = extremo lejano de la autopista. */
  build(w: number, h: number, dpr: number, cx: number, horizonY: number): void {
    this.w = w;
    this.h = h;
    const c = this.tubes;
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    const g = c.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const unit = Math.max(1.5, Math.min(w, h) / 400);

    // Cuadrícula de suelo (se ve a los lados de la autopista).
    g.save();
    g.strokeStyle = rgba(VIOLET, 0.35);
    g.lineWidth = unit;
    g.shadowColor = VIOLET;
    g.shadowBlur = 8;
    for (let k = -14; k <= 14; k++) {
      g.beginPath();
      g.moveTo(cx + k * w * 0.012, horizonY);
      g.lineTo(cx + k * w * 0.16, h);
      g.stroke();
    }
    for (let i = 1; i <= 9; i++) {
      const y = horizonY + (h - horizonY) * (i / 9) ** 2;
      g.globalAlpha = 0.25 + 0.5 * (i / 9);
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(w, y);
      g.stroke();
    }
    g.restore();

    // Sol de neón con franjas, asomando detrás del extremo lejano de la autopista
    // (el horizonte queda muy arriba, así que se dibuja por debajo de él).
    const R = Math.min(w * 0.3, h * 0.2);
    const sy = horizonY + R * 0.45;
    g.save();
    const sun = g.createLinearGradient(0, sy - R, 0, sy + R);
    sun.addColorStop(0, rgba(ORANGE, 0.22));
    sun.addColorStop(1, rgba(PINK, 0.08));
    g.fillStyle = sun;
    g.beginPath();
    g.arc(cx, sy, R, 0, Math.PI * 2);
    g.fill();
    neonStroke(g, PINK, unit * 2, () => {
      g.beginPath();
      g.arc(cx, sy, R, 0, Math.PI * 2);
    });
    for (let i = 1; i <= 3; i++) {
      const y = sy + R * (0.2 + i * 0.18);
      const half = Math.sqrt(Math.max(0, R * R - (y - sy) ** 2));
      neonStroke(g, ORANGE, unit * 1.2, () => {
        g.beginPath();
        g.moveTo(cx - half, y);
        g.lineTo(cx + half, y);
      });
    }
    g.restore();
  }

  /**
   * `pulse` (0..1) sube con cada pulso de la canción y cae rápido; `energy` (0..1) es la racha del
   * jugador (ya suavizada); `time` en segundos.
   */
  draw(ctx: CanvasRenderingContext2D, time: number, pulse: number, energy: number, dpr: number): void {
    const w = this.w;
    const h = this.h;

    // Láseres que barren el escenario: más y más brillantes cuanto mayor es la racha.
    ctx.globalCompositeOperation = 'lighter';
    const beamL = Math.hypot(w, h) * 1.1;
    const beamW = Math.min(w, h) * 0.32;
    const beamAlpha = (0.06 + 0.3 * energy) * (0.55 + 0.45 * pulse);
    for (let i = 0; i < LASERS.length; i++) {
      const [fx, base, amp, speed, phase, color, from] = LASERS[i];
      const on = Math.min(1, Math.max(0, (energy - from) / 0.2));
      if (on <= 0) continue;
      ctx.globalAlpha = beamAlpha * on;
      const a = base + amp * Math.sin(time * speed + phase);
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      ctx.setTransform(cos * dpr, sin * dpr, -sin * dpr, cos * dpr, fx * w * dpr, -10 * dpr);
      ctx.drawImage(this.beams[color], -beamW / 2, 0, beamW, beamL);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Reflectores en las esquinas superiores con rachas altas.
    const bloom = energy * energy * (0.3 + 0.3 * pulse);
    if (bloom > 0.01) {
      const size = Math.min(w, h) * 0.9;
      ctx.globalAlpha = bloom;
      ctx.drawImage(this.blooms[0], -size / 2, -size / 2, size, size);
      ctx.drawImage(this.blooms[1], w - size / 2, -size / 2, size, size);
    }
    ctx.globalCompositeOperation = 'source-over';

    // Sol y cuadrícula: laten con el pulso, brillan más con la racha y parpadean de vez en cuando.
    const flicker = Math.sin(time * 37) * Math.sin(time * 11.3) > 0.96 ? 0.45 : 1;
    ctx.globalAlpha = (0.3 + 0.7 * energy) * (0.65 + 0.35 * pulse) * flicker;
    ctx.drawImage(this.tubes, 0, 0, w, h);
    ctx.globalAlpha = 1;
  }
}
