import { LANE_COUNT } from '../config';
import type { Layout } from '../render/renderer';

/**
 * Carril bajo un toque. La zona táctil es todo lo que está por debajo de un carril de distancia
 * sobre la línea de golpe; ahí la pantalla se divide en columnas alineadas con los trastes, y un
 * toque fuera de la autopista cuenta para el carril más cercano. Devuelve -1 fuera de la zona.
 */
export function laneAt(x: number, y: number, L: Layout): number {
  if (y < L.strikeY - L.laneW) return -1;
  const lane = Math.floor((x - (L.cx - L.halfW)) / L.laneW);
  return lane < 0 ? 0 : lane >= LANE_COUNT ? LANE_COUNT - 1 : lane;
}
