import { WHEEL_STRUM_DECAY, WHEEL_STRUM_GAP_MS, WHEEL_STRUM_MIN_INTERVAL_MS, WHEEL_STRUM_MIN_PX, WHEEL_STRUM_REARM_PX, WHEEL_STRUM_REARM_RATIO } from '../config';

/**
 * Convierte el scroll en rasgueos: un deslizamiento del dedo (Magic Mouse, trackpad) es UN
 * rasgueo, aunque llegue como una ráfaga de eventos `wheel` seguida de la cola de inercia.
 *
 * Rasguea en cuanto el gesto acumula unos píxeles (latencia mínima) y se vuelve a armar cuando
 * cambia la dirección (rasgueo arriba/abajo), tras un silencio, o cuando durante la inercia el
 * desplazamiento vuelve a crecer (otro empujón en la misma dirección). Sin asignaciones por evento.
 */
export class WheelStrum {
  private dir = 0;
  private lastTs = -Infinity;
  private armed = true;
  private accum = 0;
  /** Desplazamiento más grande y más chico desde el último rasgueo (para notar otro empujón). */
  private peak = 0;
  private trough = 0;
  private lastStrum = -Infinity;

  reset(): void {
    this.dir = 0;
    this.lastTs = -Infinity;
    this.armed = true;
    this.accum = 0;
    this.lastStrum = -Infinity;
  }

  /** `delta` en píxeles (vertical); `discrete`: rueda con clics. Devuelve si este evento es un rasgueo. */
  feed(delta: number, ts: number, discrete = false): boolean {
    const abs = Math.abs(delta);
    if (abs === 0) return false;
    const dir = delta > 0 ? 1 : -1;
    if (discrete) {
      this.dir = dir;
      this.lastTs = ts;
      this.armed = false;
      return this.strum(ts, abs);
    }

    const decayed = this.trough <= this.peak * WHEEL_STRUM_DECAY;
    const newGesture =
      dir !== this.dir ||
      ts - this.lastTs > WHEEL_STRUM_GAP_MS ||
      (!this.armed &&
        decayed &&
        abs >= this.trough * WHEEL_STRUM_REARM_RATIO &&
        abs >= WHEEL_STRUM_REARM_PX &&
        ts - this.lastStrum >= WHEEL_STRUM_MIN_INTERVAL_MS);
    this.dir = dir;
    this.lastTs = ts;
    if (newGesture) {
      this.armed = true;
      this.accum = 0;
    }

    if (!this.armed) {
      // Mientras el gesto sigue acelerando, sube el pico; después, el valle sigue a la inercia.
      if (!decayed && abs >= this.peak) this.peak = this.trough = abs;
      else if (abs < this.trough) this.trough = abs;
      return false;
    }
    this.accum += abs;
    if (this.accum < WHEEL_STRUM_MIN_PX) return false;
    this.armed = false;
    return this.strum(ts, abs);
  }

  private strum(ts: number, abs: number): true {
    this.lastStrum = ts;
    this.peak = this.trough = abs;
    return true;
  }
}
