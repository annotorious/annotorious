import { defineConfig } from 'vite';
import solid from '@solidjs/vite-plugin';

export default defineConfig({
  plugins: [solid()],
  server: {
    open: '/playground/index.html'
  },
  build: {
    lib: {
      entry: 'src/index.ts',
      formats: ['es', 'cjs'],
      fileName: format => format === 'es' ? 'index.js' : 'index.cjs'
    },
    rollupOptions: {
      external: [
        '@annotorious/core',
        '@annotorious/core-image',
        '@annotorious/core-image/style.css',
        '@deck.gl/core',
        '@deck.gl/layers',
        '@math.gl/core/matrix',
        'openseadragon',
        /^solid-js/,
        /^@solidjs\//
      ]
    },
    sourcemap: true
  }
});
