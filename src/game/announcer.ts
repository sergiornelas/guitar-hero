import type { Crowd } from '../audio/crowd';
import type { Voice } from '../audio/voice';
import type { Scoring } from './scoring';

const STREAK_CHEERS = ['¡Sigue así!', '¡No la sueltes!', '¡Estás en llamas!', '¡Qué racha!', '¡No pares!', '¡Increíble!'];
const STAR_CHEERS = ['¡Power up! ¡A duplicar puntos!', '¡Power up! ¡Rómpela!', '¡Ahora sí, a darle con todo!'];
const RECOVERY_CHEERS = ['¡Así se hace, te estás recuperando!', '¡Eso! ¡Ya regresaste!', '¡Bien! ¡El público vuelve contigo!'];
const END_GREAT = ['¡Qué actuación! ¡Eres una estrella!', '¡Increíble! ¡El público te ama!'];
const END_GOOD = ['¡Bien tocado!', '¡Buena canción! ¡Vamos por otra!'];

/** Rachas que se celebran: 25, 50, 100, 150, 200… */
const firstMilestone = 25;
const nextMilestoneAfter = (m: number) => (m < 50 ? 50 : m + 50);

/** Debajo de esto del medidor de rock, el público abuchea. */
const DANGER_ROCK = 0.3;
const CRITICAL_ROCK = 0.18;
/** Fallos seguidos que provocan abucheo aunque el medidor aguante. */
const MISS_STREAK_BOO = 5;
/** Segundos (de canción) entre abucheos; si la cosa empeora, puede subir de tono antes. */
const BOO_COOLDOWN = 6;
const BOO_ESCALATE_COOLDOWN = 2;
const BOO_SOFT = 0.6;
const BOO_LOUD = 1.1;

/** Decide cuándo la voz anima al jugador y cuándo el público abuchea. */
export class Announcer {
  enabled = true;
  private nextMilestone = firstMilestone;
  private missStreak = 0;
  private danger = false;
  private lastBoo = -Infinity;
  private lastBooLevel = 0;
  /** Última frase elegida, para no repetirla dos veces seguidas. */
  private lastPick = '';

  constructor(
    private readonly voice: Voice,
    private readonly crowd: Crowd,
  ) {}

  reset(): void {
    this.nextMilestone = firstMilestone;
    this.missStreak = 0;
    this.danger = false;
    this.lastBoo = -Infinity;
    this.lastBooLevel = 0;
  }

  hit(): void {
    this.missStreak = 0;
  }

  miss(): void {
    this.missStreak++;
  }

  starActivated(): void {
    this.say(this.pick(STAR_CHEERS), true);
  }

  /** Una vez por frame: sin asignaciones salvo cuando de verdad dice algo. */
  update(t: number, s: Scoring): void {
    if (!this.enabled) return;

    if (s.combo === 0) {
      this.nextMilestone = firstMilestone;
    } else if (s.combo >= this.nextMilestone) {
      this.say(`¡${this.nextMilestone} seguidas! ${this.pick(STREAK_CHEERS)}`);
      this.nextMilestone = nextMilestoneAfter(this.nextMilestone);
    }

    if (this.danger && s.rock > 0.5) {
      this.danger = false;
      this.say(this.pick(RECOVERY_CHEERS));
    }

    // Solo un medidor bajo cuenta como "peligro" (para celebrar la recuperación después).
    if (s.rock < DANGER_ROCK) this.danger = true;
    if (s.rock >= DANGER_ROCK && this.missStreak < MISS_STREAK_BOO) return;
    const level = s.rock < CRITICAL_ROCK ? BOO_LOUD : BOO_SOFT;
    const since = t - this.lastBoo;
    const escalate = level > this.lastBooLevel && since >= BOO_ESCALATE_COOLDOWN;
    if (since >= BOO_COOLDOWN || escalate) {
      this.lastBoo = t;
      this.lastBooLevel = level;
      this.crowd.boo(level, escalate);
    }
  }

  finished(failed: boolean, accuracy: number): void {
    if (!this.enabled) return;
    if (failed) {
      this.crowd.boo(1.3, true);
      return;
    }
    if (accuracy >= 0.9) this.say(this.pick(END_GREAT), true);
    else if (accuracy >= 0.7) this.say(this.pick(END_GOOD), true);
  }

  silence(): void {
    this.voice.stop();
    this.crowd.stop();
  }

  private say(text: string, priority = false): void {
    if (this.enabled) this.voice.say(text, priority);
  }

  private pick(list: readonly string[]): string {
    const options = list.filter((x) => x !== this.lastPick);
    this.lastPick = options[Math.floor(Math.random() * options.length)];
    return this.lastPick;
  }
}
