import { DIFFICULTIES } from '../config';
import type { Difficulty } from '../song/types';
import { difficultyArt, songArt } from './icons';

export interface SongListItem {
  id: string;
  title: string;
  subtitle: string;
  duration: number;
}

export interface OverlayCallbacks {
  onSong(id: string): void;
  onBack(): void;
  onStart(difficulty: Difficulty): void;
  onResume(): void;
  onRestart(): void;
  onMenu(): void;
  onToggleVoice(): void;
  onToggleStrum(): void;
  onPickFile(): void;
}

export interface ResultData {
  failed: boolean;
  difficulty: string;
  score: number;
  accuracy: number;
  maxCombo: number;
  perfect: number;
  good: number;
  misses: number;
  overstrums: number;
  newBest: boolean;
}

type ScreenName = 'songs' | 'menu' | 'pause' | 'results';
const SCREENS: readonly ScreenName[] = ['songs', 'menu', 'pause', 'results'];
/** Evita que un rasgueo de último momento active un botón de la pantalla que acaba de aparecer. */
export const INPUT_GUARD_MS = 600;

/** Estrellas de una partida (0 si lo abuchearon), según la precisión. */
export function starCount(failed: boolean, accuracy: number): number {
  if (failed) return 0;
  return accuracy >= 0.95 ? 5 : accuracy >= 0.85 ? 4 : accuracy >= 0.7 ? 3 : accuracy >= 0.5 ? 2 : 1;
}

const starText = (n: number) => '★'.repeat(n) + '☆'.repeat(5 - n);

export function formatDuration(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
}

const KEYS = `
  <div class="keys">
    <span class="key g"><kbd>J</kbd><kbd>1</kbd></span>
    <span class="key r"><kbd>K</kbd><kbd>2</kbd></span>
    <span class="key y"><kbd>L</kbd><kbd>3</kbd></span>
    <span class="key b"><kbd>Ñ</kbd><kbd>4</kbd></span>
    <span class="key strum"><kbd>Espacio</kbd> o scroll: rasgueo</span>
    <span class="key power"><kbd>Shift</kbd> power up</span>
  </div>`;

const template = (songs: readonly SongListItem[]) => `
<section class="screen" data-screen="songs">
  <h1 class="logo">SLOP<span>HERO</span></h1>
  <div class="subtitle">Elige una canción</div>
  <div class="list">
    ${songs
      .map(
        (s) => `<button class="item" data-song="${s.id}">
        ${songArt(s.id)}
        <span class="item-main"><span class="item-label">${s.title}</span><span class="item-desc">${s.subtitle}</span></span>
        <span class="item-side">
          <span class="item-best">${formatDuration(s.duration)}</span>
          <span class="item-stars" data-stars="${s.id}"><span class="item-diff"></span><span class="item-star-row">${starText(0)}</span></span>
        </span>
      </button>`,
      )
      .join('')}
    <button class="item item-file" data-action="file">
      ${songArt('file')}
      <span class="item-main"><span class="item-label">＋ Cargar tu MP3…</span><span class="item-desc">Se analiza en tu navegador; no se sube a ningún lado</span></span>
    </button>
  </div>
  ${KEYS}
  <div class="hint"><kbd>↑</kbd><kbd>↓</kbd> elegir · <kbd>Enter</kbd> aceptar</div>
  <div class="touch-hint">Toca una canción para empezar</div>
</section>

<section class="screen" data-screen="menu">
  <div class="song">
    <div class="song-title" data-ref="songTitle">Pista de práctica</div>
    <div class="song-meta" data-ref="songMeta">—</div>
  </div>
  <div class="list">
    ${DIFFICULTIES.map(
      (d) => `<button class="item" data-diff="${d.id}">
        ${difficultyArt(d.id)}
        <span class="item-main"><span class="item-label">${d.label}</span><span class="item-desc">${d.desc}</span></span>
        <span class="item-best" data-best="${d.id}"></span>
      </button>`,
    ).join('')}
    <button class="item item-back" data-action="back"><span class="item-label">← Elegir otra canción</span></button>
  </div>
  <div class="status" data-ref="status">Generando pista…</div>
  <div class="settings">
    <div class="setting">
      <span>Voz y público</span>
      <span class="setting-ctl"><button class="toggle" data-set="voice" data-ref="voice">Sí</button><kbd>V</kbd></span>
    </div>
    <div class="setting desktop-only">
      <span>Rasgueo (Espacio o scroll)</span>
      <span class="setting-ctl"><button class="toggle" data-set="strum" data-ref="strum">Sí</button><kbd>R</kbd></span>
    </div>
  </div>
  ${KEYS}
  <div class="hint"><kbd>↑</kbd><kbd>↓</kbd> elegir · <kbd>Enter</kbd> tocar · <kbd>Esc</kbd> volver</div>
  <div class="touch-hint">Toca los botones de colores cuando llegue cada nota: no hay rasgueo. <b>⏸</b> pausa · <b>⚡</b> power up</div>
</section>

<section class="screen" data-screen="pause">
  <h2>Pausa</h2>
  <div class="list">
    <button class="item" data-action="resume"><span class="item-label">Reanudar</span></button>
    <button class="item" data-action="restart"><span class="item-label">Reiniciar</span></button>
    <button class="item" data-action="menu"><span class="item-label">Menú principal</span></button>
  </div>
</section>

<section class="screen" data-screen="results">
  <h2 data-ref="resultTitle">¡Canción completada!</h2>
  <div class="stars" data-ref="stars"></div>
  <div class="final-score" data-ref="score">0</div>
  <div class="badge" data-ref="newBest">¡Nuevo récord!</div>
  <div class="stats">
    <div><span>Precisión</span><b data-ref="accuracy"></b></div>
    <div><span>Mejor combo</span><b data-ref="maxCombo"></b></div>
    <div><span>Perfectos</span><b data-ref="perfect"></b></div>
    <div><span>Bien</span><b data-ref="good"></b></div>
    <div><span>Fallos</span><b data-ref="misses"></b></div>
    <div><span>Rasgueos de más</span><b data-ref="overstrums"></b></div>
  </div>
  <div class="list">
    <button class="item" data-action="restart"><span class="item-label">Reintentar</span></button>
    <button class="item" data-action="menu"><span class="item-label">Menú principal</span></button>
  </div>
</section>
`;

