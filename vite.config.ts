/// <reference types="vitest/config" />
import { defineConfig } from 'vite';

// The site is served from https://<user>.github.io/ProperChess/, so every
// asset URL is prefixed with the repository name.
export default defineConfig({
  base: '/ProperChess/',
  build: {
    target: 'es2022',
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
