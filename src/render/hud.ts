import type { Scoring } from '../game/scoring';
import type { Layout } from './renderer';
import { STAR_COLOR } from './sprites';
import { CachedText } from './text';

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const MONO = 'ui-monospace, SFMono-Regular, Menlo, monospace';
const MULT_COLORS = ['#e2e8f0', '#fb923c', '#4ade80', '#c084fc'];
const TAU = Math.PI * 2;

export const JUDGE_PERFECT = 0;
export const JUDGE_GOOD = 1;
export const JUDGE_MISS = 2;

/** 1..4 = número de la cuenta regresiva, 5 = "¡Prepárate!", 0 = nada. */
export const COUNTDOWN_READY = 5;

export interface HudState {
  scoring: Scoring;
  progress: number;
  countdown: number;
  countdownFrac: number;
}

export class Hud {
  debug = false;
  private readonly scoreLabel = new CachedText(`700 13px ${FONT}`, '#94a3b8', 13);
  private readonly scoreText = new CachedText(`800 28px ${FONT}`, '#f8fafc', 28, 'rgba(0,0,0,0.8)');
  private readonly comboLabel = new CachedText(`700 12px ${FONT}`, '#94a3b8', 12);
  private readonly comboText = new CachedText(`800 26px ${FONT}`, '#f8fafc', 26);
  private readonly rockLabel = new CachedText(`800 12px ${FONT}`, '#94a3b8', 12);
  private readonly multTexts = MULT_COLORS.map((c, i) => {
    const t = new CachedText(`900 26px ${FONT}`, c, 26, c);
    t.set(`x${i + 1}`);
    return t;
  });
  /** Multiplicadores del power up: x2, x4, x6, x8. */
  private readonly starMultTexts = [1, 2, 3, 4].map((i) => {
    const t = new CachedText(`900 26px ${FONT}`, STAR_COLOR, 26, STAR_COLOR);
    t.set(`x${i * 2}`);
    return t;
  });
  private readonly starReadyText = new CachedText(`800 12px ${FONT}`, STAR_COLOR, 12, STAR_COLOR);
  private readonly starLabel = new CachedText(`700 11px ${FONT}`, '#94a3b8', 11);
  private readonly powerBanner = new CachedText(`900 44px ${FONT}`, '#ecfeff', 44, STAR_COLOR);
  private readonly phraseBanner = new CachedText(`900 24px ${FONT}`, STAR_COLOR, 24, STAR_COLOR);
  private readonly judgeTexts = (
    [
      ['PERFECTO', '#fde047'],
      ['BIEN', '#7dd3fc'],
      ['FALLO', '#f87171'],
    ] as const
  ).map(([label, color]) => {
    const t = new CachedText(`900 30px ${FONT}`, color, 30, color);
    t.set(label);
    return t;
  });
  private readonly countTexts = ['', '1', '2', '3', '4', '¡PREPÁRATE!'].map((label, i) => {
    const t = new CachedText(`900 ${i === COUNTDOWN_READY ? 56 : 120}px ${FONT}`, '#ffffff', i === COUNTDOWN_READY ? 56 : 120, '#a855f7');
    if (label) t.set(label);
    return t;
  });
  private readonly banner = new CachedText(`900 34px ${FONT}`, '#fde047', 34, '#f59e0b');
  private readonly debugText = new CachedText(`600 12px ${MONO}`, '#a3e635', 12, 'rgba(0,0,0,0.9)');

  private shownScore = -1;
  private shownCombo = -1;
  /** "Pop" del puntaje y del combo al subir (1 → 0). */
  private scorePulse = 0;
  private comboPulse = 0;
  /** Tiempo acumulando puntos de notas sostenidas sin mostrarlos (se muestran en saltos). */
  private pendingTime = 0;
  /** "+N" flotantes junto al puntaje: textos cacheados por valor y un pool de 4. */
  private readonly gainTexts = new Map<number, CachedText>();
  private readonly popText: (CachedText | null)[] = [null, null, null, null];
  private readonly popAge = new Float32Array(4).fill(99);
  private popNext = 0;
  private rock = 0.6;
  private lastMult = 1;
  private multPulse = 0;
  private judgeKind = -1;
  private judgeAge = 0;
  private bannerAge = 99;
  private bannerText: CachedText = this.banner;
  private nextMilestone = 50;
  private star = 0;
  private rockGrad: CanvasGradient | null = null;
  private rockGradTop = -1;
  private rockGradBottom = -1;
  private time = 0;

