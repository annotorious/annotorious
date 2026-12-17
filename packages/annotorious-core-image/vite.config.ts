import { defineConfig } from 'vite';
import solid from '@solidjs/vite-plugin';
import { libInjectCss } from 'vite-plugin-lib-inject-css';

export default defineConfig({
  plugins: [
    solid(),
    // libInjectCss(),
  ],
  build: {
    lib: {
      entry: 'src/index.ts',
      formats: ['es', 'cjs'],
      fileName: format => format === 'es' ? 'index.mjs' : 'index.cjs',
      cssFileName: 'index',
    },
    rollupOptions: {
      external: ['dequal/lite', /^solid-js/, /^@solidjs\//]
    },
    sourcemap: true
  }
});
