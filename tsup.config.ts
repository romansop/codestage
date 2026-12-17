import { defineConfig } from 'tsup';

// Server and CLI build (A-18). Runtime dependencies stay external; npm installs them.
// Development-only packages are imported dynamically and must stay external too.
export default defineConfig({
  entry: { cli: 'src/cli/main.ts' },
  format: ['esm'],
  platform: 'node',
  target: 'node22',
  outDir: 'dist',
  clean: false,
  splitting: false,
  sourcemap: false,
  dts: false,
  banner: { js: '#!/usr/bin/env node' },
  external: ['vite', '@fastify/middie', 'node-pty', '@vitejs/plugin-react'],
});