export class Overlay {
  private readonly screens = {} as Record<ScreenName, HTMLElement>;
  private readonly items = {} as Record<ScreenName, HTMLButtonElement[]>;
  private readonly selected: Record<ScreenName, number> = { songs: 0, menu: 1, pause: 0, results: 0 };
  private readonly refs = new Map<string, HTMLElement>();
  private current: ScreenName | null = null;
  /** Última dificultad marcada: al volver a esta pantalla se parte de ella, no del botón de volver. */
  private menuDiff = 1;
  private guardUntil = 0;
  private ready = false;

  constructor(
    root: HTMLElement,
    private readonly cb: OverlayCallbacks,
    songs: readonly SongListItem[],
    songId: string,
    difficulty: Difficulty,
  ) {
    root.innerHTML = template(songs);
    root.querySelectorAll<HTMLElement>('[data-ref]').forEach((el) => this.refs.set(el.dataset.ref!, el));
    // Ajustes tocables (también con mouse); las teclas siguen funcionando.
    root.querySelectorAll<HTMLButtonElement>('[data-set]').forEach((el) => {
      el.tabIndex = -1;
      el.addEventListener('mousedown', (e) => e.preventDefault());
      el.addEventListener('click', () => {
        switch (el.dataset.set) {
          case 'voice':
            cb.onToggleVoice();
            break;
          case 'strum':
            cb.onToggleStrum();
            break;
        }
      });
    });
    for (const name of SCREENS) {
      const screen = root.querySelector<HTMLElement>(`[data-screen="${name}"]`)!;
      this.screens[name] = screen;
      const items = Array.from(screen.querySelectorAll<HTMLButtonElement>('.item'));
      this.items[name] = items;
      items.forEach((el, i) => {
        el.tabIndex = -1;
        // Sin foco en botones: así Espacio/Enter no "clickean" por su cuenta.
        el.addEventListener('mousedown', (e) => e.preventDefault());
        el.addEventListener('mouseenter', () => this.select(name, i));
        el.addEventListener('click', () => this.activate(name, i));
      });
    }
    this.selected.menu = Math.max(0, DIFFICULTIES.findIndex((d) => d.id === difficulty));
    this.selected.songs = Math.max(0, songs.findIndex((s) => s.id === songId));
    for (const name of SCREENS) this.select(name, this.selected[name]);
    this.setReady(false);
  }

  /** `guardMs`: tiempo en que la pantalla ignora Enter/Espacio (al aparecer en medio de la partida). */
  show(name: ScreenName, guardMs = 0): void {
    for (const s of SCREENS) this.screens[s].classList.toggle('active', s === name);
    this.current = name;
    this.guardUntil = performance.now() + guardMs;
    this.select(name, name === 'menu' ? this.menuDiff : name === 'songs' ? this.selected.songs : 0);
  }

  hide(): void {
    for (const s of SCREENS) this.screens[s].classList.remove('active');
    this.current = null;
  }

