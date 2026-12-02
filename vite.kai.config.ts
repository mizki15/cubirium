/// <reference types="vitest/config" />
/**
 * 箱庭・改のビルド。今の版の設定（vite.config.ts）は変えず、入口を kai.html にして出力を分ける。
 * - npx vite build -c vite.kai.config.ts → dist-kai（今の版のサイトの /kai.html として出す形）
 * - npm run build:cubirium（--mode site）→ dist-cubirium（Cubirium だけの別のサイト。入口を index.html にする）
 */
import { renameSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/** 出力の kai.html を index.html にする（サイトのトップで開けるように） */
const kaiAsIndex = (outDir: string): Plugin => ({
  name: 'cubirium-index',
  apply: 'build',
  closeBundle() { renameSync(resolve(outDir, 'kai.html'), resolve(outDir, 'index.html')); },
});

export default defineConfig(({ mode }) => {
  const site = mode === 'site';
  const outDir = site ? 'dist-cubirium' : 'dist-kai';
  return {
    base: '/',
    build: {
      outDir,
      emptyOutDir: true,
      rollupOptions: { input: { kai: 'kai.html' } },
    },
    plugins: site ? [kaiAsIndex(outDir)] : [],
    preview: { port: 5176, strictPort: true },
  };
});
