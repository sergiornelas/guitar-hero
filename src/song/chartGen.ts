import type { ChartNote, Difficulty } from './types';

/**
 * Resolución de la grilla de las canciones sintetizadas: 12 ticks por negra, así caben
 * semicorcheas (3 ticks) y corcheas de tresillo (4 ticks).
 */
export const TICKS_PER_BEAT = 12;
/** Ticks de una semicorchea. */
const T16 = TICKS_PER_BEAT / 4;
const T_BEAT = TICKS_PER_BEAT;

/** Una nota de la línea principal en la grilla de ticks. */
export interface LeadEvent {
  /** Inicio y duración, en ticks. */
  step: number;
  len: number;
  mask: number;
  pitches: number[];
  /** Viene de una sección marcada para notas blancas (HOPO). */
  hopoSection: boolean;
}

/** Rango [start, end) de una frase estrella, en las unidades de la grilla (`perBar` por compás). */
export interface StarRange {
  start: number;
  end: number;
}

/** Frases estrella de 2 compases, una cada 8 (después del primer compás). */
export function starRanges(barCount: number, perBar = 16): StarRange[] {
  const ranges: StarRange[] = [];
  for (let b = 5; b + 2 <= barCount; b += 8) ranges.push({ start: b * perBar, end: (b + 2) * perBar });
  return ranges;
}

/** En fácil solo hay 3 carriles: el azul se pliega al amarillo conservando el contorno. */
const EASY_LANE = [0, 1, 2, 2];
const MIN_SUSTAIN = 4 * T16;
/** Una nota simple a una corchea o menos de la anterior, en otro carril, es nota blanca. */
const HOPO_MAX_GAP = 2 * T16;

/**
 * Deriva los tres charts de la línea completa (que es el chart difícil): medio se queda con las
 * corcheas (en tresillos, la primera y la tercera de cada tiempo), fácil con las negras, sin
 * acordes y en 3 carriles. `tick` = duración de un tick en segundos.
 */
export function buildCharts(
  events: readonly LeadEvent[],
  tick: number,
  stars: readonly StarRange[],
): Record<Difficulty, ChartNote[]> {
  const index = new Map(events.map((e, i) => [e, i]));
  const build = (selected: readonly LeadEvent[], lanes: number, maskOf: (e: LeadEvent) => number): ChartNote[] => {
    const out: ChartNote[] = [];
    let prevMask = 0;
    let prevStep = -Infinity;
    let prev: LeadEvent | null = null;
    for (const e of selected) {
      let mask = maskOf(e);
      // Al saltarse notas (medio y fácil), dos notas pueden quedar seguidas en el mismo traste
      // aunque en la línea completa no lo estén: la segunda se corre al carril vecino.
      if (prev && mask === prevMask && !repeatedInFull(events, index.get(prev)!, index.get(e)!)) {
        mask = shiftMask(mask, top(e) >= top(prev), lanes);
      }
      const single = (mask & (mask - 1)) === 0;
      out.push({
        time: e.step * tick,
        mask,
        sustain: e.len >= MIN_SUSTAIN ? (e.len - 0.75 * T16) * tick : 0,
        hopo: e.hopoSection && single && mask !== prevMask && e.step - prevStep <= HOPO_MAX_GAP,
        star: stars.findIndex((r) => e.step >= r.start && e.step < r.end),
      });
      prevMask = mask;
      prevStep = e.step;
      prev = e;
    }
    return out;
  };
  return {
    hard: build(events, 4, (e) => e.mask),
    medium: build(events.filter((e) => e.step % (2 * T16) === 0 || e.step % T_BEAT === (T_BEAT * 2) / 3), 4, (e) => e.mask),
    easy: build(events.filter((e) => e.step % T_BEAT === 0), 3, (e) => easyMask(e.mask)),
  };
}

/** La repetición ya está en la línea completa (las dos notas son seguidas e iguales). */
function repeatedInFull(events: readonly LeadEvent[], a: number, b: number): boolean {
  return b === a + 1 && events[a].mask === events[b].mask;
}

function top(e: LeadEvent): number {
  return Math.max(...e.pitches);
}

/**
 * Corre la nota (o el acorde) un carril hacia arriba o abajo, sin salirse de los `lanes` carriles;
 * si no cabe (p. ej. un acorde verde+azul), usa la figura con el mismo número de notas más cercana.
 */
function shiftMask(mask: number, up: boolean, lanes: number): number {
  const target = center(mask) + (up ? 1 : -1);
  let best = mask;
  let bestDist = Infinity;
  for (let m = 1; m < 1 << lanes; m++) {
    if (m === mask || bits(m) !== bits(mask)) continue;
    const d = Math.abs(center(m) - target);
    if (d < bestDist) {
      best = m;
      bestDist = d;
    }
  }
  return best;
}

/** Carril promedio de las notas de la figura. */
function center(m: number): number {
  let sum = 0;
  for (let l = 0; l < 4; l++) if (m & (1 << l)) sum += l;
  return sum / bits(m);
}

function bits(m: number): number {
  let c = 0;
  for (; m; m &= m - 1) c++;
  return c;
}

function easyMask(mask: number): number {
  let lane = 0;
  for (let l = 0; l < 4; l++) if (mask & (1 << l)) lane = EASY_LANE[l];
  return 1 << lane;
}
