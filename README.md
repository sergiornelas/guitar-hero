# Slop Hero

Juego de ritmo de guitarra para el navegador, hecho con **TypeScript**, **Canvas 2D** y **Web Audio API**, sin frameworks ni motores de juego.

Las notas bajan por una autopista de neón y tienes que pisar los trastes y rasguear justo cuando cruzan la línea de golpe. Casi toda la música se **sintetiza en tiempo real dentro del navegador**, y también puedes **cargar tu propio MP3**: el juego lo analiza y genera los charts de forma automática.

## Características

### Jugabilidad
- **4 carriles** (verde, rojo, amarillo y azul) con notas simples, **acordes**, **sostenidos** y **notas blancas** (hammer-on / pull-off) que se tocan solo con los trastes.
- **3 dificultades**: Fácil (3 trastes, ritmo tranquilo), Medio (4 trastes y acordes) y Difícil (ráfagas rápidas y más acordes).
- **Juicio de precisión**: *Perfecto* (±45 ms), *Bien* (±130 ms) o *Fallo*, con un pequeño margen para rasguear un instante antes de terminar de pisar un acorde.
- **Multiplicador por racha**: x2, x3 y x4 a los 10, 20 y 30 aciertos seguidos.
- **Frases estrella y power up**: cada frase estrella completada llena un cuarto del medidor. Desde la mitad puedes activarlo y duplicar el multiplicador (hasta **x8**) durante 8 compases.
- **Medidor de rock**: los aciertos lo suben y los fallos lo bajan. Si llega a cero, el público te saca del escenario.
- **Resultados de 0 a 5 estrellas** según la precisión, y **récords por canción y dificultad** guardados en `localStorage`.

### Audio
- **Música sintetizada** con motores propios por género: rock, electrónica, jazz, orquesta y flamenco.
- **Análisis automático de MP3** en un Web Worker: espectrograma (FFT), detección de tempo por autocorrelación, seguimiento del pulso y detección de golpes. Con eso genera charts para las tres dificultades, con carriles que siguen el contorno melódico. El archivo se procesa en tu navegador y no se sube a ningún lado.
- **Locutor por voz** en español (Web Speech API), que celebra las rachas y el power up y te anima cuando te recuperas.
- **Público sintetizado** que abuchea cuando el medidor de rock está en peligro o fallas varias notas seguidas.
- **Efectos de sonido** pre-renderizados con `OfflineAudioContext`.

### Visual
- Escenario de **neón** con reflectores que se encienden con las rachas altas.
- **Tormenta y relámpagos** sincronizados con el pulso de la canción.
- **Partículas** y chispas en los aciertos y sostenidos, y un HUD con puntuación, racha, multiplicador y medidores.

### Plataformas
- **Escritorio**: teclado, con rasgueo opcional desde el scroll del **Magic Mouse, el trackpad o la rueda del ratón**.
- **Móvil**: controles táctiles (tocar los carriles, botones de pausa y power up).

## Canciones incluidas

| Canción | Estilo |
| --- | --- |
| Pista de práctica | Rock sintético original |
| Polka del Rancho | Norteño sintético original |
| Relámpago de Neón | Speed metal sintético original |
| Martillo de Acero | Thrash metal sintético original |
| Furia Volcánica | Metal extremo sintético original (la más difícil) |
| Cartucho Turbo | Chiptune de 8 bits original |
| Fiebre de Clavinet | Funk sintético original |
| Ecuación Imposible | Math rock sintético original |
| Claro de Luna | Beethoven, arreglo sintético |
| La Tormenta | Vivaldi, *El Verano*, arreglo sintético |
| Duende del Tablao | Rumba flamenca sintética original |
| Swing de Medianoche | Big band sintética original |
| Pulso Subterráneo | Drum & bass sintético original |
| Canon en Re | Pachelbel, arreglo sintético |
| Corrido | Corrido generado con IA (MP3, charts automáticos) |
| Basura Digital | Alterfónico generado con IA (MP3, charts automáticos) |

Además, con **"Cargar tu MP3…"** puedes jugar cualquier archivo de audio (`.mp3`, `.m4a`, `.ogg`, `.wav`).

## Controles

| Acción | Teclado | Alternativa |
| --- | --- | --- |
| Trastes (verde, rojo, amarillo, azul) | `J` `K` `L` `Ñ` (`;`) | `1` `2` `3` `4` |
| Rasguear | `Espacio` | Deslizar en el Magic Mouse o trackpad, o girar la rueda |
| Activar power up | `Shift` | Botón ⚡ POWER (táctil) |
| Pausa | `Esc`, `P` o `Enter` | Botón ⏸ (táctil) |
| Información de depuración | `` ` `` | |

Desde el menú se puede **desactivar el rasgueo**: así basta con tocar el traste en el momento justo, como en la pantalla táctil. También se puede activar o desactivar la voz del locutor.

## Requisitos

- [Node.js](https://nodejs.org/) 18 o superior
- Un navegador moderno con soporte de Web Audio API (Chrome, Edge, Firefox o Safari)

## Instalación y uso

```bash
# Instalar dependencias
npm install

# Servidor de desarrollo con recarga en caliente
npm run dev

# Verificar tipos
npm run typecheck

# Build de producción en dist/
npm run build

# Previsualizar el build
npm run preview
```

El build usa rutas relativas (`base: './'`), así que `dist/` funciona servido desde cualquier carpeta o URL, por ejemplo en Netlify o GitHub Pages.

### MP3 locales

Los archivos de `public/songs/` solo se cargan en desarrollo (`npm run dev`) y **nunca se copian al build publicado**. Sirven para probar canciones propias sin distribuirlas.

## Estructura del proyecto

```
src/
├── main.ts            # Bucle principal, estados del juego y entrada
├── config.ts          # Carriles, teclas, ventanas de juicio y dificultades
├── storage.ts         # Récords y preferencias en localStorage
├── analysis/          # Análisis de audio y generación de charts (Web Worker)
├── audio/             # Reloj de audio, efectos, público, voz y sintetizadores por género
├── game/              # Juez de notas, puntuación y locutor
├── input/             # Teclado, rasgueo con scroll y zonas táctiles
├── render/            # Autopista, HUD, neón, partículas, tormenta y relámpagos
├── song/              # Tipos de canción y generación de charts
├── songs/             # Canciones compuestas en código y canciones MP3
├── ui/                # Menús, overlay e iconos
└── assets/songs/      # MP3 que se incluyen en el build
```

### Agregar una canción

1. Crea un archivo en `src/songs/`: una composición sintetizada (ver `rockPractice.ts`) o un MP3 con `defineMp3Song` (ver `src/songs/index.ts`).
2. Añádela a la lista `SONGS` en `src/songs/index.ts`.

## Tecnologías

- [TypeScript](https://www.typescriptlang.org/) 5.8
- [Vite](https://vitejs.dev/) 6
- Canvas 2D, Web Audio API, Web Workers y Web Speech API
