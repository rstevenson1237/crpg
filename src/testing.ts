// Helpers for the tests.
import { type Content } from 'display-engine/content';
import { loadLevel } from 'display-engine/content';
import { type Sim } from 'display-engine/core';
import { newSim } from './headless.ts';

/** Plays a recording again, from the start or from a save, and gives the hash of the state it ends in. */
export function checkReplay(content: Content, records: ReturnType<Sim['recording']>, until: number, save?: ReturnType<Sim['snapshot']>): string {
  const sim = newSim(content);
  if (save === undefined) loadLevel(sim.world, 'stage'); else sim.restore(JSON.parse(JSON.stringify(save)) as typeof save);
  const from = sim.world.tick;
  // A command is stamped with the tick about to run, so one stamped with this tick is still to come.
  sim.replay(records.filter((r) => (r as unknown as [number])[0] >= from));
  sim.tick(until - from);
  return sim.hash();
}
