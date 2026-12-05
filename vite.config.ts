/// <reference types="vitest/config" />
import { renameSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import basicSsl from '@vitejs/plugin-basic-ssl';
import { configDefaults } from 'vitest/config';

const kaiAsIndex: Plugin = {
  name: 'cubirium-index',
  configureServer(server) {
    server.middlewares.use((req, _res, next) => {
      req.url = req.url?.replace(/^\/(?:index\.html)?(?=\?|$)/, '/kai.html');
      next();
    });
  },
  writeBundle({ dir }) {
    if (!dir) return;
    renameSync(resolve(dir, 'kai.html'), resolve(dir, 'index.html'));
  },
};

export default defineConfig(({ mode }) => ({
  appType: 'mpa',
  base: mode === 'electron' ? './' : '/',
  build: {
    outDir: mode === 'electron' ? 'dist-electron' : 'dist-cubirium',
    rolldownOptions: {
      input: 'kai.html',
      output: {
        codeSplitting: {
          groups: [{ name: 'three', test: /[\\/]node_modules[\\/]three[\\/]/ }],
        },
      },
    },
  },
  // WebGPU を同じ Wi-Fi の端末で使えるように、LAN モードでは自己署名の HTTPS にする。
  plugins: [kaiAsIndex, ...(mode === 'lan' ? [basicSsl()] : [])],
  server: mode === 'lan' ? { host: true, port: 5173 } : undefined,
  preview: { port: 5178, strictPort: true },
  test: { include: ['src/**/*.test.ts'], exclude: [...configDefaults.exclude, 'chatgpt/**'] },
}));