  constructor() {
    this.scoreLabel.set('PUNTOS');
    this.comboLabel.set('COMBO');
    this.rockLabel.set('ROCK');
    this.starReadyText.set('⇧ SHIFT · POWER UP');
    this.starLabel.set('POWER');
    this.powerBanner.set('¡POWER UP!');
    this.phraseBanner.set('¡FRASE ESTRELLA!');
    this.reset();
  }

  reset(): void {
    this.shownScore = -1;
    this.shownCombo = -1;
    this.scorePulse = 0;
    this.comboPulse = 0;
    this.pendingTime = 0;
    this.popAge.fill(99);
    this.rock = 0.6;
    this.lastMult = 1;
    this.multPulse = 0;
    this.judgeKind = -1;
    this.bannerAge = 99;
    this.nextMilestone = 50;
    this.star = 0;
  }

  starPhrase(): void {
    this.showBanner(this.phraseBanner);
  }

  starActivated(): void {
    this.showBanner(this.powerBanner);
  }

  private showBanner(text: CachedText): void {
    this.bannerText = text;
    this.bannerAge = 0;
  }

  /** En pantalla táctil el power up se activa con el botón ⚡, no con Shift. */
  setTouch(on: boolean): void {
    this.starReadyText.set(on ? 'TOCA ⚡ POWER' : '⇧ SHIFT · POWER UP');
  }

  judgement(kind: number): void {
    this.judgeKind = kind;
    this.judgeAge = 0;
  }

  setDebug(text: string): void {
    this.debugText.set(text);
  }

  draw(ctx: CanvasRenderingContext2D, L: Layout, st: HudState, dt: number): void {
    const s = st.scoring;
    this.time += dt;
    ctx.globalAlpha = 1;

    // Progreso de la canción
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.fillRect(0, 0, L.w, 4);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 0, L.w * st.progress, 4);

    // Puntaje "golpeado": salta directo al nuevo valor con un pop y un "+N". Los puntos que las
    // notas sostenidas suman poco a poco se agrupan y se muestran en saltos, no de uno en uno.
    const score = Math.floor(s.score);
    if (this.shownScore < 0) {
      this.shownScore = score;
      this.scoreText.set(score.toLocaleString('es-ES'));
    }
    const gain = score - this.shownScore;
    this.pendingTime += dt;
    if (gain >= 25 || (gain > 0 && this.pendingTime >= 0.3)) {
      this.shownScore = score;
      this.pendingTime = 0;
      this.scoreText.set(score.toLocaleString('es-ES'));
      this.scorePulse = Math.min(1, 0.45 + gain / 200);
      this.popGain(gain);
    }
    this.scorePulse *= Math.exp(-dt / 0.12);

    const compact = L.cx - L.halfW < 220;
    const dir = compact ? 1 : -1;
    const align = compact ? 0 : 1;
    const ax = compact ? 24 : L.cx - L.halfW - 44;
    const ay = compact ? 64 : L.strikeY - 210;
    this.scoreLabel.draw(ctx, ax, ay - 24, align);
    this.scoreText.draw(ctx, ax, ay, align, 1 + 0.08 * this.scorePulse);
    this.drawGains(ctx, ax, ay - 36, align, dt);

