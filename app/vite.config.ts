import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const r = (p: string) => resolve(import.meta.dirname, p);

export default defineConfig({
  root: import.meta.dirname,
  clearScreen: false,
  base: './',
  publicDir: r('../packages/cat/vendor'),
  server: { port: 5182, strictPort: true },
  build: {
    outDir: r('dist'),
    emptyOutDir: true,
    target: 'es2022',
    rollupOptions: { input: { cat: r('index.html'), settings: r('settings.html') } },
  },
});
