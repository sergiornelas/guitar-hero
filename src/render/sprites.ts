import { LANE_COLORS } from '../config';

/**
 * Todo lo que tiene brillo/degradados se dibuja una sola vez aquí. En cada frame solo se
 * hace drawImage escalado (nunca shadowBlur en el loop, que es lo que mata los FPS).
 */
export interface Sprite {
  canvas: HTMLCanvasElement;
  /** ancho del canvas / ancho lógico de la gema */
  k: number;
  /** alto / ancho */
  ar: number;
  /** ancla (0..1) del centro de la gema dentro del canvas */
  ax: number;
  ay: number;
}

export interface Sprites {
  gem: Sprite[];
  /** Notas blancas (HOPO): borde y centro blancos brillantes. */
  gemHopo: Sprite[];
  gemDim: Sprite;
  /** Estrella que se dibuja encima de las notas de una frase estrella. */
  starOverlay: Sprite;
  fret: Sprite[];
  fretPressed: Sprite[];
  flash: Sprite[];
  /** Chispas por carril + una cian (índice STAR_SPARK) para el power up. */
  spark: HTMLCanvasElement[];
}

export const STAR_COLOR = '#67e8f9';
export const STAR_SPARK = 4;

const GW = 240;
const GH = 136;
/** Alto/ancho del aro de los trastes. */
export const FRET_ASPECT = GH / GW;
const TAU = Math.PI * 2;

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w);
  c.height = Math.ceil(h);
  return [c, c.getContext('2d')!];
}

