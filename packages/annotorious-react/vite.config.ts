import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import pkg from './package.json' with { type: 'json' };

// Never bundle dependencies or peers, including their subpaths
// (react/jsx-runtime, @annotorious/openseadragon/style.css, ...)
const externals = [
  ...Object.keys(pkg.dependencies ?? {}),
  ...Object.keys(pkg.peerDependencies ?? {})
];

const isExternal = (id: string) =>
  externals.some(dep => id === dep || id.startsWith(`${dep}/`));

export default defineConfig({
  plugins: [react()],
  build: {
    lib: {
      // One entry per public subpath export (see package.json "exports")
      entry: {
        'index': 'src/index.ts',
        'openseadragon/index': 'src/openseadragon/index.ts'
      },
      formats: ['es']
    },
    rolldownOptions: {
      external: isExternal,
      output: {
        // Mirror the src/ module graph in dist/ so that consumer bundlers can
        // tree-shake per module, and so that shared modules (e.g. React contexts)
        // exist exactly once across all subpath entries.
        preserveModules: true,
        preserveModulesRoot: 'src',
        entryFileNames: '[name].js',
        // Everything in this package needs the DOM: mark all modules as
        // client components for React Server Components frameworks (Next.js etc.)
        banner: `'use client';`
      }
    },
    // Leave minification to the consuming app's bundler
    minify: false,
    sourcemap: true
  }
});
