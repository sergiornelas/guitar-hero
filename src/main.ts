import './style.css';
import { AudioClock } from './audio/clock';
import { Crowd, renderBoos } from './audio/crowd';
import { renderSfx, Sfx, type SfxBuffers } from './audio/sfx';
import { Voice } from './audio/voice';
import { DIFFICULTIES, KEY_TO_LANE, LEAD_IN, STRUM_CODE, WINDOW_PERFECT, type DifficultyInfo } from './config';
import { Announcer } from './game/announcer';
import { Judge, type JudgeListener } from './game/judge';
import { Scoring, STAR_PER_PHRASE } from './game/scoring';
import { EV_FRET_DOWN, EV_STRUM, EV_TAP, EV_TAP_UP, Input } from './input/input';
import { laneAt } from './input/touchZone';
import { WheelStrum } from './input/wheelStrum';
import { COUNTDOWN_READY, JUDGE_GOOD, JUDGE_MISS, JUDGE_PERFECT, type HudState } from './render/hud';
import { Renderer } from './render/renderer';
import { createNotes, type Difficulty, type Note, type Song } from './song/types';
import { SONGS, type SongEntry } from './songs';
import { defineFileSong } from './songs/mp3Song';
import { loadNumber, loadString, saveValue } from './storage';
import { formatDuration, Overlay, starCount } from './ui/overlay';

type State = 'menu' | 'playing' | 'paused' | 'results';

const IDLE_BPM = 100;
const IDLE_LOOKAHEAD = 1.4;
const PAUSE_GUARD_MS = 300;

const renderer = new Renderer(document.getElementById('game') as HTMLCanvasElement);
const input = new Input();
const wheelStrum = new WheelStrum();
const scoring = new Scoring();
const hudState: HudState = { scoring, progress: 0, countdown: 0, countdownFrac: 0 };

let state: State = 'menu';
/** Canción elegida en el menú y su audio/charts, cuando ya terminó de generarse. */
// El menú siempre arranca en la primera canción (Pista de práctica).
let entry: SongEntry = SONGS[0];
let song: Song | null = null;
let sfxBuffers: SfxBuffers | null = null;
let booBuffers: AudioBuffer[] = [];
let actx: AudioContext | null = null;
let clock: AudioClock | null = null;
let sfx: Sfx | null = null;
let announcer: Announcer | null = null;
const voice = new Voice();
let voiceOn = loadNumber('fh.voice', 1) === 1;
/** Con rasgueo: pisar + Espacio. Sin rasgueo (y siempre al tocar la pantalla): solo tocar el traste. */
let strumOn = loadNumber('fh.strum', 1) === 1;
let judge: Judge | null = null;
let notes: Note[] = [];
let difficulty: DifficultyInfo = DIFFICULTIES.find((d) => d.id === loadString('fh.difficulty', 'medium')) ?? DIFFICULTIES[1];
/** Estado de trastes tal como lo ve el juez (se actualiza al procesar la cola, en orden). */
let judgeHeld = 0;
let songTime = 0;
let lastJudgeTime = 0;
let firstNoteTime = 0;
let endTime = 0;
let idleTime = 0;

const overlay = new Overlay(
  document.getElementById('overlay')!,
  {
    onSong: (id) => {
      selectSong(SONGS.find((s) => s.id === id) ?? entry);
      overlay.show('menu');
    },
    onBack: () => overlay.show('songs'),
    onStart: (d) => {
      difficulty = DIFFICULTIES.find((x) => x.id === d) ?? difficulty;
      saveValue('fh.difficulty', d);
      startSong();
    },
    onResume: resume,
    onRestart: startSong,
    onMenu: toMenu,
    onPickFile: () => filePicker.click(),
    onToggleStrum: () => {
      strumOn = !strumOn;
      saveValue('fh.strum', strumOn ? 1 : 0);
      overlay.setStrum(strumOn);
      input.releaseAll(performance.now());
    },
    onToggleVoice: () => {
      voiceOn = !voiceOn;
      saveValue('fh.voice', voiceOn ? 1 : 0);
      overlay.setVoice(voiceOn);
      if (announcer) announcer.enabled = voiceOn;
      if (voiceOn) voice.say('¡Vamos a rockear!', true);
    },
  },
  SONGS,
  entry.id,
  difficulty.id,
);
overlay.setVoice(voiceOn);
overlay.setStrum(strumOn);
for (const s of SONGS) showRecord(s.id, loadRecord(s.id));
renderer.clearChart(IDLE_LOOKAHEAD, IDLE_BPM);

