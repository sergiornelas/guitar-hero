import type { Section } from '../audio/synth/core';

// Utilidades para escribir la línea principal de una canción sintetizada compás por compás.

/** Un compás de la línea principal: patrón (un carácter por paso) y alturas de sus notas sueltas. */
export interface BarData {
  lead: string;
  pitches: number[];
}

/** Compás escrito directamente: patrón y alturas MIDI de las notas sueltas, en orden. */
export function m(lead: string, pitches: readonly number[] = []): BarData {
  return { lead, pitches: [...pitches] };
}

/** El mismo compás con las notas sueltas transportadas `semitones`. */
export function transpose(b: BarData, semitones: number): BarData {
  return { lead: b.lead, pitches: b.pitches.map((p) => p + semitones) };
}

/** Repite `times` veces una lista de elementos. */
export const rep = <T>(cells: readonly T[], times: number): T[] => Array.from({ length: times }, () => cells).flat();

export function section<K extends string, S extends string>(
  style: S,
  chords: readonly K[],
  bars: readonly BarData[],
  hopo = false,
): Section<K, S> {
  return { style, chords, hopo, lead: bars.map((b) => b.lead), pitches: bars.map((b) => b.pitches) };
}

/** Sección sin notas que tocar (`bars` compases en silencio de `steps` pasos). */
export function rest<K extends string, S extends string>(style: S, chord: K, bars: number, steps = 16): Section<K, S> {
  return { style, chords: [chord], lead: Array<string>(bars).fill('.'.repeat(steps)) };
}

/** Notas de la escala (clases de altura `pcs`) a partir de `from`, `count` hacia arriba o hacia abajo. */
export function scaleRun(pcs: readonly number[], from: number, count: number, down = false): number[] {
  const out: number[] = [];
  for (let n = from; out.length < count; n += down ? -1 : 1) if (pcs.includes(((n % 12) + 12) % 12)) out.push(n);
  return out;
}

/** Grados `degrees` de la escala contados desde `from` (0 = la primera nota de la escala desde `from`). */
export function degrees(pcs: readonly number[], from: number, steps: readonly number[]): number[] {
  const run = scaleRun(pcs, from, Math.max(...steps) + 1);
  return steps.map((d) => run[d]);
}

/** Cuántos carriles debería moverse la melodía para un intervalo: grados conjuntos, terceras/cuartas, saltos. */
const idealMove = (size: number) => (size <= 2 ? 1 : size <= 5 ? 2 : 3);

/** Costo de pasar del carril `a` al `b` cuando la melodía se mueve `interval` semitonos. */
function moveCost(a: number, b: number, interval: number): number {
  if (interval === 0) return a === b ? 0 : 3;
  const move = b - a;
  if (move === 0) return 3;
  // Contorno roto (p. ej. la escalera que vuelve al otro extremo del mástil).
  if (Math.sign(move) !== Math.sign(interval)) return 2;
  return 0.35 * Math.abs(Math.abs(move) - idealMove(Math.abs(interval)));
}

/**
 * Asigna carriles a una melodía siguiendo su contorno: sube de carril cuando la melodía sube y baja
 * cuando baja, más carriles en los saltos. Busca la asignación de menor costo en toda la frase
 * (Viterbi), así que anticipa: una escala larga que no cabe en cuatro carriles se vuelve escalera,
 * y los reinicios caen preferentemente al empezar un compás.
 * `rhythms`: un patrón por compás, con 'x' para cada nota suelta (y acordes, '-', '.' como siempre).
 */
export function voice(rhythms: readonly string[], pitches: readonly number[]): BarData[] {
  const slots: { bar: number; barStart: boolean }[] = [];
  rhythms.forEach((r, bar) => {
    let first = true;
    for (const ch of r) {
      if (ch !== 'x') continue;
      slots.push({ bar, barStart: first });
      first = false;
    }
  });
  if (slots.length !== pitches.length) throw new Error(`La melodía tiene ${pitches.length} alturas para ${slots.length} notas`);

  const n = pitches.length;
  const cost: number[][] = [[0, 0, 0, 0]];
  const from: number[][] = [[0, 0, 0, 0]];
  for (let i = 1; i < n; i++) {
    const interval = pitches[i] - pitches[i - 1];
    const ease = slots[i].barStart ? 0.6 : 1;
    cost.push([]);
    from.push([]);
    for (let b = 0; b < 4; b++) {
      let best = Infinity;
      let arg = 0;
      for (let a = 0; a < 4; a++) {
        const c = cost[i - 1][a] + moveCost(a, b, interval) * ease;
        if (c < best) {
          best = c;
          arg = a;
        }
      }
      cost[i].push(best);
      from[i].push(arg);
    }
  }
  const lanes = Array<number>(n).fill(0);
  if (n > 0) {
    lanes[n - 1] = cost[n - 1].indexOf(Math.min(...cost[n - 1]));
    for (let i = n - 1; i > 0; i--) lanes[i - 1] = from[i][lanes[i]];
  }

  let k = 0;
  return rhythms.map((r) => {
    const ps: number[] = [];
    const lead = [...r]
      .map((ch) => {
        if (ch !== 'x') return ch;
        ps.push(pitches[k]);
        return String(lanes[k++]);
      })
      .join('');
    return { lead, pitches: ps };
  });
}
