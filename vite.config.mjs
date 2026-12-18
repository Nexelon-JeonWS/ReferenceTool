import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  root: 'ui',
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'ui/src') } },
  // assetsDir를 비운다: /assets/ 주소는 보드 그림이 쓴다
  build: { outDir: '../dist', emptyOutDir: true, assetsDir: '' },
});
