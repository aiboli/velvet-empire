import { defineConfig } from 'vite';

export default defineConfig({
  // Relative base so the built game can be hosted from any folder (itch.io, GitHub Pages, etc.)
  base: './',
  server: { port: 5173 },
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
});
