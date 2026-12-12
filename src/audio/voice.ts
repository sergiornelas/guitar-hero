// Voz femenina que anima al jugador, con la síntesis de voz del sistema (Web Speech API).
// Va por su propio canal del sistema operativo: no carga el hilo del juego ni el AudioContext.

/** Voces femeninas conocidas, por preferencia (macOS, Chrome, Windows). */
const FEMALE_VOICES = [
  'Paulina',
  'Flo (Spanish (Mexico))',
  'Sandy (Spanish (Mexico))',
  'Shelley (Spanish (Mexico))',
  'Mónica',
  'Monica',
  'Marisol',
  'Angelica',
  'Soledad',
  'Flo',
  'Sandy',
  'Shelley',
  'Google español de Estados Unidos',
  'Google español',
  'Microsoft Dalia',
  'Microsoft Sabina',
  'Microsoft Helena',
  'Microsoft Laura',
  'Microsoft Elvira',
];
/** Pausa mínima entre frases para que no sature. */
const MIN_GAP_MS = 3500;

export class Voice {
  private readonly synth: SpeechSynthesis | null = 'speechSynthesis' in window ? window.speechSynthesis : null;
  private voice: SpeechSynthesisVoice | null = null;
  private female = false;
  private lastSpoke = -Infinity;

  constructor() {
    if (!this.synth) return;
    this.pickVoice();
    this.synth.addEventListener('voiceschanged', () => this.pickVoice());
  }

  /** `priority`: interrumpe lo que esté diciendo y se salta la pausa mínima. */
  say(text: string, priority = false): void {
    const synth = this.synth;
    if (!synth) return;
    const now = performance.now();
    if (!priority && (now - this.lastSpoke < MIN_GAP_MS || synth.speaking)) return;
    if (priority) synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    if (this.voice) u.voice = this.voice;
    u.lang = this.voice?.lang ?? 'es-MX';
    u.rate = 1.12;
    // Si no hay una voz femenina instalada, se sube el tono de la que haya.
    u.pitch = this.female ? 1.1 : 1.45;
    u.volume = 1;
    synth.speak(u);
    this.lastSpoke = now;
  }

  stop(): void {
    this.synth?.cancel();
  }

  private pickVoice(): void {
    const voices = this.synth!.getVoices().filter((v) => v.lang.toLowerCase().startsWith('es'));
    for (const name of FEMALE_VOICES) {
      const v = voices.find((x) => x.name === name || x.name.startsWith(`${name} `));
      if (v) {
        this.voice = v;
        this.female = true;
        return;
      }
    }
    this.voice = voices.find((v) => v.lang === 'es-MX') ?? voices[0] ?? null;
    this.female = false;
  }
}
