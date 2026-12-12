import type { SongEntry } from '../audio/synth/core';
import basuraDigitalUrl from '../assets/songs/basura-digital.mp3?url';
import corridoUrl from '../assets/songs/corrido.mp3?url';
import { canonPachelbel } from './canonPachelbel';
import { cartuchoTurbo } from './cartuchoTurbo';
import { claroDeLuna } from './claroDeLuna';
import { ecuacionImposible } from './ecuacionImposible';
import { fiebreClavinet } from './fiebreClavinet';
import { furiaVolcanica } from './furiaVolcanica';
import { martilloAcero } from './martilloAcero';
import { defineMp3Song } from './mp3Song';
import { duendeTablao } from './duendeTablao';
import { polkaNortena } from './polkaNortena';
import { pulsoSubterraneo } from './pulsoSubterraneo';
import { relampagoNeon } from './relampagoNeon';
import { rockPractice } from './rockPractice';
import { swingMedianoche } from './swingMedianoche';
import { tormentaVivaldi } from './tormentaVivaldi';

export type { SongEntry };

/** Difícil más exigente que el estándar: más golpes (también los suaves) y el doble de acordes. */
const DENSE_HARD = { rate: 10, minStrength: 0.15, chords: 0.2 };

/**
 * Corrido generado con IA por el jugador: va dentro del código (src/assets), así Vite lo
 * empaqueta en el build publicado como un archivo más.
 */
const corrido = defineMp3Song({
  id: 'corrido',
  title: 'Corrido',
  subtitle: 'Corrido generado con IA · charts automáticos',
  url: corridoUrl,
  duration: 180.8,
  hard: DENSE_HARD,
});

/** Canción del jugador hecha con Suno: va en el build publicado, como el corrido. */
const basuraDigital = defineMp3Song({
  id: 'basura-digital',
  title: 'Basura Digital',
  subtitle: 'Alterfónico · generada con IA · charts automáticos',
  url: basuraDigitalUrl,
  duration: 272,
  hard: DENSE_HARD,
  // Los dos primeros segundos son una intro casi en silencio; la banda entra a los 2 s.
  notesFrom: 1.95,
});

/**
 * MP3 propios de public/songs/: solo en desarrollo local. En el build publicado esta rama se
 * elimina y public/ no se copia. Los .mp3 de public/songs/ están en .gitignore.
 */
const localMp3s: SongEntry[] = import.meta.env.DEV
  ? [
      // defineMp3Song({
      //   id: 'mi-cancion',
      //   title: 'Mi canción',
      //   subtitle: 'Tu MP3 · charts automáticos',
      //   url: '/songs/mi-cancion.mp3',
      //   duration: 200,
      // }),
    ]
  : [];

/** Lista del menú de canciones. Para agregar una canción, defínela y añádela aquí. */
export const SONGS: readonly SongEntry[] = [
  rockPractice,
  polkaNortena,
  relampagoNeon,
  martilloAcero,
  furiaVolcanica,
  cartuchoTurbo,
  fiebreClavinet,
  ecuacionImposible,
  claroDeLuna,
  tormentaVivaldi,
  duendeTablao,
  swingMedianoche,
  pulsoSubterraneo,
  canonPachelbel,
  corrido,
  basuraDigital,
  ...localMp3s,
];
