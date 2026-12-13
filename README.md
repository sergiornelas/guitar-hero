# Slop Hero

A browser-based guitar rhythm game built with **TypeScript**, **Canvas 2D** and the **Web Audio API**, with no frameworks or game engines.

**▶ Play now: [slop-hero-juego.netlify.app](https://slop-hero-juego.netlify.app/)** (desktop and mobile)

Notes scroll down a neon highway, and you have to fret and strum right as they cross the strike line. Almost all of the music is **synthesized in real time in the browser**, and you can also **load your own MP3**: the game analyzes it and generates the charts automatically.

<p align="center">
  <img width="1081" height="921" alt="Gameplay: colored notes scrolling down a neon highway toward four fret targets, with score, combo, x2 multiplier, power meter and rock meter" src="https://github.com/user-attachments/assets/fae80713-be67-4f2e-b551-55e0f3fb0b2b" />
</p>
<br>
<p align="center">
  <img width="688" height="697" alt="Song selection menu listing the included songs with their style, BPM, length and star ratings" src="https://github.com/user-attachments/assets/ff5048a8-a579-464d-81a0-ac1cc4f09ca9" />
</p>

## Features

### Gameplay
- **4 lanes** (green, red, yellow and blue) with single notes, **chords**, **sustains** and **white notes** (hammer-ons / pull-offs) that can be played with the frets alone.
- **3 difficulty levels**: Easy (3 frets, relaxed pace), Medium (4 frets and chords) and Hard (fast bursts and more chords).
- **Timing judgment**: *Perfect* (±45 ms), *Good* (±130 ms) or *Miss*, with a small grace window for strumming just before you finish fretting a chord.
- **Streak multiplier**: x2, x3 and x4 at 10, 20 and 30 notes in a row.
- **Star phrases and power-up**: each completed star phrase fills a quarter of the meter. Once it is half full you can activate it to double your multiplier (up to **x8**) for 8 bars.
- **Rock meter**: hits raise it and misses lower it. If it reaches zero, the crowd boos you off the stage.
- **0 to 5 star results** based on accuracy, and **high scores per song and difficulty** saved in `localStorage`.

### Audio
- **Synthesized music** with custom engines for each genre: rock, electronic, jazz, orchestral and flamenco.
- **Automatic MP3 analysis** in a Web Worker: spectrogram (FFT), tempo detection via autocorrelation, beat tracking and onset detection. From that it builds charts for all three difficulties, with lanes that follow the melodic contour. The file is processed in your browser and never uploaded anywhere.
- **Voice announcer** in Spanish (Web Speech API) that celebrates streaks and power-ups and cheers you on when you recover.
- **Synthesized crowd** that boos when your rock meter is in danger or you miss several notes in a row.
- **Sound effects** pre-rendered with `OfflineAudioContext`.

### Visuals
- A **neon** stage with spotlights that light up on long streaks.
- **Storm and lightning** synced to the song's beat.
- **Particles** and sparks on hits and sustains, plus a HUD with score, streak, multiplier and meters.

### Platforms
- **Desktop**: keyboard, with optional strumming by scrolling on a **Magic Mouse, trackpad or mouse wheel**.
- **Mobile**: also available on phones and tablets, with touch controls (tap the lanes, plus pause and power-up buttons).

## Included songs

| Song | Style |
| --- | --- |
| Pista de práctica | Original synth rock (practice track) |
| Polka del Rancho | Original synth norteño |
| Relámpago de Neón | Original synth speed metal |
| Martillo de Acero | Original synth thrash metal |
| Furia Volcánica | Original synth extreme metal (the hardest) |
| Cartucho Turbo | Original 8-bit chiptune |
| Fiebre de Clavinet | Original synth funk |
| Ecuación Imposible | Original synth math rock |
| Claro de Luna | Beethoven's *Moonlight Sonata*, synth arrangement |
| La Tormenta | Vivaldi's *Summer*, synth arrangement |
| Duende del Tablao | Original synth flamenco rumba |
| Swing de Medianoche | Original synth big band |
| Pulso Subterráneo | Original synth drum & bass |
| Canon en Re | Pachelbel's *Canon in D*, synth arrangement |
| Corrido | AI-generated corrido (MP3, automatic charts) |
| Basura Digital | AI-generated alt track (MP3, automatic charts) |

You can also play any audio file (`.mp3`, `.m4a`, `.ogg`, `.wav`) with **"Cargar tu MP3…"** (Load your MP3).

## Controls

| Action | Keyboard | Alternative |
| --- | --- | --- |
| Frets (green, red, yellow, blue) | `J` `K` `L` `;` (`Ñ` on Spanish keyboards) | `1` `2` `3` `4` |
| Strum | `Space` | Swipe on a Magic Mouse or trackpad, or turn the mouse wheel |
| Activate power-up | `Shift` | ⚡ POWER button (touch) |
| Pause | `Esc`, `P` or `Enter` | ⏸ button (touch) |
| Debug info | `` ` `` | |

From the menu you can **turn strumming off**, so you only need to hit the fret at the right moment, just like on a touchscreen. You can also turn the announcer's voice on or off.

## Requirements

- [Node.js](https://nodejs.org/) 18 or later
- A modern browser with Web Audio API support (Chrome, Edge, Firefox or Safari)

## Installation and usage

```bash
# Install dependencies
npm install

# Development server with hot reload
npm run dev

# Type check
npm run typecheck

# Production build into dist/
npm run build

# Preview the build
npm run preview
```

The build uses relative paths (`base: './'`), so `dist/` works when served from any folder or URL, for example on Netlify or GitHub Pages.

### Local MP3s

Files in `public/songs/` are only loaded in development (`npm run dev`) and are **never copied into the published build**. They are there for testing your own songs without distributing them.

## Project structure

```
src/
├── main.ts            # Main loop, game states and input
├── config.ts          # Lanes, keys, timing windows and difficulty levels
├── storage.ts         # High scores and settings in localStorage
├── analysis/          # Audio analysis and chart generation (Web Worker)
├── audio/             # Audio clock, sound effects, crowd, voice and genre synthesizers
├── game/              # Note judge, scoring and announcer
├── input/             # Keyboard, scroll strumming and touch zones
├── render/            # Highway, HUD, neon, particles, storm and lightning
├── song/              # Song types and chart generation
├── songs/             # Songs composed in code and MP3 songs
├── ui/                # Menus, overlay and icons
└── assets/songs/      # MP3s included in the build
```

### Adding a song

1. Create a file in `src/songs/`: either a synthesized composition (see `rockPractice.ts`) or an MP3 with `defineMp3Song` (see `src/songs/index.ts`).
2. Add it to the `SONGS` list in `src/songs/index.ts`.

## Tech stack

- [TypeScript](https://www.typescriptlang.org/) 5.8
- [Vite](https://vitejs.dev/) 6
- Canvas 2D, Web Audio API, Web Workers and Web Speech API
