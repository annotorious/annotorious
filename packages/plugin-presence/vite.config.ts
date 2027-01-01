import { defineConfig } from 'vite';
import solid from '@solidjs/vite-plugin';

export default defineConfig({
  plugins: [solid()],
  server: {
    open: '/playground/index.html'
  },
  build: {
    lib: {
      entry: {
        index: 'src/index.ts',
        state: 'src/state/index.ts'
      },
      formats: ['es', 'cjs'],
      fileName: (format, name) => `${name}.${format === 'es' ? 'mjs' : 'cjs'}`,
      cssFileName: 'presence'
    },
    rollupOptions: {
      external: [
        '@annotorious/core',
        '@annotorious/core-image',
        'dequal/lite',
        /^solid-js/,
        /^@solidjs\//
      ]
    },
    sourcemap: true
  }
});
