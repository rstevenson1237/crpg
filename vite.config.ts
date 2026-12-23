import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { contentPlugin } from 'display-engine/content/vite';
import config, { DEFAULT_GAME, GAME } from './content.config.ts';

// The content plugin compiles the game's KDL at build start and, in development, sends changed content to the page.
// `@game` is that compiled content: GAME=<folder in games/> picks which. BASE_PATH is set by the Pages workflow.
export default defineConfig({
  base: process.env['BASE_PATH'] ?? '/',
  build: { target: 'es2022', chunkSizeWarningLimit: 4096 },
  resolve: { alias: { '@game': fileURLToPath(new URL(`${GAME === DEFAULT_GAME ? 'src/gen' : `src/gen/.${GAME}`}/content.gen.ts`, import.meta.url)) } },
  plugins: [contentPlugin(config)],
});
