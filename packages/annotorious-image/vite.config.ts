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
      // Note that @annotorious/core-image/style.css is not external:
      // it gets bundled into image.css, so that users only need to
      // import a single stylesheet.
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
