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
      fileName: format => format === 'es' ? 'index.js' : 'index.cjs',
      cssFileName: 'image'
    },
    rollupOptions: {
      external: [
        '@annotorious/core',
        '@annotorious/core-image',
        'nanostores',
        /^solid-js/,
        /^@solidjs\//
      ]
    },
    sourcemap: true
  }
});
