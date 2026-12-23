import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// Relative base so the built site works from any sub-path (GitHub Pages, a zip).
export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        resume: resolve(import.meta.dirname, 'resume.html'),
      },
    },
  },
});
