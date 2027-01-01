// What the content tools need: the folders in layer order, and every plugin whose records the content may name.
// A game is a folder in games/. GAME=<folder> picks another one: GAME=starter npm run dev.
import { existsSync, readdirSync } from 'node:fs';
import { AUDIO_CONTENT, defineContentConfig, ENGINE_CONTENT, type ContentConfig } from 'display-engine/content/node';
import { audioContent } from 'display-engine/audio';
import { scenePlugin } from 'display-engine/scene';
import { inputContent } from 'display-engine/input';
import { uiContent } from 'display-engine/ui';
import { game } from './src/sim/game.ts';

export const DEFAULT_GAME = 'hollow-king';
export const GAMES = readdirSync(new URL('./games', import.meta.url)).sort();

/** The set-up of one game: the shared content, then the game's own, which wins. */
export function configFor(id: string): ContentConfig {
  if (!existsSync(new URL(`./games/${id}/campaign.kdl`, import.meta.url))) {
    throw new Error(`games/${id}/campaign.kdl does not exist. The games here are: ${GAMES.join(', ')}`);
  }
  return {
    // The same for every game, because they share one content-reference.md.
    title: 'crpg',
    layers: [ENGINE_CONTENT, AUDIO_CONTENT, 'content', `games/${id}`],
    plugins: [scenePlugin, inputContent, audioContent, uiContent, game],
    out: id === DEFAULT_GAME ? 'src/gen' : `src/gen/.${id}`,
  };
}

export const GAME = process.env['GAME'] || DEFAULT_GAME;
export default defineContentConfig(configFor(GAME));
