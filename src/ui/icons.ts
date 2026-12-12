// Íconos originales (SVG en línea) para cada canción del menú, sobre una ficha con degradado.
// Trazo con `currentColor`: el color lo pone el CSS de la ficha.

interface SongArt {
  svg: string;
  from: string;
  to: string;
}

const svg = (body: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

const GUITAR = svg(
  '<path d="M19 3l2 2-6.5 6.5"/><path d="M13.5 9.5a3 3 0 0 0-4.24 0l-.7.7a2 2 0 0 1-1.6.58 3 3 0 0 0-2.43 5.1l2.1 2.1a3 3 0 0 0 5.1-2.43 2 2 0 0 1 .58-1.6l.7-.7a3 3 0 0 0 0-4.24z"/><circle cx="9.5" cy="14.5" r="1.1"/>',
);
const ACCORDION = svg(
  '<rect x="3" y="6" width="5" height="12" rx="1.2"/><rect x="16" y="6" width="5" height="12" rx="1.2"/><path d="M8 7h8M8 17h8M10 7l-2 2.5L10 12l-2 2.5L10 17M14 7l2 2.5L14 12l2 2.5L14 17"/><path d="M5.5 9v0M5.5 12v0M5.5 15v0M18.5 9v0M18.5 12v0M18.5 15v0"/>',
);
const BOLT = svg('<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>');
const HORNED_HEART = svg(
  '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/><path d="M7.6 6.6L6 2.8M16.4 6.6L18 2.8"/>',
);
const HAMMER = svg('<path d="M14.5 3.5l6 6-3 3-6-6z"/><path d="M13 8l-9.5 9.5a1.5 1.5 0 0 0 2.1 2.1L15 11"/>');
const VOLCANO = svg(
  '<path d="M2 21h20l-6.5-11h-7z"/><path d="M8.5 10l1.5 2 2-1.5 2 1.5 1.5-2"/><path d="M12 7V4M9 6.5L7.5 4M15 6.5L16.5 4"/>',
);
const GAMEPAD = svg(
  '<rect x="2" y="7" width="20" height="10" rx="4"/><path d="M7 10v4M5 12h4"/><circle cx="15.5" cy="11" r=".6"/><circle cx="18" cy="13" r=".6"/>',
);
const PIANO = svg('<rect x="3" y="5" width="18" height="14" rx="1.5"/><path d="M8 13v6M12 13v6M16 13v6"/><path d="M6.5 5v8h3V5M14.5 5v8h3V5"/>');
const PI = svg('<path d="M4 8.5c1-1.5 2.2-2 4-2h12"/><path d="M9 6.5V19"/><path d="M15 6.5v9.5a2.5 2.5 0 0 0 4.5 1.5"/>');
const MOON = svg('<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/><path d="M17 3.5v3M15.5 5h3"/>');
const STORM = svg('<path d="M7 16a4.5 4.5 0 0 1-.5-9A6 6 0 0 1 18 8a4 4 0 0 1 0 8"/><path d="M13 12l-2.5 4h3L11 21"/>');
const FAN = svg(
  '<path d="M12 20L4.5 9.5a9.5 9.5 0 0 1 15 0z"/><path d="M12 20L8 7.6M12 20V7M12 20l4-12.4"/><circle cx="12" cy="20" r=".8"/>',
);
const SAX = svg(
  '<path d="M9 3h3M10.5 3v4l5.5 9a3 3 0 0 1-5.2 3l-1.3-2.2"/><path d="M14.5 14.2l2.8-1.6 1.2 2"/><path d="M11.8 8.8h.01M13 10.8h.01M14.2 12.8h.01" stroke-width="2.6"/>',
);
const WAVES = svg('<path d="M3 12h2l2-6 3 12 3-15 3 15 2-6h3"/>');
const TRASH = svg(
  '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/><path d="M10 11l1.5 2.5L10 16M14 11l-1.5 2.5L14 16"/>',
);
const HARP = svg('<path d="M6 21V5a3 3 0 0 1 3-3c4 0 5 6 9 8v11z"/><path d="M9 6v15M12 8.5V21M15 10.5V21"/>');
const HAT = svg('<path d="M2.5 15.5c3.5 2.2 15.5 2.2 19 0"/><path d="M6.5 15.5c0-5 1.5-9 5.5-9s5.5 4 5.5 9"/><path d="M7.5 12h9"/>');
const NOTE_PLUS = svg('<path d="M9 18V5l10-2v8"/><circle cx="6" cy="18" r="3"/><path d="M18 14v6M15 17h6"/>');
const NOTE = svg('<path d="M9 18V5l10-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="16" cy="16" r="3"/>');

const ART: Readonly<Record<string, SongArt>> = {
  'rock-practica': { svg: GUITAR, from: '#ef4444', to: '#f97316' },
  'polka-nortena': { svg: ACCORDION, from: '#16a34a', to: '#eab308' },
  'relampago-neon': { svg: BOLT, from: '#2563eb', to: '#a855f7' },
  'martillo-acero': { svg: HAMMER, from: '#475569', to: '#dc2626' },
  'furia-volcanica': { svg: VOLCANO, from: '#7f1d1d', to: '#f97316' },
  'cartucho-turbo': { svg: GAMEPAD, from: '#db2777', to: '#facc15' },
  'fiebre-clavinet': { svg: PIANO, from: '#ea580c', to: '#c026d3' },
  'ecuacion-imposible': { svg: PI, from: '#0d9488', to: '#6366f1' },
  'claro-de-luna': { svg: MOON, from: '#1e3a8a', to: '#7c3aed' },
  'tormenta-vivaldi': { svg: STORM, from: '#0f172a', to: '#0891b2' },
  'duende-tablao': { svg: FAN, from: '#b91c1c', to: '#f59e0b' },
  'swing-medianoche': { svg: SAX, from: '#1e1b4b', to: '#ca8a04' },
  'pulso-subterraneo': { svg: WAVES, from: '#052e16', to: '#22c55e' },
  'canon-pachelbel': { svg: HARP, from: '#78350f', to: '#a78bfa' },
  demonheart: { svg: HORNED_HEART, from: '#7c3aed', to: '#9f1239' },
  'basura-digital': { svg: TRASH, from: '#4d7c0f', to: '#d946ef' },
  corrido: { svg: HAT, from: '#92400e', to: '#eab308' },
  file: { svg: NOTE_PLUS, from: '#334155', to: '#64748b' },
};

// Dificultades: cara de bebé con chupón (fácil), cara enojada (medio) y cráneo (difícil).
const BABY = svg(
  '<circle cx="12" cy="13" r="8.5"/><path d="M12 4.5c0-1.7 1.8-2.4 2.6-1.2"/><path d="M8.8 11.5h.01M15.2 11.5h.01" stroke-width="3.2"/><path d="M9.3 16h5.4"/><circle cx="12" cy="17.9" r="1.4"/>',
);
const ANGRY = svg(
  '<circle cx="12" cy="12" r="9"/><path d="M7.5 8.5l3 1.5M16.5 8.5l-3 1.5"/><path d="M9.5 12.8h.01M14.5 12.8h.01" stroke-width="3.2"/><path d="M8.5 17.3a4 4 0 0 1 7 0"/>',
);
const SKULL = svg(
  '<path d="M12 3a8 8 0 0 0-8 8c0 2.6 1.2 4.4 3 5.5V20a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-3.5c1.8-1.1 3-2.9 3-5.5a8 8 0 0 0-8-8z"/><circle cx="9" cy="11.5" r="1.8"/><circle cx="15" cy="11.5" r="1.8"/><path d="M12 14.2l-1 2h2z"/><path d="M10 21v-2.5M12 21v-2.5M14 21v-2.5"/>',
);

const DIFFICULTY_ART: Readonly<Record<string, SongArt>> = {
  easy: { svg: BABY, from: '#0ea5e9', to: '#1d4ed8' },
  medium: { svg: ANGRY, from: '#fb923c', to: '#ea580c' },
  hard: { svg: SKULL, from: '#7f1d1d', to: '#18181b' },
};

const FALLBACK: SongArt = { svg: NOTE, from: '#334155', to: '#0ea5e9' };

/** Ficha con el ícono de la canción (o uno genérico si no tiene). */
export function songArt(id: string): string {
  const a = ART[id] ?? FALLBACK;
  return art(a);
}

/** Ficha con el ícono de la dificultad, con el mismo estilo que las de las canciones. */
export function difficultyArt(id: string): string {
  return art(DIFFICULTY_ART[id] ?? FALLBACK, 'diff-art');
}

function art(a: SongArt, extra = ''): string {
  return `<span class="song-art${extra ? ` ${extra}` : ''}" style="--from:${a.from};--to:${a.to}">${a.svg}</span>`;
}
