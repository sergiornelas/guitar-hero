import type { Difficulty } from './song/types';

export const LANE_COUNT = 4;
export const LANE_COLORS = ['#22c55e', '#ef4444', '#facc15', '#3b82f6'] as const;

/** Se usa `event.code` (posición física): en teclado español `Semicolon` es la tecla Ñ. */
export const KEY_TO_LANE: Readonly<Record<string, number>> = {
  KeyJ: 0,
  KeyK: 1,
  KeyL: 2,
  Semicolon: 3,
  // Fila de números: para tocar con el teclado como mástil y rasguear con el scroll.
  Digit1: 0,
  Digit2: 1,
  Digit3: 2,
  Digit4: 3,
};
export const STRUM_CODE = 'Space';

// Rasgueo con scroll (Magic Mouse, trackpad o rueda), ver input/wheelStrum.ts.
/** Píxeles que debe acumular un gesto para contar como rasgueo. */
export const WHEEL_STRUM_MIN_PX = 3;
/** Un silencio de scroll más largo que esto (ms) termina el gesto. */
export const WHEEL_STRUM_GAP_MS = 70;
/** La inercia "ya bajó" cuando el desplazamiento cae a esta fracción del pico. */
export const WHEEL_STRUM_DECAY = 0.5;
/** Otro empujón durante la inercia: el desplazamiento crece este múltiplo sobre el mínimo… */
export const WHEEL_STRUM_REARM_RATIO = 2;
/** …y supera estos píxeles. */
export const WHEEL_STRUM_REARM_PX = 6;
/** Mínimo entre dos rasgueos de la misma dirección (ms). */
export const WHEEL_STRUM_MIN_INTERVAL_MS = 45;

/** Ventanas de juicio en segundos (± respecto a la nota). */
export const WINDOW_PERFECT = 0.045;
export const WINDOW_HIT = 0.13;
/** Si se rasguea un instante antes de terminar de pisar un acorde, se espera este margen. */
export const STRUM_LENIENCY = 0.05;

/** Segundos entre que empieza la partida y arranca el audio. */
export const LEAD_IN = 1.5;

export interface DifficultyInfo {
  id: Difficulty;
  label: string;
  desc: string;
  /** Segundos que tarda una nota en recorrer la autopista. */
  lookahead: number;
  missPenalty: number;
}

export const DIFFICULTIES: readonly DifficultyInfo[] = [
  { id: 'easy', label: 'Fácil', desc: '3 trastes · ritmo tranquilo', lookahead: 1.7, missPenalty: 0.04 },
  { id: 'medium', label: 'Medio', desc: '4 trastes · acordes', lookahead: 1.35, missPenalty: 0.055 },
  { id: 'hard', label: 'Difícil', desc: 'Ráfagas rápidas · más acordes', lookahead: 1.05, missPenalty: 0.065 },
];