    // Multiplicador
    const mult = s.multiplier;
    if (mult > this.lastMult) this.multPulse = 1;
    this.lastMult = mult;
    this.multPulse *= Math.exp(-dt / 0.18);
    const rx = ax + dir * 38;
    const ry = ay + 78;
    const r = 32 * (1 + this.multPulse * 0.25);
    ctx.fillStyle = 'rgba(2,6,23,0.75)';
    ctx.beginPath();
    ctx.arc(rx, ry, r, 0, TAU);
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.stroke();
    const base = s.baseMultiplier;
    const prog = base >= 4 ? 1 : (s.combo % 10) / 10;
    if (prog > 0) {
      ctx.strokeStyle = s.starActive ? STAR_COLOR : MULT_COLORS[base - 1];
      ctx.beginPath();
      ctx.arc(rx, ry, r, -Math.PI / 2, -Math.PI / 2 + TAU * prog);
      ctx.stroke();
    }
    (s.starActive ? this.starMultTexts : this.multTexts)[base - 1].draw(ctx, rx, ry, 0.5, 1 + this.multPulse * 0.3);

    // Combo
    if (s.combo !== this.shownCombo) {
      if (s.combo > this.shownCombo) this.comboPulse = 1;
      this.shownCombo = s.combo;
      this.comboText.set(String(s.combo));
    }
    this.comboPulse *= Math.exp(-dt / 0.1);
    const comboX = rx + dir * 50;
    this.comboLabel.draw(ctx, comboX, ry - 14, align);
    this.comboText.draw(ctx, comboX, ry + 10, align, 1 + 0.08 * this.comboPulse);

    this.drawStarMeter(ctx, s, dt, compact ? ax : ax - 140, ry + 72, compact);

    this.drawRockMeter(ctx, L, s, dt, compact);
    this.drawJudgement(ctx, L, dt);
    this.drawBanner(ctx, L, s, dt);

    // Cuenta regresiva
    if (st.countdown > 0) {
      const f = st.countdownFrac;
      const ready = st.countdown === COUNTDOWN_READY;
      const sc = ready ? 1 + 0.04 * Math.sin(this.time * 6) : 1 + 0.5 * Math.pow(1 - f, 3);
      ctx.globalAlpha = ready ? 1 : 1 - f * 0.75;
      this.countTexts[st.countdown].draw(ctx, L.cx, L.h * 0.4, 0.5, sc);
    }

