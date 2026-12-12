import type { SongAudio } from '../audio/source';

export type Difficulty = 'easy' | 'medium' | 'hard';

export const NOTE_PENDING = 0;
export const NOTE_HIT = 1;
export const NOTE_MISSED = 2;

export const SUS_NONE = 0;
export const SUS_ACTIVE = 1;
export const SUS_DONE = 2;
export const SUS_DROPPED = 3;

/** Nota tal como viene en el chart. `mask` es un bitmask de carriles (bit 0 = verde). */
export interface ChartNote {
  time: number;
  mask: number;
  sustain: number;
  /** Nota blanca (hammer-on / pull-off): se puede tocar solo con los trastes. */
  hopo: boolean;
  /** Índice de la frase estrella a la que pertenece, o -1. */
  star: number;
}

/** Nota en juego: estado mutable, creada una vez por partida (sin asignaciones en el loop). */
export interface Note extends ChartNote {
  end: number;
  state: number;
  sustainState: number;
  heldUntil: number;
}

export interface Song {
  id: string;
  title: string;
  subtitle: string;
  bpm: number;
  /** Tiempo (s) del beat 0, para dibujar las líneas de compás. */
  beatOffset: number;
  /** Pulsos reales (s) cuando el tempo varía; si no, las líneas usan bpm y beatOffset. */
  beats?: readonly number[];
  duration: number;
  charts: Record<Difficulty, ChartNote[]>;
  audio: SongAudio;
}

export function createNotes(chart: readonly ChartNote[]): Note[] {
  return chart.map((c) => ({
    time: c.time,
    mask: c.mask,
    sustain: c.sustain,
    hopo: c.hopo,
    star: c.star,
    end: c.time + c.sustain,
    state: NOTE_PENDING,
    sustainState: SUS_NONE,
    heldUntil: c.time,
  }));
}
