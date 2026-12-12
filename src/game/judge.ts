import { STRUM_LENIENCY, WINDOW_HIT, WINDOW_PERFECT } from '../config';
import { NOTE_HIT, NOTE_MISSED, NOTE_PENDING, SUS_ACTIVE, SUS_DONE, SUS_DROPPED, type Note } from '../song/types';
import type { Scoring } from './scoring';

export interface JudgeListener {
  onHit(note: Note, delta: number): void;
  onMiss(note: Note): void;
  onOverstrum(): void;
  onSustainDrop(note: Note): void;
  onStarPhrase(): void;
}

const MAX_ACTIVE = 8;
/** Soltar un sustain en sus últimos milisegundos cuenta como completo. */
const SUSTAIN_GRACE = 0.08;
/** Un rasgueo justo después de tocar una nota blanca con los trastes no cuenta como error. */
const HOPO_STRUM_GRACE = 0.1;

/**
 * Nota simple: el traste de la nota debe estar presionado y ninguno más agudo
 * (se permite dejar pisados trastes inferiores, "anchoring"). Acorde: coincidencia exacta.
 */
function fretsMatch(mask: number, held: number): boolean {
  const h = held & 15;
  if ((mask & (mask - 1)) === 0) return (h & mask) !== 0 && (h & ~((mask << 1) - 1)) === 0;
  return h === mask;
}

export class Judge {
  /** Carriles con un sustain sonando ahora mismo (para chispas y brillo). */
  sustainMask = 0;
  private next = 0;
  private readonly active: Note[] = [];
  private activeCount = 0;
  private pendingStrum = NaN;
  private lastHopoByFret = -Infinity;
  /** Primer y último índice de nota de cada frase estrella. */
  private readonly phraseFirst: Int32Array;
  private readonly phraseLast: Int32Array;

  constructor(
    private readonly notes: readonly Note[],
    private readonly scoring: Scoring,
    private readonly listener: JudgeListener,
    private readonly beatLen: number,
  ) {
    let phrases = 0;
    for (const n of notes) if (n.star >= phrases) phrases = n.star + 1;
    this.phraseFirst = new Int32Array(phrases).fill(-1);
    this.phraseLast = new Int32Array(phrases).fill(-1);
    for (let i = 0; i < notes.length; i++) {
      const s = notes[i].star;
      if (s < 0) continue;
      if (this.phraseFirst[s] < 0) this.phraseFirst[s] = i;
      this.phraseLast[s] = i;
    }
  }

  strum(t: number, held: number): void {
    if (!Number.isNaN(this.pendingStrum)) this.overstrum();
    this.pendingStrum = NaN;
    if (this.tryHit(t, held)) return;
    if (t - this.lastHopoByFret <= HOPO_STRUM_GRACE) return;
    this.pendingStrum = t;
  }

  fretChange(t: number, held: number): void {
    if (!Number.isNaN(this.pendingStrum)) {
      // Un rasgueo que no coincidió aún puede acertar si el acorde se completa dentro del margen.
      if (t - this.pendingStrum > STRUM_LENIENCY) {
        this.pendingStrum = NaN;
        this.overstrum();
      } else if (this.tryHit(this.pendingStrum, held)) {
        this.pendingStrum = NaN;
        return;
      }
    }
    this.tryHopo(t, held);
  }

  /**
   * Regla "tap" (pantalla táctil, o teclado sin rasgueo): tocar un traste equivale a pisarlo y
   * rasguear a la vez. Nota simple: basta el carril correcto; otros dedos apoyados no importan.
   * Acorde: acierta el toque que completa todos sus carriles. Tocar sin notas cerca no penaliza;
   * tocar un carril equivocado con una nota dentro de la ventana, sí.
   */
  tap(t: number, lane: number, held: number): void {
    const bit = 1 << lane;
    const notes = this.notes;
    let near = false;
    for (let i = this.next; i < notes.length; i++) {
      const n = notes[i];
      if (n.time > t + WINDOW_HIT) break;
      if (n.state !== NOTE_PENDING || n.time < t - WINDOW_HIT) continue;
      near = true;
      if ((n.mask & bit) === 0) continue;
      // Acorde al que aún le falta un dedo: se espera al siguiente toque, sin penalizar.
      if (n.mask !== bit && (held & n.mask) !== n.mask) return;
      for (let j = this.next; j < i; j++) if (notes[j].state === NOTE_PENDING) this.miss(j);
      this.hit(i, t);
      return;
    }
    if (near) this.overstrum();
  }