    if (this.debug) {
      ctx.globalAlpha = 1;
      this.debugText.draw(ctx, 12, L.h - 18, 0);
    }
    ctx.globalAlpha = 1;
  }

  private popGain(gain: number): void {
    let text = this.gainTexts.get(gain);
    if (!text) {
      text = new CachedText(`800 15px ${FONT}`, '#fde047', 15, '#f59e0b');
      text.set(`+${gain.toLocaleString('es-ES')}`);
      this.gainTexts.set(gain, text);
    }
    const i = this.popNext;
    this.popNext = (i + 1) % this.popText.length;
    this.popText[i] = text;
    this.popAge[i] = 0;
  }

  /** "+N" que suben y se desvanecen sobre el puntaje. */
  private drawGains(ctx: CanvasRenderingContext2D, x: number, y: number, align: number, dt: number): void {
    for (let i = 0; i < this.popText.length; i++) {
      const text = this.popText[i];
      if (!text || this.popAge[i] >= 0.7) continue;
      const age = (this.popAge[i] += dt);
      const k = age / 0.7;
      ctx.globalAlpha = 0.85 * Math.max(0, 1 - k * k);
      text.draw(ctx, x, y - k * 14, align);
    }
    ctx.globalAlpha = 1;
  }

  /** Medidor de power up en 4 segmentos (cada frase estrella llena uno). */
  private drawStarMeter(ctx: CanvasRenderingContext2D, s: Scoring, dt: number, x: number, y: number, compact: boolean): void {
    this.star += (s.star - this.star) * (1 - Math.exp(-dt / 0.1));
    const w = 140;
    const h = 10;
    const gap = 4;
    const seg = (w - gap * 3) / 4;
    this.starLabel.draw(ctx, compact ? x : x + w, y - 12, compact ? 0 : 1);
    for (let i = 0; i < 4; i++) {
      const sx = x + i * (seg + gap);
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(103,232,249,0.12)';
      ctx.fillRect(sx, y, seg, h);
      ctx.strokeStyle = 'rgba(103,232,249,0.45)';
      ctx.lineWidth = 1;
      ctx.strokeRect(sx + 0.5, y + 0.5, seg - 1, h - 1);
      const f = Math.min(1, Math.max(0, this.star * 4 - i));
      if (f <= 0) continue;
      ctx.globalAlpha = s.starActive ? 0.75 + 0.25 * Math.sin(this.time * 12) : 0.95;
      ctx.fillStyle = STAR_COLOR;
      ctx.fillRect(sx, y, seg * f, h);
    }
    if (s.starReady) {
      ctx.globalAlpha = 0.6 + 0.4 * Math.sin(this.time * 8);
      this.starReadyText.draw(ctx, compact ? x : x + w, y + 24, compact ? 0 : 1);
    }
    ctx.globalAlpha = 1;
  }

  private drawRockMeter(ctx: CanvasRenderingContext2D, L: Layout, s: Scoring, dt: number, compact: boolean): void {
    this.rock += (s.rock - this.rock) * (1 - Math.exp(-dt / 0.12));
    const mx = compact ? L.w - 30 : Math.min(L.cx + L.halfW + 52, L.w - 30);
    const top = compact ? 70 : Math.max(60, L.strikeY - 300);
    const bottom = compact ? 260 : L.strikeY - 40;
    const height = bottom - top;
    const bw = 14;

    if (top !== this.rockGradTop || bottom !== this.rockGradBottom || !this.rockGrad) {
      const g = ctx.createLinearGradient(0, bottom, 0, top);
      g.addColorStop(0, '#ef4444');
      g.addColorStop(0.45, '#facc15');
      g.addColorStop(1, '#22c55e');
      this.rockGrad = g;
      this.rockGradTop = top;
      this.rockGradBottom = bottom;
    }

    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(2,6,23,0.75)';
    ctx.fillRect(mx - bw / 2 - 4, top - 4, bw + 8, height + 8);
    if (this.rock < 0.25) {
      ctx.globalAlpha = 0.5 + 0.5 * Math.sin(this.time * 14);
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2;
      ctx.strokeRect(mx - bw / 2 - 4, top - 4, bw + 8, height + 8);
    }
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = this.rockGrad;
    const fillH = height * this.rock;
    ctx.fillRect(mx - bw / 2, bottom - fillH, bw, fillH);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(mx - bw / 2 - 7, bottom - fillH - 2, bw + 14, 4);
    this.rockLabel.draw(ctx, mx, bottom + 20, 0.5);
  }

  private drawJudgement(ctx: CanvasRenderingContext2D, L: Layout, dt: number): void {
    if (this.judgeKind < 0) return;
    this.judgeAge += dt;
    const a = 1 - this.judgeAge / 0.5;
    if (a <= 0) {
      this.judgeKind = -1;
      return;
    }
    const pop = 1 + 0.25 * Math.max(0, 1 - this.judgeAge / 0.08);
    ctx.globalAlpha = a;
    this.judgeTexts[this.judgeKind].draw(ctx, L.cx, L.strikeY - L.laneW * 1.3 - this.judgeAge * 40, 0.5, pop);
    ctx.globalAlpha = 1;
  }

  private drawBanner(ctx: CanvasRenderingContext2D, L: Layout, s: Scoring, dt: number): void {
    if (s.combo === 0) this.nextMilestone = 50;
    else if (s.combo >= this.nextMilestone) {
      this.banner.set(`¡${this.nextMilestone} NOTAS SEGUIDAS!`);
      this.showBanner(this.banner);
      this.nextMilestone += 50;
    }
    if (this.bannerAge > 1.4) return;
    this.bannerAge += dt;
    const t = this.bannerAge / 1.4;
    const a = t < 0.15 ? t / 0.15 : 1 - Math.max(0, (t - 0.6) / 0.4);
    ctx.globalAlpha = Math.max(0, a);
    this.bannerText.draw(ctx, L.cx, L.h * 0.28 - t * 20, 0.5, 1 + 0.15 * Math.max(0, 1 - t / 0.15));
    ctx.globalAlpha = 1;
  }
}
