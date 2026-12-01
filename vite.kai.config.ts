/// <reference types="vitest/config" />
/**
 * 箱庭・改のビルド（npx vite build -c vite.kai.config.ts → dist-kai）。
 * 今の版の設定（vite.config.ts）は変えず、入口を kai.html にして出力を分ける
 */
import { defineConfig } from 'vite';

export default defineConfig({
  base: '/',
  build: {
    outDir: 'dist-kai',
    emptyOutDir: true,
    rollupOptions: { input: { kai: 'kai.html' } },
  },
  preview: { port: 5176, strictPort: true },
});
