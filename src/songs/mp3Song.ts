import type { AnalysisResult, DifficultySpec } from '../analysis/analyze';
import { StemSongAudio } from '../audio/source';
import type { SongEntry } from '../audio/synth/core';
import { loadString, saveValue } from '../storage';

// Canción a partir de un MP3 del jugador: servido desde public/ (en local) o elegido desde su
// computadora. Los charts se generan analizando el audio en un Web Worker, dentro del navegador,
// y se guardan para que la siguiente carga sea inmediata. El archivo nunca se sube a ningún lado.

/** Súbelo al cambiar el algoritmo de análisis para invalidar los charts guardados. */
const ANALYSIS_VERSION = 4;

export interface Mp3SongDef {
  id: string;
  title: string;
  subtitle: string;
  /** Ruta dentro de public/, p. ej. '/songs/mi-cancion.mp3'… */
  url?: string;
  /** …o un archivo elegido por el jugador. */
  file?: File;
  /** Duración aproximada para el menú (la real se toma del audio al cargar). */
  duration: number;
  /** Ajustes del chart difícil de esta canción (p. ej. más notas y acordes). */
  hard?: Partial<DifficultySpec>;
  /** Segundo desde el que aparecen notas (p. ej. para saltarse una intro solo de voz). */
  notesFrom?: number;
}

/** Canción a partir de un archivo que el jugador eligió en su computadora. */
export function defineFileSong(file: File): SongEntry {
  const name = file.name.replace(/\.[^.]+$/, '');
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40);
  return defineMp3Song({
    id: `archivo-${slug}-${file.size}`,
    title: name,
    subtitle: 'Tu archivo · charts automáticos',
    file,
    duration: 0,
  });
}

export function defineMp3Song(def: Mp3SongDef): SongEntry {
  return {
    id: def.id,
    title: def.title,
    subtitle: def.subtitle,
    duration: def.duration,
    async load() {
      const buffer = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(await readAudio(def));

      const tuning = def.hard ? Object.entries(def.hard).map(([k, v]) => `.${k}${v}`).join('') : '';
      const cacheKey = `fh.analysis.${def.id}.v${ANALYSIS_VERSION}${tuning}`;
      let analysis = readCache(cacheKey, buffer.duration);
      if (!analysis) {
        analysis = await analyzeInWorker(buffer, def.hard);
        console.info(
          `[Slop Hero] ${def.title}: ${analysis.bpm.toFixed(1)} BPM, desviación del pulso ${analysis.residualMs.toFixed(1)} ms,`,
          `notas fácil/medio/difícil: ${analysis.charts.easy.length}/${analysis.charts.medium.length}/${analysis.charts.hard.length}`,
        );
        saveValue(cacheKey, JSON.stringify({ duration: buffer.duration, analysis }));
      }
      return {
        id: def.id,
        title: def.title,
        subtitle: def.subtitle,
        bpm: analysis.bpm,
        beatOffset: analysis.offset,
        beats: analysis.beats,
        duration: buffer.duration,
        charts: def.notesFrom ? fromTime(analysis.charts, def.notesFrom) : analysis.charts,
        audio: new StemSongAudio(buffer),
      };
    },
  };
}

function fromTime(charts: AnalysisResult['charts'], t: number): AnalysisResult['charts'] {
  return {
    easy: charts.easy.filter((n) => n.time >= t),
    medium: charts.medium.filter((n) => n.time >= t),
    hard: charts.hard.filter((n) => n.time >= t),
  };
}

async function readAudio(def: Mp3SongDef): Promise<ArrayBuffer> {
  if (def.file) return def.file.arrayBuffer();
  if (!def.url) throw new Error('La canción no tiene archivo');
  const res = await fetch(def.url);
  if (!res.ok) throw new Error(`No se encontró ${def.url} (${res.status})`);
  return res.arrayBuffer();
}

function readCache(key: string, duration: number): AnalysisResult | null {
  try {
    const raw = loadString(key, '');
    if (!raw) return null;
    const data = JSON.parse(raw) as { duration: number; analysis: AnalysisResult };
    return Math.abs(data.duration - duration) < 0.5 ? data.analysis : null;
  } catch {
    return null;
  }
}

/** Mezcla a mono y baja a la mitad la frecuencia de muestreo (suficiente para analizar). */
function analyzeInWorker(buffer: AudioBuffer, hard?: Partial<DifficultySpec>): Promise<AnalysisResult> {
  const factor = buffer.sampleRate >= 44100 ? 2 : 1;
  const n = Math.floor(buffer.length / factor);
  const mono = new Float32Array(n);
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c));
  const scale = 1 / (factor * channels.length);
  for (const ch of channels) {
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let k = 0; k < factor; k++) s += ch[i * factor + k];
      mono[i] += s * scale;
    }
  }

  const worker = new Worker(new URL('../analysis/analyze.worker.ts', import.meta.url), { type: 'module' });
  return new Promise((resolve, reject) => {
    worker.onmessage = (e: MessageEvent<{ ok: true; result: AnalysisResult } | { ok: false; error: string }>) => {
      worker.terminate();
      if (e.data.ok) resolve(e.data.result);
      else reject(new Error(e.data.error));
    };
    worker.onerror = (e) => {
      worker.terminate();
      reject(new Error(e.message || 'Error al analizar la canción'));
    };
    worker.postMessage({ samples: mono, sampleRate: buffer.sampleRate / factor, hard }, [mono.buffer]);
  });
}
