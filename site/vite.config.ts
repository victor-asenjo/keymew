import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const r = (p: string) => resolve(import.meta.dirname, p);

export default defineConfig({
  root: import.meta.dirname,
  base: './',
  publicDir: r('../packages/cat/vendor'),
  plugins: [{
    name: 'site-social-image',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'og-v2.png',
        source: readFileSync(r('public/og-v2.png')),
      });
    },
  }],
  build: {
    outDir: r('dist'),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        en: r('index.html'),
        es: r('es/index.html'),
        download: r('download/index.html'),
        esDownload: r('es/download/index.html'),
        privacy: r('privacy/index.html'),
        esPrivacy: r('es/privacy/index.html'),
      },
    },
  },
  server: { port: 5181, strictPort: true },
});