function rgb(hex: string): [number, number, number] {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

function mix(hex: string, to: number, t: number): string {
  const [r, g, b] = rgb(hex);
  const m = (c: number) => Math.round(c + (to - c) * t);
  return `rgb(${m(r)},${m(g)},${m(b)})`;
}

const lighten = (hex: string, t: number) => mix(hex, 255, t);
const darken = (hex: string, t: number) => mix(hex, 0, t);

export function rgba(hex: string, a: number): string {
  const [r, g, b] = rgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

function ellipse(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number): void {
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, TAU);
}

function sprite(canvas: HTMLCanvasElement, gemW: number, cx: number, cy: number): Sprite {
  return { canvas, k: canvas.width / gemW, ar: canvas.height / canvas.width, ax: cx / canvas.width, ay: cy / canvas.height };
}

export function drawSprite(ctx: CanvasRenderingContext2D, s: Sprite, x: number, y: number, width: number): void {
  const dw = width * s.k;
  const dh = dw * s.ar;
  ctx.drawImage(s.canvas, x - dw * s.ax, y - dh * s.ay, dw, dh);
}

type GemVariant = 'normal' | 'hopo' | 'dim';

const GEM_PAD = 36;
const GEM_DEPTH = 22;

function makeGem(color: string, variant: GemVariant): Sprite {
  const dim = variant === 'dim';
  const hopo = variant === 'hopo';
  const pad = GEM_PAD;
  const depth = GEM_DEPTH;
  const [c, g] = makeCanvas(GW + pad * 2, GH + depth + pad * 2);
  const cx = c.width / 2;
  const cy = pad + GH / 2;
  const base = dim ? '#64748b' : color;

  // Grosor de la ficha + halo
  g.save();
  if (!dim) {
    g.shadowColor = hopo ? 'rgba(255,255,255,0.95)' : rgba(color, 0.85);
    g.shadowBlur = hopo ? 34 : 28;
  }
  g.fillStyle = darken(base, 0.6);
  g.beginPath();
  g.ellipse(cx, cy, GW / 2, GH / 2, 0, Math.PI, Math.PI * 2);
  g.lineTo(cx + GW / 2, cy + depth);
  g.ellipse(cx, cy + depth, GW / 2, GH / 2, 0, 0, Math.PI);
  g.closePath();
  g.fill();
  g.restore();

  // Aro metálico (blanco brillante en las notas blancas)
  const rim = g.createLinearGradient(0, cy - GH / 2, 0, cy + GH / 2);
  rim.addColorStop(0, '#ffffff');
  rim.addColorStop(0.45, hopo ? '#ffffff' : '#cbd5e1');
  rim.addColorStop(1, hopo ? '#e2e8f0' : '#475569');
  g.fillStyle = rim;
  ellipse(g, cx, cy, GW / 2, GH / 2);
  g.fill();

  // Cuerpo de color
  const body = g.createRadialGradient(cx, cy - GH * 0.18, GW * 0.04, cx, cy, GW * 0.44);
  body.addColorStop(0, lighten(base, 0.55));
  body.addColorStop(0.5, base);
  body.addColorStop(1, darken(base, 0.45));
  g.fillStyle = body;
  ellipse(g, cx, cy, GW * 0.42, GH * 0.39);
  g.fill();

  // Botón central (grande y luminoso en las notas blancas)
  const capR = hopo ? 0.3 : 0.17;
  const cap = g.createRadialGradient(cx - GW * 0.03, cy - GH * 0.06, 2, cx, cy, GW * capR);
  cap.addColorStop(0, '#ffffff');
  cap.addColorStop(0.7, hopo ? '#ffffff' : '#e2e8f0');
  cap.addColorStop(1, hopo ? '#f1f5f9' : '#64748b');
  g.save();
  if (hopo) {
    g.shadowColor = '#ffffff';
    g.shadowBlur = 18;
  }
  g.fillStyle = cap;
  ellipse(g, cx, cy, GW * (capR - 0.01), GH * (capR - 0.02));
  g.fill();
  g.restore();

  if (hopo) {
    // Contorno blanco luminoso: la marca de "nota blanca".
    g.save();
    g.shadowColor = '#ffffff';
    g.shadowBlur = 16;
    g.strokeStyle = '#ffffff';
    g.lineWidth = 8;
    ellipse(g, cx, cy, GW / 2 - 2, GH / 2 - 2);
    g.stroke();
    g.restore();
  }

  // Reflejo
  g.globalAlpha = 0.5;
  g.fillStyle = '#ffffff';
  ellipse(g, cx - GW * 0.13, cy - GH * 0.22, GW * 0.12, GH * 0.06);
  g.fill();

  return sprite(c, GW, cx, cy);
}

/** Misma caja y ancla que una gema: se dibuja con el mismo ancho encima de ella. */
function makeStarOverlay(): Sprite {
  const pad = GEM_PAD;
  const [c, g] = makeCanvas(GW + pad * 2, GH + GEM_DEPTH + pad * 2);
  const cx = c.width / 2;
  const cy = pad + GH / 2;

  // Halo cian alrededor de la gema
  g.save();
  g.shadowColor = STAR_COLOR;
  g.shadowBlur = 24;
  g.strokeStyle = rgba(STAR_COLOR, 0.9);
  g.lineWidth = 7;
  ellipse(g, cx, cy, GW / 2 + 4, GH / 2 + 4);
  g.stroke();
  g.restore();

  // Estrella de 5 puntas, aplastada como la cara de la gema
  const R = GH * 0.62;
  const r = R * 0.45;
  g.save();
  g.translate(cx, cy);
  g.scale(1, GH / GW + 0.08);
  g.beginPath();
  for (let k = 0; k < 10; k++) {
    const rad = k % 2 === 0 ? R : r;
    const a = -Math.PI / 2 + (k * Math.PI) / 5;
    if (k === 0) g.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
    else g.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  g.closePath();
  const fill = g.createRadialGradient(0, -R * 0.2, 2, 0, 0, R);
  fill.addColorStop(0, '#ffffff');
  fill.addColorStop(0.6, '#e0f2fe');
  fill.addColorStop(1, STAR_COLOR);
  g.shadowColor = STAR_COLOR;
  g.shadowBlur = 16;
  g.fillStyle = fill;
  g.fill();
  g.lineWidth = 4;
  g.strokeStyle = '#0e7490';
  g.stroke();
  g.restore();

  return sprite(c, GW, cx, cy);
}

function makeFret(color: string, pressed: boolean): Sprite {
  const pad = 44;
  const [c, g] = makeCanvas(GW + pad * 2, GH + pad * 2);
  const cx = c.width / 2;
  const cy = c.height / 2;

  if (!pressed) {
    g.fillStyle = '#0b1220';
    ellipse(g, cx, cy, GW / 2, GH / 2);
    g.fill();
    g.lineWidth = 6;
    g.strokeStyle = '#94a3b8';
    g.stroke();
    g.lineWidth = 12;
    g.strokeStyle = color;
    ellipse(g, cx, cy, GW * 0.39, GH * 0.37);
    g.stroke();
    g.fillStyle = '#020617';
    ellipse(g, cx, cy, GW * 0.3, GH * 0.28);
    g.fill();
  } else {
    g.save();
    g.shadowColor = color;
    g.shadowBlur = 36;
    const fill = g.createRadialGradient(cx, cy, 4, cx, cy, GW * 0.45);
    fill.addColorStop(0, lighten(color, 0.7));
    fill.addColorStop(0.55, color);
    fill.addColorStop(1, darken(color, 0.3));
    g.fillStyle = fill;
    ellipse(g, cx, cy, GW * 0.45, GH * 0.43);
    g.fill();
    g.restore();
    g.fillStyle = 'rgba(255,255,255,0.75)';
    ellipse(g, cx, cy, GW * 0.16, GH * 0.15);
    g.fill();
  }
  return sprite(c, GW, cx, cy);
}

function makeFlash(color: string): Sprite {
  const W = GW * 2;
  const H = GH * 2.6;
  const [c, g] = makeCanvas(W, H);
  g.translate(W / 2, H / 2);
  g.scale(1, H / W);
  const grad = g.createRadialGradient(0, 0, 0, 0, 0, W / 2);
  grad.addColorStop(0, 'rgba(255,255,255,0.95)');
  grad.addColorStop(0.18, rgba(color, 0.9));
  grad.addColorStop(0.45, rgba(color, 0.35));
  grad.addColorStop(1, rgba(color, 0));
  g.fillStyle = grad;
  g.beginPath();
  g.arc(0, 0, W / 2, 0, TAU);
  g.fill();
  return sprite(c, GW, c.width / 2, c.height / 2);
}

function makeSpark(color: string): HTMLCanvasElement {
  const [c, g] = makeCanvas(48, 48);
  const grad = g.createRadialGradient(24, 24, 0, 24, 24, 24);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.3, rgba(color, 1));
  grad.addColorStop(1, rgba(color, 0));
  g.fillStyle = grad;
  g.fillRect(0, 0, 48, 48);
  return c;
}

export function createSprites(): Sprites {
  return {
    gem: LANE_COLORS.map((c) => makeGem(c, 'normal')),
    gemHopo: LANE_COLORS.map((c) => makeGem(c, 'hopo')),
    gemDim: makeGem('#64748b', 'dim'),
    starOverlay: makeStarOverlay(),
    fret: LANE_COLORS.map((c) => makeFret(c, false)),
    fretPressed: LANE_COLORS.map((c) => makeFret(c, true)),
    flash: LANE_COLORS.map((c) => makeFlash(c)),
    spark: [...LANE_COLORS, STAR_COLOR].map((c) => makeSpark(c)),
  };
}
