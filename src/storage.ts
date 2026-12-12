// localStorage puede no estar disponible (modo privado, datos bloqueados): nunca debe romper el juego.

export function loadNumber(key: string, fallback: number): number {
  try {
    const v = localStorage.getItem(key);
    if (v === null) return fallback;
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  } catch {
    return fallback;
  }
}

export function loadString(key: string, fallback: string): string {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

export function saveValue(key: string, value: string | number): void {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // ignorar
  }
}