  update(t: number, held: number): void {
    if (!Number.isNaN(this.pendingStrum) && t - this.pendingStrum > STRUM_LENIENCY) {
      this.pendingStrum = NaN;
      this.overstrum();
    }

    const notes = this.notes;
    while (this.next < notes.length) {
      const n = notes[this.next];
      if (n.state === NOTE_PENDING) {
        if (n.time >= t - WINDOW_HIT) break;
        this.miss(this.next);
      }
      this.next++;
    }

    let mask = 0;
    for (let i = 0; i < this.activeCount; ) {
      const n = this.active[i];
      const holding = (held & n.mask) === n.mask;
      const until = t < n.end ? t : n.end;
      if (holding && until > n.heldUntil) {
        this.scoring.sustain((until - n.heldUntil) / this.beatLen);
        n.heldUntil = until;
      }
      if (t >= n.end || (!holding && n.end - t <= SUSTAIN_GRACE)) {
        n.sustainState = SUS_DONE;
        this.removeActive(i);
        continue;
      }
      if (!holding) {
        n.sustainState = SUS_DROPPED;
        this.removeActive(i);
        this.listener.onSustainDrop(n);
        continue;
      }
      mask |= n.mask;
      i++;
    }
    this.sustainMask = mask;
  }

  private tryHit(t: number, held: number): boolean {
    const notes = this.notes;
    for (let i = this.next; i < notes.length; i++) {
      const n = notes[i];
      if (n.time > t + WINDOW_HIT) break;
      if (n.state !== NOTE_PENDING || n.time < t - WINDOW_HIT) continue;
      if (!fretsMatch(n.mask, held)) continue;
      // Las notas anteriores que quedaron sin tocar se pierden.
      for (let j = this.next; j < i; j++) if (notes[j].state === NOTE_PENDING) this.miss(j);
      this.hit(i, t);
      return true;
    }
    return false;
  }

  /** Nota blanca: basta con cambiar de traste si la nota anterior se acertó. */
  private tryHopo(t: number, held: number): void {
    const notes = this.notes;
    for (let i = this.next; i < notes.length; i++) {
      const n = notes[i];
      if (n.time > t + WINDOW_HIT) return;
      if (n.state !== NOTE_PENDING || n.time < t - WINDOW_HIT) continue;
      // Solo cuenta la primera nota pendiente: no se puede saltar notas con los trastes.
      if (n.hopo && i > 0 && notes[i - 1].state === NOTE_HIT && fretsMatch(n.mask, held)) {
        this.hit(i, t);
        this.lastHopoByFret = t;
      }
      return;
    }
  }

  private hit(i: number, t: number): void {
    const n = this.notes[i];
    n.state = NOTE_HIT;
    this.scoring.hit(Math.abs(t - n.time) <= WINDOW_PERFECT);
    if (n.sustain > 0 && this.activeCount < MAX_ACTIVE) {
      n.sustainState = SUS_ACTIVE;
      n.heldUntil = t > n.time ? t : n.time;
      this.active[this.activeCount++] = n;
    }
    this.listener.onHit(n, t - n.time);
    if (n.star >= 0 && this.phraseLast[n.star] === i) this.listener.onStarPhrase();
  }

  private miss(i: number): void {
    const n = this.notes[i];
    n.state = NOTE_MISSED;
    this.scoring.miss();
    // Fallar una nota de una frase estrella la pierde: sus notas vuelven a ser normales.
    if (n.star >= 0) {
      const s = n.star;
      for (let j = this.phraseFirst[s]; j <= this.phraseLast[s]; j++) if (this.notes[j].star === s) this.notes[j].star = -1;
    }
    this.listener.onMiss(n);
  }

  private overstrum(): void {
    this.scoring.overstrum();
    this.listener.onOverstrum();
  }

  private removeActive(i: number): void {
    this.active[i] = this.active[--this.activeCount];
  }
}
