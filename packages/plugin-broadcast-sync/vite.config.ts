import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    open: '/playground/index.html'
  },
  build: {
    lib: {
      entry: 'src/index.ts',
      formats: ['es', 'cjs'],
      fileName: format => format === 'es' ? 'index.mjs' : 'index.cjs'
    },
    rollupOptions: {
      external: ['@annotorious/core', 'dequal/lite']
    },
    sourcemap: true
  }
});
