import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@intent-engine': resolve(import.meta.dirname, 'public/studio/intent-compiler-engine.mjs'),
    },
  },
  test: {
    exclude: ['**/node_modules/**', '**/dist/**', '**/.local-tests/**', '**/exports/**'],
  },
});