// ───────────────────────────── Carga de canciones ─────────────────────────────

/** "Cargar tu MP3…": el archivo se lee y analiza en el navegador, no se sube a ningún lado. */
const filePicker = document.createElement('input');
filePicker.type = 'file';
filePicker.accept = 'audio/*,.mp3,.m4a,.ogg,.wav';
filePicker.hidden = true;
document.body.append(filePicker);
filePicker.addEventListener('change', () => {
  const file = filePicker.files?.[0];
  filePicker.value = '';
  if (!file) return;
  selectSong(defineFileSong(file));
  overlay.show('menu');
});

const songCache = new Map<string, Promise<Song>>();
const sfxReady = Promise.all([renderSfx(), renderBoos()]).then(([b, boos]) => {
  sfxBuffers = b;
  booBuffers = boos;
});

/** Generar una pista tarda unos segundos: se hace una vez por canción y se guarda. */
function loadSong(e: SongEntry): Promise<Song> {
  let p = songCache.get(e.id);
  if (!p) {
    p = e.load();
    songCache.set(e.id, p);
    p.catch(() => songCache.delete(e.id));
  }
  return p;
}

function selectSong(e: SongEntry): void {
  entry = e;
  song = null;
  overlay.setSong(e.title, e.duration > 0 ? `${e.subtitle} · ${formatDuration(e.duration)}` : e.subtitle);
  for (const d of DIFFICULTIES) overlay.setBest(d.id, bestScore(d.id));
  overlay.setReady(false);
  Promise.all([loadSong(e), sfxReady])
    .then(([s]) => {
      if (entry !== e) return;
      song = s;
      overlay.setSong(e.title, `${e.subtitle} · ${formatDuration(s.duration)}`);
      overlay.setReady(true);
    })
    .catch((err: unknown) => {
      console.error(err);
      if (entry === e) overlay.setReady(false, `No se pudo generar el audio: ${err instanceof Error ? err.message : String(err)}`);
    });
}

selectSong(entry);
overlay.show('songs');
// Precarga el resto en segundo plano, de una en una, empezando por la elegida.
void [entry, ...SONGS.filter((s) => s !== entry)].reduce<Promise<unknown>>(
  (prev, e) => prev.then(() => loadSong(e)).catch(() => undefined),
  Promise.resolve(),
);

const listener: JudgeListener = {
  onHit(note, delta) {
    renderer.hit(note.mask);
    renderer.hud.judgement(Math.abs(delta) <= WINDOW_PERFECT ? JUDGE_PERFECT : JUDGE_GOOD);
    song?.audio.setLeadAudible(true);
    announcer?.hit();
  },
  onMiss() {
    renderer.hud.judgement(JUDGE_MISS);
    song?.audio.setLeadAudible(false);
    announcer?.miss();
  },
  onOverstrum() {
    sfx?.miss();
    song?.audio.setLeadAudible(false);
  },
  onSustainDrop() {
    song?.audio.setLeadAudible(false);
  },
  onStarPhrase() {
    scoring.addStar(STAR_PER_PHRASE);
    sfx?.phrase();
    renderer.hud.starPhrase();
  },
};

// ───────────────────────────── Flujo de juego ─────────────────────────────

/** Debe llamarse dentro de un gesto del usuario (keydown/click) la primera vez. */
function ensureAudio(): AudioContext {
  if (!actx) {
    actx = new AudioContext({ latencyHint: 'interactive' });
    clock = new AudioClock(actx);
    sfx = new Sfx(actx, sfxBuffers!);
    announcer = new Announcer(voice, new Crowd(actx, booBuffers));
  }
  if (actx.state !== 'running') void actx.resume();
  return actx;
}

