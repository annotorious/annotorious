import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  resolve: {
    conditions: ['development', 'browser']
  },
  test: {
    environment: 'node',
    include: ['test/**/*.test.{ts,tsx}'],
    server: {
      deps: {
        // Tests run @annotorious/image for real. Without this, Node would load Solid's server build.
        inline: [/annotorious/, /solid/]
      }
    },
    watch: false
  }
});
