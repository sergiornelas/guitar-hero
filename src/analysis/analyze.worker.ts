import { analyze, type DifficultySpec } from './analyze';

// El análisis tarda un par de segundos: aquí no traba la animación del menú.
self.onmessage = (e: MessageEvent<{ samples: Float32Array; sampleRate: number; hard?: Partial<DifficultySpec> }>) => {
  try {
    self.postMessage({ ok: true, result: analyze(e.data.samples, e.data.sampleRate, e.data.hard) });
  } catch (err) {
    self.postMessage({ ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
