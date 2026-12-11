import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, Plugin } from 'vite';

/**
 * Keeps root index.html directly playable via VS Code "Go Live" (./runtime/game.js + game.css)
 * while letting `npm run dev` & `npm run build` compile `/src/main.ts` and sync `./runtime/`.
 */
function dualModeRuntimePlugin(): Plugin {
  return {
    name: 'dual-mode-runtime',
    enforce: 'pre',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        return html
          .replace(/\s*<link rel="stylesheet" href="\.\/runtime\/game\.css"\s*\/?>\s*/g, '\n')
          .replace(
            /<script type="module" src="\.\/runtime\/game\.js"><\/script>/,
            '<script type="module" src="/src/main.ts"></script>'
          );
      },
    },
    closeBundle() {
      const distAssetsDir = path.resolve(process.cwd(), 'dist/assets');
      const runtimeDir = path.resolve(process.cwd(), 'runtime');
      if (!fs.existsSync(distAssetsDir)) return;

      const files = fs.readdirSync(distAssetsDir);
      const jsFile = files.find((f) => f.startsWith('index-') && f.endsWith('.js'));
      const cssFile = files.find((f) => f.startsWith('index-') && f.endsWith('.css'));

      if (!fs.existsSync(runtimeDir)) fs.mkdirSync(runtimeDir, { recursive: true });
      if (jsFile) fs.copyFileSync(path.join(distAssetsDir, jsFile), path.join(runtimeDir, 'game.js'));
      if (cssFile) fs.copyFileSync(path.join(distAssetsDir, cssFile), path.join(runtimeDir, 'game.css'));
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [dualModeRuntimePlugin()],
  build: {
    target: 'esnext',
    sourcemap: false,
    chunkSizeWarningLimit: 1200,
  },
  server: {
    port: 5173,
    open: false,
  },
});
