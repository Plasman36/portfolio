import { defineConfig } from 'vite';

// three's TTFLoader imports its font parser from a CDN URL. Point that import at the
// npm copy so the parser is bundled and the site has no outside dependencies at runtime.
const OPENTYPE_CDN = 'https://cdn.jsdelivr.net/npm/opentype.js@1.3.4/+esm';

// Relative base so the built site works from any sub-path (GitHub Pages, Netlify, a zip).
export default defineConfig({
  base: './',
  resolve: {
    alias: [{ find: OPENTYPE_CDN, replacement: 'opentype.js' }],
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1600,
  },
});
