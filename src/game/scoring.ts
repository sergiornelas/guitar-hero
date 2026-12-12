const NOTE_POINTS = 50;
const SUSTAIN_POINTS_PER_BEAT = 25;
/** Cada frase estrella completada llena un cuarto del medidor de power up. */
export const STAR_PER_PHRASE = 0.25;
/** El medidor lleno dura 32 tiempos (8 compases) de power up. */
const STAR_DRAIN_BEATS = 32;

export class Scoring {
  score = 0;
  combo = 0;
  maxCombo = 0;
  perfect = 0;
  good = 0;
  misses = 0;
  overstrums = 0;
  total = 0;
  /** Medidor de rock: 0 = abucheado (fin de la canción), 1 = al máximo. */
  rock = 0.6;
  /** Medidor de power up (0..1). Se puede activar desde la mitad. */
  star = 0;
  starActive = false;
  private missPenalty = 0.055;

  reset(total: number, missPenalty: number): void {
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.perfect = 0;
    this.good = 0;
    this.misses = 0;
    this.overstrums = 0;
    this.total = total;
    this.rock = 0.6;
    this.star = 0;
    this.starActive = false;
    this.missPenalty = missPenalty;
  }

  get baseMultiplier(): number {
    const c = this.combo;
    return c >= 30 ? 4 : c >= 20 ? 3 : c >= 10 ? 2 : 1;
  }

  /** Con el power up activo el multiplicador se duplica (hasta x8). */
  get multiplier(): number {
    return this.starActive ? this.baseMultiplier * 2 : this.baseMultiplier;
  }

  get starReady(): boolean {
    return !this.starActive && this.star >= 0.5;
  }

  get hits(): number {
    return this.perfect + this.good;
  }

  get accuracy(): number {
    return this.total > 0 ? this.hits / this.total : 0;
  }

  get failed(): boolean {
    return this.rock <= 0;
  }

  hit(perfect: boolean): void {
    this.score += NOTE_POINTS * this.multiplier;
    this.combo++;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    if (perfect) this.perfect++;
    else this.good++;
    this.rock = Math.min(1, this.rock + (this.starActive ? 0.03 : 0.02));
  }

  miss(): void {
    this.combo = 0;
    this.misses++;
    this.rock = Math.max(0, this.rock - this.missPenalty);
  }

  overstrum(): void {
    this.combo = 0;
    this.overstrums++;
    this.rock = Math.max(0, this.rock - this.missPenalty * 0.6);
  }

  sustain(beats: number): void {
    this.score += SUSTAIN_POINTS_PER_BEAT * beats * this.multiplier;
  }

  addStar(amount: number): void {
    this.star = Math.min(1, this.star + amount);
  }

  activateStar(): boolean {
    if (!this.starReady) return false;
    this.starActive = true;
    this.rock = Math.min(1, this.rock + 0.15);
    return true;
  }

  /** Vacía el medidor mientras el power up está activo. */
  tickStar(beats: number): void {
    if (!this.starActive) return;
    this.star -= beats / STAR_DRAIN_BEATS;
    if (this.star <= 0) {
      this.star = 0;
      this.starActive = false;
    }
  }
}
