import { LANE_COLORS, LANE_COUNT } from '../config';
import { NOTE_HIT, NOTE_MISSED, NOTE_PENDING, SUS_ACTIVE, SUS_DROPPED, type Note } from '../song/types';
import { Hud, type HudState } from './hud';
import { RailLightning } from './lightning';
import { NeonBackdrop } from './neon';
import { Particles } from './particles';
import { createSprites, drawSprite, FRET_ASPECT, rgba, STAR_COLOR, STAR_SPARK, type Sprites } from './sprites';
import { SkyStorm } from './storm';

/** Profundidad de la autopista: escala en el extremo lejano = 1 / (1 + Z_RANGE). */
const Z_RANGE = 3.2;
/** Fracción final de la autopista donde las notas aparecen con fundido. */
const FAR_FADE = 0.14;
const GEM_WIDTH = 0.8;
const HOPO_WIDTH = 0.72;
const FRET_WIDTH = 0.86;
/** En pantalla táctil los aros son los botones: más grandes. */
const FRET_WIDTH_TOUCH = 1;
const MAX_RINGS = 24;
/** Racha a la que el fondo llega a su máximo y empiezan a caer rayos. */
const STREAK_FULL = 50;
/** Racha a partir de la cual se desata la tormenta de relámpagos en el fondo. */
const STORM_STREAK = 100;
/** Energía del fondo en los menús (sin partida). */
const IDLE_ENERGY = 0.55;
/** Puntos por borde de la autopista donde nacen las flamas (de los aros hacia el fondo). */
const RING_LIFE = 0.32;
const TAIL_DEAD = '#475569';
const EMPTY: readonly Note[] = [];

export interface Layout {
  w: number;
  h: number;
  cx: number;
  strikeY: number;
  /** Media anchura de la autopista en la línea de golpe. */
  halfW: number;
  laneW: number;
}

/**
 * Proyección: un punto a `u` (0 = línea de golpe, 1 = horizonte; u = segundosHastaLaNota / lookahead)
 * tiene escala s = 1 / (1 + u·Z_RANGE); su y y su x se escalan con s respecto al punto de fuga.
 */
