import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Use relative base path so the built app works on any GitHub Pages repository URL.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
