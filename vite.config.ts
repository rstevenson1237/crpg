import { fileURLToPath } from 'node:url';
import { mkdirSync } from 'node:fs';
import { defineConfig } from 'vite';
import { contentPlugin } from 'display-engine/content/vite';
import { planPlugin } from './tools/plan-page.ts';
import config, { DEFAULT_GAME, GAME } from './content.config.ts';

const generated = fileURLToPath(new URL(GAME === DEFAULT_GAME ? 'src/gen' : `src/gen/.${GAME}`, import.meta.url));
mkdirSync(generated, { recursive: true });

// The content plugin compiles the game's KDL at build start and, in development, sends changed content to the page.
// `/plan/` shows the game's plan, in development only. `@game` is that compiled content: GAME=<folder in games/> picks which. BASE_PATH is set by the Pages workflow.
export default defineConfig({
  base: process.env['BASE_PATH'] ?? '/',
  build: { target: 'es2022', chunkSizeWarningLimit: 4096 },
  resolve: { alias: { '@game': `${generated}/content.gen.ts` } },
  plugins: [contentPlugin(config), planPlugin()],
});