export class Renderer {
  readonly layout: Layout = { w: 0, h: 0, cx: 0, strikeY: 0, halfW: 0, laneW: 0 };
  readonly hud = new Hud();
  private readonly ctx: CanvasRenderingContext2D;
  /** Cielo (fondo opaco). El neón se dibuja encima y la autopista (`bg`, transparente) sobre él. */
  private readonly sky = document.createElement('canvas');
  private readonly neon = new NeonBackdrop();
  /** Electricidad constante en los bordes de la autopista desde 50 notas seguidas. */
  private readonly lightning = new RailLightning();
  /** Intensidad de la electricidad (0..1), suavizada para encenderse y apagarse sin saltos. */
  private lightningLevel = 0;
  /** Relámpagos en el fondo con racha de 100. */
  private readonly storm = new SkyStorm();
  /** 0..1: intensidad de la tormenta, suavizada. */
  private stormLevel = 0;
  /** Fase del tiempo en el frame anterior, para detectar cuándo empieza cada tiempo. */
  private prevBeatFrac = 0;
  /** Intensidad del fondo (0..1) según la racha, suavizada: sube rápido y baja despacio. */
  private energy = IDLE_ENERGY;
  private readonly bg = document.createElement('canvas');
  /** Autopista azul del power up: se superpone al fondo con alfa según `starVis`. */
  private readonly starLayer = document.createElement('canvas');
  private readonly sprites: Sprites = createSprites();
  private readonly particles = new Particles(600);
  private readonly press = new Float32Array(LANE_COUNT);
  private readonly flash = new Float32Array(LANE_COUNT);
  private readonly sparkAcc = new Float32Array(LANE_COUNT);
  /** "Aplastado" del traste al tocarlo (1 → 0). */
  private readonly squash = new Float32Array(LANE_COUNT);
  /** Ondas expansivas (pool fijo): carril, edad, intensidad. */
  private readonly ringLane = new Uint8Array(MAX_RINGS);
  private readonly ringAge = new Float32Array(MAX_RINGS).fill(RING_LIFE);
  private readonly ringPower = new Float32Array(MAX_RINGS);
  private ringNext = 0;
  private fretW = FRET_WIDTH;
  private dpr = 1;
  private vanishY = 0;
  private uBottom = 0;
  private notes: readonly Note[] = EMPTY;
  private renderStart = 0;
  private lookahead = 1.4;
  private beatLen = 0.5;
  private beatOffset = 0;
  /** Pulsos reales (tempo variable) o null para usar beatLen/beatOffset. */
  private beats: readonly number[] | null = null;
  private beatIndex = 0;
  private time = 0;
  private starVis = 0;
  private starActive = false;
  /** Modo táctil: autopista más ancha, línea de golpe más arriba y pads bajo los trastes. */
  private touch = false;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D no disponible');
    this.ctx = ctx;
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
  }

  setChart(notes: readonly Note[], lookahead: number, bpm: number, beatOffset: number, beats?: readonly number[]): void {
    this.notes = notes;
    this.beats = beats && beats.length > 1 ? beats : null;
    this.beatIndex = 0;
    this.renderStart = 0;
    this.lookahead = lookahead;
    this.beatLen = 60 / bpm;
    this.beatOffset = beatOffset;
    this.particles.clear();
    this.stormLevel = 0;
    this.storm.clear();
    this.lightningLevel = 0;
    this.flash.fill(0);
  }

  setTouch(on: boolean): void {
    if (on === this.touch) return;
    this.touch = on;
    this.hud.setTouch(on);
    this.resize();
  }

  clearChart(lookahead: number, bpm: number): void {
    this.setChart(EMPTY, lookahead, bpm, 0);
  }

  /** Traste presionado (tecla o dedo): se aplasta y suelta una onda tenue. */
  tap(lane: number): void {
    this.squash[lane] = 1;
    this.addRing(lane, 0.35);
  }

  hit(mask: number): void {
    const L = this.layout;
    for (let l = 0; l < LANE_COUNT; l++) {
      if ((mask & (1 << l)) === 0) continue;
      this.flash[l] = 1;
      this.addRing(l, 1);
      const x = L.cx + (l - 1.5) * L.laneW;
      const y = L.strikeY - L.laneW * 0.08;
      this.particles.burst(x, y, l, 16, L.laneW * 0.4);
      if (this.starActive) this.particles.burst(x, y, STAR_SPARK, 10, L.laneW * 0.5);
    }
  }

  /** Lluvia de chispas cian a lo ancho de la autopista al activar el power up. */
  starBurst(): void {
    const L = this.layout;
    for (let l = 0; l < LANE_COUNT; l++) {
      this.particles.burst(L.cx + (l - 1.5) * L.laneW, L.strikeY, STAR_SPARK, 22, L.laneW);
    }
  }

  /** `combo` = racha actual (-1 en los menús): enciende el fondo y, desde 50, las flamas. */
  draw(t: number, dt: number, held: number, sustainMask: number, hud: HudState | null, starActive = false, combo = -1): void {
    if (Math.min(window.devicePixelRatio || 1, 2) !== this.dpr) this.resize();
    const ctx = this.ctx;
    const L = this.layout;
    this.time += dt;

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(this.sky, 0, 0, L.w, L.h);
    // Pulso de la canción: sube en cada tiempo y cae rápido (hace latir el neón).
    const beatFrac = ((((t - this.beatOffset) / this.beatLen) % 1) + 1) % 1;
    const target =
      combo < 0 ? IDLE_ENERGY : Math.max(0.12, 0.9 * Math.min(1, combo / STREAK_FULL) + (starActive ? 0.1 : 0));
    this.energy += (target - this.energy) * (1 - Math.exp(-dt / (target > this.energy ? 0.6 : 1.5)));
    this.neon.draw(ctx, this.time, Math.exp(-beatFrac * 5), this.energy, this.dpr);

    // Con 100 notas seguidas, tormenta de relámpagos en el fondo (detrás de la autopista).
    const stormTarget = combo >= STORM_STREAK ? 1 : 0;
    this.stormLevel += (stormTarget - this.stormLevel) * (1 - Math.exp(-dt / 0.25));
    const newBeat = beatFrac < this.prevBeatFrac;
    this.prevBeatFrac = beatFrac;
    ctx.globalCompositeOperation = 'lighter';
    this.storm.draw(ctx, dt, this.stormLevel, newBeat);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;

    ctx.drawImage(this.bg, 0, 0, L.w, L.h);
    this.starActive = starActive;
    this.starVis += ((starActive ? 1 : 0) - this.starVis) * (1 - Math.exp(-dt / 0.15));
    if (this.starVis > 0.01) {
      // Pulso al ritmo de la canción.
      const beatPhase = (t - this.beatOffset) / this.beatLen;
      ctx.globalAlpha = this.starVis * (0.8 + 0.2 * Math.cos(beatPhase * Math.PI * 2));
      ctx.drawImage(this.starLayer, 0, 0, L.w, L.h);
      ctx.globalAlpha = 1;
    }
    this.drawBeatLines(t);

    // Rango visible: puntero que solo avanza (notas ordenadas por tiempo).
    const notes = this.notes;
    const la = this.lookahead;
    const tMin = t + this.uBottom * la - 0.1;
    while (this.renderStart < notes.length && notes[this.renderStart].end < tMin) this.renderStart++;
    const tMax = t + la;
    let last = this.renderStart;
    while (last < notes.length && notes[last].time <= tMax) last++;

    for (let i = this.renderStart; i < last; i++) if (notes[i].sustain > 0) this.drawSustain(notes[i], t);

    this.updateFrets(dt, held, sustainMask);
    const sp = this.sprites;
    for (let l = 0; l < LANE_COUNT; l++) {
      const p = this.press[l];
      if (p < 0.01) continue;
      ctx.globalAlpha = p;
      // Aplastado: el traste se encoge un instante al golpearlo.
      const squash = 1 - 0.16 * this.squash[l];
      drawSprite(ctx, sp.fretPressed[l], L.cx + (l - 1.5) * L.laneW, L.strikeY, L.laneW * this.fretW * squash);
    }

    // Electricidad constante en ambos bordes desde 50 notas seguidas (debajo de las gemas), con la
    // misma intensidad y color siempre.
    ctx.globalCompositeOperation = 'lighter';
    const lightningTarget = combo >= STREAK_FULL ? 0.6 : 0;
    this.lightningLevel +=
      (lightningTarget - this.lightningLevel) * (1 - Math.exp(-dt / (lightningTarget > this.lightningLevel ? 0.15 : 0.35)));
    this.lightning.draw(ctx, dt, this.lightningLevel, Math.exp(-beatFrac * 5));
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;

    // Gemas de lejos a cerca para que las cercanas queden encima.
    for (let i = last - 1; i >= this.renderStart; i--) this.drawGem(notes[i], t);

    ctx.globalCompositeOperation = 'lighter';
    for (let l = 0; l < LANE_COUNT; l++) {
      const f = this.flash[l];
      if (f < 0.01) continue;
      ctx.globalAlpha = f;
      drawSprite(ctx, sp.flash[l], L.cx + (l - 1.5) * L.laneW, L.strikeY, L.laneW * this.fretW * (1.1 + (1 - f) * 0.5));
    }
    this.drawRings(dt);
    this.particles.update(dt);
    this.particles.draw(ctx, sp.spark, L.laneW * 0.16);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;

    if (hud) this.hud.draw(ctx, L, hud, dt);
  }

  private addRing(lane: number, power: number): void {
    const i = this.ringNext;
    this.ringNext = (i + 1) % MAX_RINGS;
    this.ringLane[i] = lane;
    this.ringAge[i] = 0;
    this.ringPower[i] = power;
  }

  /** Ondas expansivas en el traste: elipses que crecen y se desvanecen (se espera modo 'lighter'). */
  private drawRings(dt: number): void {
    const ctx = this.ctx;
    const L = this.layout;
    for (let i = 0; i < MAX_RINGS; i++) {
      if (this.ringAge[i] >= RING_LIFE) continue;
      this.ringAge[i] += dt;
      const k = Math.min(1, this.ringAge[i] / RING_LIFE);
      const power = this.ringPower[i];
      const lane = this.ringLane[i];
      const r = L.laneW * this.fretW * (0.45 + (0.35 + 0.5 * power) * k);
      ctx.globalAlpha = (1 - k) * power;
      ctx.strokeStyle = LANE_COLORS[lane];
      ctx.lineWidth = (2 + 6 * power) * (1 - k);
      ctx.beginPath();
      ctx.ellipse(L.cx + (lane - 1.5) * L.laneW, L.strikeY, r, r * 0.56, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  private updateFrets(dt: number, held: number, sustainMask: number): void {
    const L = this.layout;
    const kPress = 1 - Math.exp(-dt / 0.025);
    const kFlash = Math.exp(-dt / 0.14);
    for (let l = 0; l < LANE_COUNT; l++) {
      const bit = 1 << l;
      this.press[l] += (((held & bit) !== 0 ? 1 : 0) - this.press[l]) * kPress;
      this.flash[l] *= kFlash;
      this.squash[l] *= Math.exp(-dt / 0.06);
      if ((sustainMask & bit) === 0) {
        this.sparkAcc[l] = 0;
        continue;
      }
      // Sustain sonando: brillo pulsante + chispas continuas.
      const glow = 0.5 + 0.15 * Math.sin(this.time * 30 + l);
      if (this.flash[l] < glow) this.flash[l] = glow;
      this.sparkAcc[l] += dt;
      const x = L.cx + (l - 1.5) * L.laneW;
      while (this.sparkAcc[l] > 0.016) {
        this.sparkAcc[l] -= 0.016;
        this.particles.spawn(
          x + (Math.random() - 0.5) * L.laneW * 0.3,
          L.strikeY - L.laneW * 0.1,
          (Math.random() - 0.5) * 160,
          -200 - Math.random() * 260,
          0.25 + Math.random() * 0.2,
          l,
        );
      }
    }
  }

  private drawBeatLines(t: number): void {
    const ctx = this.ctx;
    const L = this.layout;
    const la = this.lookahead;
    const span = L.strikeY - this.vanishY;
    ctx.fillStyle = '#cbd5e1';
    const beats = this.beats;
    const tMin = t + this.uBottom * la;
    let k: number;
    if (beats) {
      // Puntero que solo avanza (retrocede si se reinicia la canción).
      while (this.beatIndex > 0 && beats[this.beatIndex - 1] >= tMin) this.beatIndex--;
      while (this.beatIndex < beats.length && beats[this.beatIndex] < tMin) this.beatIndex++;
      k = this.beatIndex;
    } else {
      k = Math.ceil((tMin - this.beatOffset) / this.beatLen);
    }
    for (; ; k++) {
      if (beats && k >= beats.length) break;
      const u = ((beats ? beats[k] : this.beatOffset + k * this.beatLen) - t) / la;
      if (u > 1) break;
      const s = 1 / (1 + u * Z_RANGE);
      const y = this.vanishY + span * s;
      const hw = L.halfW * s;
      const measure = ((k % 4) + 4) % 4 === 0;
      let a = measure ? 0.5 : 0.18;
      if (u > 1 - FAR_FADE) a *= (1 - u) / FAR_FADE;
      const th = (measure ? 4 : 2) * s;
      ctx.globalAlpha = a;
      ctx.fillRect(L.cx - hw, y - th / 2, hw * 2, th);
    }
    ctx.globalAlpha = 1;
  }

  private drawSustain(n: Note, t: number): void {
    let start = n.time;
    let mode = 0; // 0 normal, 1 sonando, 2 muerto
    if (n.state === NOTE_HIT) {
      if (n.sustainState === SUS_ACTIVE) {
        start = t;
        mode = 1;
      } else if (n.sustainState === SUS_DROPPED) {
        start = n.heldUntil;
        mode = 2;
      } else return;
    } else if (n.state === NOTE_MISSED) {
      mode = 2;
    }
    const la = this.lookahead;
    let u0 = (start - t) / la;
    let u1 = (n.end - t) / la;
    if (u0 < this.uBottom) u0 = this.uBottom;
    if (u1 > 1) u1 = 1;
    if (u1 <= u0) return;
    for (let l = 0; l < LANE_COUNT; l++) if (n.mask & (1 << l)) this.drawTail(l, u0, u1, mode);
  }

  private drawTail(lane: number, u0: number, u1: number, mode: number): void {
    const ctx = this.ctx;
    const L = this.layout;
    const span = L.strikeY - this.vanishY;
    const s0 = 1 / (1 + u0 * Z_RANGE);
    const s1 = 1 / (1 + u1 * Z_RANGE);
    const y0 = this.vanishY + span * s0;
    const y1 = this.vanishY + span * s1;
    const lx = (lane - 1.5) * L.laneW;
    const x0 = L.cx + lx * s0;
    const x1 = L.cx + lx * s1;
    const tw = L.laneW * (mode === 1 ? 0.12 : 0.09);
    ctx.fillStyle = mode === 2 ? TAIL_DEAD : LANE_COLORS[lane];
    if (mode === 1) {
      ctx.globalAlpha = 0.3 + 0.12 * Math.sin(this.time * 32 + lane);
      this.quad(x0, y0, tw * 2.6 * s0, x1, y1, tw * 2.6 * s1);
    }
    ctx.globalAlpha = mode === 2 ? 0.55 : 0.95;
    this.quad(x0, y0, tw * s0, x1, y1, tw * s1);
    if (mode !== 2) {
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = mode === 1 ? 0.75 : 0.35;
      this.quad(x0, y0, tw * 0.3 * s0, x1, y1, tw * 0.3 * s1);
    }
    ctx.globalAlpha = 1;
  }

  private quad(x0: number, y0: number, w0: number, x1: number, y1: number, w1: number): void {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(x0 - w0, y0);
    ctx.lineTo(x0 + w0, y0);
    ctx.lineTo(x1 + w1, y1);
    ctx.lineTo(x1 - w1, y1);
    ctx.closePath();
    ctx.fill();
  }

  private drawGem(n: Note, t: number): void {
    if (n.state === NOTE_HIT) return;
    const u = (n.time - t) / this.lookahead;
    if (u > 1 || u < this.uBottom - 0.1) return;
    const ctx = this.ctx;
    const L = this.layout;
    const s = 1 / (1 + u * Z_RANGE);
    const y = this.vanishY + (L.strikeY - this.vanishY) * s;
    let a = u > 1 - FAR_FADE ? (1 - u) / FAR_FADE : 1;
    const missed = n.state !== NOTE_PENDING;
    if (missed) a *= 0.6;
    ctx.globalAlpha = a;
    const sp = this.sprites;
    const gw = L.laneW * (n.hopo ? HOPO_WIDTH : GEM_WIDTH) * s;
    const star = !missed && n.star >= 0;
    for (let l = 0; l < LANE_COUNT; l++) {
      if ((n.mask & (1 << l)) === 0) continue;
      const x = L.cx + (l - 1.5) * L.laneW * s;
      drawSprite(ctx, missed ? sp.gemDim : n.hopo ? sp.gemHopo[l] : sp.gem[l], x, y, gw);
      if (star) drawSprite(ctx, sp.starOverlay, x, y, gw);
    }
    ctx.globalAlpha = 1;
  }

  private resize(): void {
    const L = this.layout;
    const w = Math.max(1, this.canvas.clientWidth);
    const h = Math.max(1, this.canvas.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    L.w = w;
    L.h = h;
    L.cx = w / 2;
    // En pantalla táctil los aros son los botones: más anchos y donde cae el pulgar.
    L.strikeY = h * (this.touch ? 0.83 : 0.84);
    L.halfW = Math.min(w * (this.touch ? 0.47 : 0.34), h * 0.36);
    this.fretW = this.touch ? FRET_WIDTH_TOUCH : FRET_WIDTH;
    L.laneW = (L.halfW * 2) / LANE_COUNT;
    this.storm.resize(w, h);
    const farY = h * 0.07;
    const farS = 1 / (1 + Z_RANGE);
    this.vanishY = (farY - farS * L.strikeY) / (1 - farS);
    const sBottom = (h + 20 - this.vanishY) / (L.strikeY - this.vanishY);
    this.uBottom = (1 / sBottom - 1) / Z_RANGE;

    // Bordes de la autopista para la electricidad: desde un poco bajo los aros hasta casi el fondo.
    const railNear = 1 / (1 - 0.02 * Z_RANGE);
    const railFar = 1 / (1 + 0.92 * Z_RANGE);
    const ySpan = L.strikeY - this.vanishY;
    this.lightning.setRails(
      [
        L.cx - L.halfW * railNear,
        this.vanishY + ySpan * railNear,
        L.cx - L.halfW * railFar,
        this.vanishY + ySpan * railFar,
        L.cx + L.halfW * railNear,
        this.vanishY + ySpan * railNear,
        L.cx + L.halfW * railFar,
        this.vanishY + ySpan * railFar,
      ],
      Math.max(1, Math.min(w, h) / 600),
    );

    this.buildBackground();
  }

  /** Todo lo estático (fondo, autopista, rieles, trastes en reposo) se dibuja una vez por resize. */
  private buildBackground(): void {
    const L = this.layout;
    const { w, h, cx, strikeY, halfW, laneW } = L;
    const sk = this.sky;
    sk.width = this.canvas.width;
    sk.height = this.canvas.height;
    const gs = sk.getContext('2d')!;
    gs.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    const b = this.bg;
    b.width = this.canvas.width;
    b.height = this.canvas.height;
    const g = b.getContext('2d')!;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, w, h);

    const span = strikeY - this.vanishY;
    const sAt = (u: number) => 1 / (1 + u * Z_RANGE);
    const yAt = (u: number) => this.vanishY + span * sAt(u);
    const quad = (left: number, right: number, u0: number, u1: number) => {
      const s0 = sAt(u0);
      const s1 = sAt(u1);
      g.beginPath();
      g.moveTo(cx + left * s0, yAt(u0));
      g.lineTo(cx + right * s0, yAt(u0));
      g.lineTo(cx + right * s1, yAt(u1));
      g.lineTo(cx + left * s1, yAt(u1));
      g.closePath();
    };
    const uB = this.uBottom;
    const yB = yAt(uB);
    const yF = yAt(1);

    // Cielo (capa propia) y escenario de neón para este tamaño.
    const sky = gs.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#0b0d1c');
    sky.addColorStop(1, '#030409');
    gs.fillStyle = sky;
    gs.fillRect(0, 0, w, h);
    const glow = gs.createRadialGradient(cx, yF, 0, cx, yF, Math.max(w, h) * 0.6);
    glow.addColorStop(0, 'rgba(124,58,237,0.35)');
    glow.addColorStop(1, 'rgba(124,58,237,0)');
    gs.fillStyle = glow;
    gs.fillRect(0, 0, w, h);
    this.neon.build(w, h, this.dpr, cx, yF);

    // Autopista
    const road = g.createLinearGradient(0, yF, 0, yB);
    road.addColorStop(0, '#05060c');
    road.addColorStop(1, '#151b2d');
    g.fillStyle = road;
    quad(-halfW, halfW, uB, 1);
    g.fill();

    for (let l = 0; l < LANE_COUNT; l++) {
      const left = (l - 2) * laneW;
      if (l % 2 === 1) {
        g.fillStyle = 'rgba(255,255,255,0.025)';
        quad(left, left + laneW, uB, 1);
        g.fill();
      }
      const tint = g.createLinearGradient(0, strikeY, 0, yAt(0.45));
      tint.addColorStop(0, rgba(LANE_COLORS[l], 0.14));
      tint.addColorStop(1, rgba(LANE_COLORS[l], 0));
      g.fillStyle = tint;
      quad(left, left + laneW, uB, 0.45);
      g.fill();
    }

    // Separadores de carril
    g.strokeStyle = 'rgba(148,163,184,0.16)';
    g.lineWidth = 1.5;
    for (let i = 1; i < LANE_COUNT; i++) {
      const x = (i - 2) * laneW;
      g.beginPath();
      g.moveTo(cx + x * sAt(uB), yB);
      g.lineTo(cx + x * sAt(1), yF);
      g.stroke();
    }

    // Rieles laterales
    const rail = g.createLinearGradient(0, yB, 0, yF);
    rail.addColorStop(0, 'rgba(226,232,240,0.85)');
    rail.addColorStop(1, 'rgba(226,232,240,0.05)');
    g.strokeStyle = rail;
    g.lineWidth = 4;
    for (const side of [-1, 1]) {
      g.beginPath();
      g.moveTo(cx + side * halfW * sAt(uB), yB);
      g.lineTo(cx + side * halfW * sAt(1), yF);
      g.stroke();
    }

    // Fundido del horizonte
    const fade = g.createLinearGradient(0, yF, 0, yAt(0.78));
    fade.addColorStop(0, 'rgba(5,6,12,1)');
    fade.addColorStop(1, 'rgba(5,6,12,0)');
    g.fillStyle = fade;
    quad(-halfW - 4, halfW + 4, 0.78, 1);
    g.fill();

    // Línea de golpe
    g.save();
    g.shadowColor = 'rgba(255,255,255,0.7)';
    g.shadowBlur = 12;
    g.fillStyle = 'rgba(255,255,255,0.55)';
    g.fillRect(cx - halfW, strikeY - 2, halfW * 2, 4);
    g.restore();

    for (let l = 0; l < LANE_COUNT; l++) {
      drawSprite(g, this.sprites.fret[l], cx + (l - 1.5) * laneW, strikeY, laneW * this.fretW);
    }

    this.buildStarLayer(quad, yB, yF);
  }

  private buildStarLayer(quad: (left: number, right: number, u0: number, u1: number) => void, yB: number, yF: number): void {
    const { cx, strikeY, halfW, laneW } = this.layout;
    const b = this.starLayer;
    b.width = this.canvas.width;
    b.height = this.canvas.height;
    const g = b.getContext('2d')!;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const sAt = (u: number) => 1 / (1 + u * Z_RANGE);

    const tint = g.createLinearGradient(0, yF, 0, yB);
    tint.addColorStop(0, 'rgba(14,116,144,0.05)');
    tint.addColorStop(0.45, 'rgba(14,165,233,0.4)');
    tint.addColorStop(1, 'rgba(56,189,248,0.6)');
    g.fillStyle = tint;
    quad(-halfW, halfW, this.uBottom, 1);
    g.fill();

    g.save();
    g.shadowColor = STAR_COLOR;
    g.shadowBlur = 18;
    g.strokeStyle = STAR_COLOR;
    g.lineWidth = 5;
    for (const side of [-1, 1]) {
      g.beginPath();
      g.moveTo(cx + side * halfW * sAt(this.uBottom), yB);
      g.lineTo(cx + side * halfW * sAt(0.85), this.vanishY + (strikeY - this.vanishY) * sAt(0.85));
      g.stroke();
    }
    // Borde azul en cada traste (sin la línea de golpe que los atravesaba).
    const rx = (laneW * this.fretW) / 2;
    g.lineWidth = Math.max(2, rx * 0.06);
    for (let l = 0; l < LANE_COUNT; l++) {
      g.beginPath();
      g.ellipse(cx + (l - 1.5) * laneW, strikeY, rx, rx * FRET_ASPECT, 0, 0, Math.PI * 2);
      g.stroke();
    }
    g.restore();
  }
}
