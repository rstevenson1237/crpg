// The game with no page: the same rules the page runs, for tests, tools and replays.

import { createSim, type HeadlessGame, type Sim } from 'display-engine/core';
import { loadLevel, type CompiledContent, type Content } from 'display-engine/content';
import { scenePlugin } from 'display-engine/scene';
import { game } from './sim/game.ts';

export const SEED = 9;

export const newSim = (content: Content | CompiledContent, seed = SEED): Sim => createSim({ content: content as CompiledContent, plugins: [scenePlugin, game], seed, tickRate: 60 });

/** A new game, just begun. */
export function headless(content: Content | CompiledContent, seed = SEED): Sim {
  const sim = newSim(content, seed);
  loadLevel(sim.world, 'stage');
  sim.tick(1);
  return sim;
}

export const headlessGame = (id: string, content: Content | CompiledContent): HeadlessGame => ({ id, seed: SEED, create: async () => newSim(content) });