  setReady(ready: boolean, status = 'Preparando canción…'): void {
    this.ready = ready;
    this.screens.menu.classList.toggle('loading', !ready);
    this.ref('status').textContent = ready ? '' : status;
  }

  setSong(title: string, meta: string): void {
    this.ref('songTitle').textContent = title;
    this.ref('songMeta').textContent = meta;
  }


  setVoice(on: boolean): void {
    this.ref('voice').textContent = on ? 'Sí' : 'No';
  }

  setStrum(on: boolean): void {
    this.ref('strum').textContent = on ? 'Sí' : 'No';
  }

  /**
   * Mejor resultado de la canción en la lista: estrellas y dificultad en que se lograron.
   * `flawless` (sin fallos ni rasgueos de más) pinta las estrellas de azul.
   */
  setSongRecord(id: string, stars: number, difficulty: string, flawless: boolean): void {
    const el = this.screens.songs.querySelector<HTMLElement>(`[data-stars="${id}"]`);
    if (!el) return;
    el.querySelector('.item-diff')!.textContent = difficulty;
    el.querySelector('.item-star-row')!.textContent = starText(stars);
    el.classList.toggle('earned', stars > 0);
    el.classList.toggle('flawless', flawless);
    el.title = flawless ? `Sin errores en ${difficulty}` : stars > 0 ? `Mejor resultado: ${difficulty}` : 'Sin jugar todavía';
  }

  setBest(difficulty: Difficulty, score: number): void {
    const el = this.screens.menu.querySelector<HTMLElement>(`[data-best="${difficulty}"]`);
    if (el) el.textContent = score > 0 ? `Récord ${score.toLocaleString('es-ES')}` : '';
  }

  showResults(r: ResultData): void {
    const stars = starCount(r.failed, r.accuracy);
    this.ref('resultTitle').textContent = r.failed ? '¡Abucheado!' : `¡Canción completada! · ${r.difficulty}`;
    this.ref('stars').textContent = starText(stars);
    this.ref('score').textContent = r.score.toLocaleString('es-ES');
    this.ref('newBest').hidden = !r.newBest;
    this.ref('accuracy').textContent = `${Math.round(r.accuracy * 100)}%`;
    this.ref('maxCombo').textContent = String(r.maxCombo);
    this.ref('perfect').textContent = String(r.perfect);
    this.ref('good').textContent = String(r.good);
    this.ref('misses').textContent = String(r.misses);
    this.ref('overstrums').textContent = String(r.overstrums);
    this.show('results', INPUT_GUARD_MS);
  }

  handleKey(e: KeyboardEvent): boolean {
    const s = this.current;
    if (!s) return false;
    switch (e.code) {
      case 'ArrowUp':
        this.select(s, this.selected[s] - 1);
        return true;
      case 'ArrowDown':
        this.select(s, this.selected[s] + 1);
        return true;
      case 'Enter':
      case 'NumpadEnter':
      case 'Space':
        if (!e.repeat) this.activate(s, this.selected[s]);
        return true;
      case 'KeyV':
        if (s === 'menu') this.cb.onToggleVoice();
        return s === 'menu';
      case 'KeyR':
        if (s === 'menu') this.cb.onToggleStrum();
        return s === 'menu';
      case 'Escape':
      case 'Backspace':
        if (s === 'menu') this.cb.onBack();
        else if (s === 'pause') this.cb.onResume();
        else if (s === 'results') this.cb.onMenu();
        return true;
    }
    return false;
  }

  private ref(name: string): HTMLElement {
    return this.refs.get(name)!;
  }

  private select(name: ScreenName, index: number): void {
    const items = this.items[name];
    const i = (index + items.length) % items.length;
    this.selected[name] = i;
    if (name === 'menu' && items[i].dataset.diff) this.menuDiff = i;
    items.forEach((el, k) => el.classList.toggle('selected', k === i));
  }

  private activate(name: ScreenName, index: number): void {
    if (name !== this.current || performance.now() < this.guardUntil) return;
    const el = this.items[name][index];
    if (el.dataset.song) {
      // Al volver de la dificultad, la lista queda en la canción que se abrió.
      this.select(name, index);
      this.cb.onSong(el.dataset.song);
      return;
    }
    const diff = el.dataset.diff as Difficulty | undefined;
    if (diff) {
      if (this.ready) this.cb.onStart(diff);
      return;
    }
    switch (el.dataset.action) {
      case 'resume':
        this.cb.onResume();
        break;
      case 'restart':
        this.cb.onRestart();
        break;
      case 'menu':
        this.cb.onMenu();
        break;
      case 'file':
        this.cb.onPickFile();
        break;
      case 'back':
        this.cb.onBack();
        break;
    }
  }
}