function startSong(): void {
  if (!song) return;
  const ctx = ensureAudio();
  song.audio.stop();
  announcer!.silence();
  announcer!.reset();
  announcer!.enabled = voiceOn;

  notes = createNotes(song.charts[difficulty.id]);
  scoring.reset(notes.length, difficulty.missPenalty);
  judge = new Judge(notes, scoring, listener, 60 / song.bpm);
  renderer.setChart(notes, difficulty.lookahead, song.bpm, song.beatOffset, song.beats);
  renderer.hud.reset();

  firstNoteTime = notes.length > 0 ? notes[0].time : 0;
  let lastEnd = 0;
  for (const n of notes) if (n.end > lastEnd) lastEnd = n.end;
  endTime = Math.min(song.duration, lastEnd + 2.5);

  const startAt = ctx.currentTime + LEAD_IN;
  song.audio.play(ctx, startAt);
  clock!.start(startAt);

  input.clear();
  wheelStrum.reset();
  judgeHeld = input.held;
  songTime = -Infinity;
  lastJudgeTime = -LEAD_IN;
  state = 'playing';
  overlay.hide();
}

function pause(): void {
  if (state !== 'playing' || !actx) return;
  state = 'paused';
  void actx.suspend();
  voice.stop();
  overlay.show('pause', PAUSE_GUARD_MS);
}

function resume(): void {
  if (state !== 'paused' || !actx) return;
  overlay.hide();
  void actx.resume().then(() => {
    if (state !== 'paused') return;
    clock!.resync();
    input.clear();
    wheelStrum.reset();
    judgeHeld = input.held;
    state = 'playing';
  });
}

function toMenu(): void {
  song?.audio.stop();
  announcer?.silence();
  if (actx && actx.state !== 'running') void actx.resume();
  judge = null;
  state = 'menu';
  renderer.clearChart(IDLE_LOOKAHEAD, IDLE_BPM);
  for (const d of DIFFICULTIES) overlay.setBest(d.id, bestScore(d.id));
  overlay.show('songs');
}

function activateStar(): void {
  if (!scoring.activateStar()) return;
  sfx?.activate();
  announcer?.starActivated();
  renderer.hud.starActivated();
  renderer.starBurst();
}

function finish(failed: boolean): void {
  state = 'results';
  if (failed) song?.audio.stop(1.2);
  announcer?.finished(failed, scoring.accuracy);
  const score = Math.floor(scoring.score);
  const newBest = !failed && score > bestScore(difficulty.id);
  if (newBest) saveValue(`fh.best.${entry.id}.${difficulty.id}`, score);
  if (!failed) {
    const record: SongRecord = {
      stars: starCount(false, scoring.accuracy),
      difficulty: difficulty.id,
      flawless: scoring.misses === 0 && scoring.overstrums === 0,
    };
    if (recordRank(record) > recordRank(loadRecord(entry.id))) {
      saveValue(`fh.record.${entry.id}`, JSON.stringify(record));
      showRecord(entry.id, record);
    }
  }
  overlay.showResults({
    failed,
    difficulty: difficulty.label,
    score,
    accuracy: scoring.accuracy,
    maxCombo: scoring.maxCombo,
    perfect: scoring.perfect,
    good: scoring.good,
    misses: scoring.misses,
    overstrums: scoring.overstrums,
    newBest,
  });
}

/** Mejor resultado de una canción, para la lista: el de más estrellas, luego el de mayor dificultad. */
interface SongRecord {
  stars: number;
  difficulty: Difficulty | null;
  /** Sin fallos ni rasgueos de más. */
  flawless: boolean;
}

function loadRecord(id: string): SongRecord {
  try {
    const r = JSON.parse(loadString(`fh.record.${id}`, 'null')) as Partial<SongRecord> | null;
    if (r && typeof r.stars === 'number' && DIFFICULTIES.some((d) => d.id === r.difficulty)) {
      return { stars: r.stars, difficulty: r.difficulty!, flawless: r.flawless === true };
    }
  } catch {
    // dato corrupto: se ignora
  }
  // Versión anterior: solo se guardaban las estrellas, sin dificultad.
  return { stars: loadNumber(`fh.stars.${id}`, 0), difficulty: null, flawless: false };
}

function recordRank(r: SongRecord): number {
  const level = DIFFICULTIES.findIndex((d) => d.id === r.difficulty) + 1;
  return r.stars * 100 + level * 10 + (r.flawless ? 1 : 0);
}

function showRecord(id: string, r: SongRecord): void {
  const label = DIFFICULTIES.find((d) => d.id === r.difficulty)?.label ?? '';
  overlay.setSongRecord(id, r.stars, label, r.flawless);
}

