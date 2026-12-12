import { defineConfig } from 'vite';

export default defineConfig(({ command }) => ({
  // Rutas relativas: el build funciona servido desde cualquier carpeta o URL.
  base: './',
  // public/ guarda tus MP3 para jugarlos en local; nunca se copian al build publicado.
  publicDir: command === 'serve' ? 'public' : false,
  build: { target: 'es2022' },
}));
