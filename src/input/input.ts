export const EV_FRET_DOWN = 0;
export const EV_FRET_UP = 1;
export const EV_STRUM = 2;
/** Toque (pantalla o teclado sin rasgueo): pisar y rasguear a la vez. */
export const EV_TAP = 3;
/** Soltar un toque: solo libera el traste (no dispara notas blancas al levantar el dedo). */
export const EV_TAP_UP = 4;

const CAP = 256; // potencia de 2

/**
 * Cola circular de eventos de teclado y toques con su `event.timeStamp` (base performance.now).
 * El juicio usa esos timestamps, así es preciso aunque un frame llegue tarde.
 * Arrays tipados preasignados: cero asignaciones al tocar.
 */
export class Input {
  /** Trastes presionados ahora mismo (para dibujar). */
  held = 0;
  readonly types = new Uint8Array(CAP);
  readonly lanes = new Uint8Array(CAP);
  readonly times = new Float64Array(CAP);
  private head = 0;
  private tail = 0;

  fretDown(lane: number, ts: number): void {
    this.held |= 1 << lane;
    this.push(EV_FRET_DOWN, lane, ts);
  }

  fretUp(lane: number, ts: number): void {
    if ((this.held & (1 << lane)) === 0) return;
    this.held &= ~(1 << lane);
    this.push(EV_FRET_UP, lane, ts);
  }

  tap(lane: number, ts: number): void {
    this.held |= 1 << lane;
    this.push(EV_TAP, lane, ts);
  }

  tapUp(lane: number, ts: number): void {
    if ((this.held & (1 << lane)) === 0) return;
    this.held &= ~(1 << lane);
    this.push(EV_TAP_UP, lane, ts);
  }

  strum(ts: number): void {
    this.push(EV_STRUM, 0, ts);
  }

  releaseAll(ts: number): void {
    for (let l = 0; l < 4; l++) this.fretUp(l, ts);
  }

  clear(): void {
    this.head = this.tail;
  }

  /** Devuelve el índice del siguiente evento pendiente, o -1. */
  next(): number {
    if (this.head === this.tail) return -1;
    const i = this.head;
    this.head = (i + 1) & (CAP - 1);
    return i;
  }

  private push(type: number, lane: number, ts: number): void {
    const i = this.tail;
    const next = (i + 1) & (CAP - 1);
    if (next === this.head) this.head = (this.head + 1) & (CAP - 1); // descarta el más viejo
    this.types[i] = type;
    this.lanes[i] = lane;
    this.times[i] = ts;
    this.tail = next;
  }
}