function bestScore(d: Difficulty): number {
  return loadNumber(`fh.best.${entry.id}.${d}`, 0);
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

// ───────────────────────────── Loop ─────────────────────────────

let lastTs = -1;
let frameAvg = 1 / 60;
let statFrames = 0;
let statTime = 0;
let statMax = 0;

function processInput(c: AudioClock, j: Judge): void {
  for (let i = input.next(); i >= 0; i = input.next()) {
    const t = c.songTimeAt(input.times[i]);
    const type = input.types[i];
    if (type === EV_STRUM) {
      j.strum(t, judgeHeld);
    } else if (type === EV_TAP) {
      judgeHeld |= 1 << input.lanes[i];
      j.tap(t, input.lanes[i], judgeHeld);
    } else if (type === EV_TAP_UP) {
      judgeHeld &= ~(1 << input.lanes[i]);
    } else {
      const bit = 1 << input.lanes[i];
      judgeHeld = type === EV_FRET_DOWN ? judgeHeld | bit : judgeHeld & ~bit;
      j.fretChange(t, judgeHeld);
    }
  }
}

function tickGame(ts: number, dt: number): void {
  const c = clock!;
  const j = judge!;
  c.update(ts, dt);
  processInput(c, j);
  const now = c.songTimeAt(performance.now());
  j.update(now, judgeHeld);
  if (now > lastJudgeTime) {
    scoring.tickStar((now - lastJudgeTime) / (60 / song!.bpm));
    lastJudgeTime = now;
  }
  announcer!.update(now, scoring);

  // Se dibuja el instante en que el frame llegará a la pantalla (~1 frame después del rAF).
  // Nunca hacia atrás: un frame congelado se nota menos que un retroceso.
  const tRender = c.songTimeAt(ts + frameAvg * 1000);
  if (tRender > songTime) songTime = tRender;

  hudState.progress = clamp(songTime / endTime, 0, 1);
  if (songTime < firstNoteTime) {
    const remain = (firstNoteTime - songTime) / (60 / song!.bpm);
    const n = Math.ceil(remain);
    hudState.countdown = n <= 4 ? n : COUNTDOWN_READY;
    hudState.countdownFrac = n <= 4 ? n - remain : 0;
  } else {
    hudState.countdown = 0;
  }

  renderer.draw(songTime, dt, input.held, j.sustainMask, hudState, scoring.starActive, scoring.combo);

  if (scoring.failed) finish(true);
  else if (now >= endTime) finish(false);
}

function frame(ts: number): void {
  requestAnimationFrame(frame);
  let dt = lastTs < 0 ? 1 / 60 : (ts - lastTs) / 1000;
  lastTs = ts;
  if (dt > 0.1) dt = 0.1;
  else if (dt < 0) dt = 0;
  frameAvg += (dt - frameAvg) * 0.1;

  if (renderer.hud.debug) {
    statFrames++;
    statTime += dt;
    if (dt > statMax) statMax = dt;
    if (statTime >= 0.5) {
      renderer.hud.setDebug(
        `${Math.round(statFrames / statTime)} fps · frame máx ${(statMax * 1000).toFixed(1)} ms · t ${songTime.toFixed(2)} s`,
      );
      statFrames = 0;
      statTime = 0;
      statMax = 0;
    }
  }

  syncTouchControls();
  switch (state) {
    case 'playing':
      tickGame(ts, dt);
      break;
    case 'paused':
      renderer.draw(songTime, 0, input.held, 0, hudState, scoring.starActive, scoring.combo);
      break;
    case 'results':
      songTime += dt;
      renderer.draw(songTime, dt, input.held, 0, null);
      break;
    case 'menu':
      idleTime += dt;
      renderer.draw(idleTime, dt, input.held, 0, null);
      break;
  }
}
requestAnimationFrame(frame);

// ───────────────────────────── Teclado ─────────────────────────────

window.addEventListener('keydown', (e) => {
  const ts = e.timeStamp || performance.now();
  const lane = KEY_TO_LANE[e.code];
  if (lane !== undefined) {
    e.preventDefault();
    if (e.repeat) return;
    if (strumOn) input.fretDown(lane, ts);
    else input.tap(lane, ts);
    renderer.tap(lane);
    return;
  }
  if (e.code === 'Backquote') {
    renderer.hud.debug = !renderer.hud.debug;
    return;
  }
  if (state === 'playing') {
    if (e.code === STRUM_CODE) {
      e.preventDefault();
      if (!e.repeat && strumOn) input.strum(ts);
    } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      e.preventDefault();
      activateStar();
    } else if (e.code === 'Escape' || e.code === 'KeyP' || e.code === 'Enter') {
      e.preventDefault();
      pause();
    }
    return;
  }
  if (overlay.handleKey(e)) e.preventDefault();
});

// Rasgueo con scroll: cada deslizamiento del Magic Mouse (o trackpad, o clic de rueda) es un
// rasgueo, en cualquier dirección. Fuera de la partida el scroll no hace nada.
window.addEventListener(
  'wheel',
  (e) => {
    if (state !== 'playing') return;
    e.preventDefault(); // sin scroll de página ni gesto de "atrás" mientras se toca
    if (!strumOn || e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    if (wheelStrum.feed(e.deltaY, e.timeStamp, e.deltaMode !== WheelEvent.DOM_DELTA_PIXEL)) {
      input.strum(e.timeStamp || performance.now());
    }
  },
  { passive: false },
);

window.addEventListener('keyup', (e) => {
  const lane = KEY_TO_LANE[e.code];
  if (lane === undefined) return;
  const ts = e.timeStamp || performance.now();
  if (strumOn) input.fretUp(lane, ts);
  else input.tapUp(lane, ts);
});

// ───────────────────────────── Pantalla táctil ─────────────────────────────

const canvas = document.getElementById('game') as HTMLCanvasElement;
const touchControls = document.getElementById('touch-controls')!;
const pauseButton = document.getElementById('btn-pause')!;
const powerButton = document.getElementById('btn-power')!;
let touchMode = false;

/** Interfaz táctil: botones grandes, pads bajo los trastes, sin leyendas de teclado. */
function setTouchMode(on: boolean): void {
  if (on === touchMode) return;
  touchMode = on;
  document.body.classList.toggle('touch', on);
  renderer.setTouch(on);
}
setTouchMode(matchMedia('(pointer: coarse)').matches && !matchMedia('(hover: hover)').matches);

/** Cada dedo en pantalla y el carril que está tocando (multitoque para acordes). */
const fingers = new Map<number, number>();

canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch') setTouchMode(true);
  if (state !== 'playing') return;
  const r = canvas.getBoundingClientRect();
  const lane = laneAt(e.clientX - r.left, e.clientY - r.top, renderer.layout);
  if (lane < 0) return;
  e.preventDefault();
  fingers.set(e.pointerId, lane);
  input.tap(lane, e.timeStamp || performance.now());
  renderer.tap(lane);
});

function liftFinger(e: PointerEvent): void {
  const lane = fingers.get(e.pointerId);
  if (lane === undefined) return;
  fingers.delete(e.pointerId);
  for (const other of fingers.values()) if (other === lane) return; // otro dedo sigue en ese carril
  input.tapUp(lane, e.timeStamp || performance.now());
}
canvas.addEventListener('pointerup', liftFinger);
canvas.addEventListener('pointercancel', liftFinger);

for (const [button, action] of [
  [pauseButton, () => pause()],
  [powerButton, () => activateStar()],
] as const) {
  button.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    action();
  });
}

let shownControls = false;
let shownPowerState = '';
let shownPowerFill = -1;
/** Botones de pausa y power: el DOM solo se toca cuando cambia algo (no en cada frame). */
function syncTouchControls(): void {
  const show = touchMode && state === 'playing';
  if (show !== shownControls) {
    shownControls = show;
    touchControls.hidden = !show;
  }
  if (!show) return;
  const powerState = scoring.starActive ? 'active' : scoring.starReady ? 'ready' : '';
  if (powerState !== shownPowerState) {
    shownPowerState = powerState;
    powerButton.className = powerState;
  }
  const fill = Math.round(scoring.star * 100);
  if (fill !== shownPowerFill) {
    shownPowerFill = fill;
    powerButton.style.setProperty('--fill', `${fill}%`);
  }
}

window.addEventListener('blur', () => {
  input.releaseAll(performance.now());
  pause();
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});

// Solo en desarrollo: acceso para pruebas automatizadas desde la consola.
if (import.meta.env.DEV) {
  Object.assign(window, {
    __fh: {
      get state() {
        return state;
      },
      get songTime() {
        return songTime;
      },
      get chart() {
        return song?.charts[difficulty.id] ?? [];
      },
      get notes() {
        return notes;
      },
      scoring,
    },
  });
}
