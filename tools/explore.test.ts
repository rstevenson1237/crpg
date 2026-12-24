// The player with no plan, on games as they are and on games broken in ways that only playing shows.
import { describe, expect, it } from 'vitest';
import { loadContent, type Content } from 'display-engine/content';
import { GAMES } from '../content.config.ts';
import { explore, play } from './explore.ts';
import { loadGame } from './load.ts';
import { lintStory } from './story.ts';

function changed(id: string, edit: (records: any) => void): Content {
  const data = structuredClone(loadGame(id).data) as any;
  edit(data.kinds);
  return loadContent(data);
}
const step = (verb: string, a: string, more = {}): any => ({ verb, a, b: '', n: 1, when: '', ...more });
const hello = (r: any): any => r.talk.miller.nodes.find((n: any) => n.id === 'hello');

describe('a play with no plan', () => {
  for (const id of GAMES) it(`gets to an ending in ${id}`, () => { expect(explore(loadGame(id), 2).plays.map((p) => p.how)).toEqual(['ending', 'ending']); }, 60_000);
  it('is the same each time for one seed', () => { expect(play(loadGame('wayfarer'), 5).did).toEqual(play(loadGame('wayfarer'), 5).did); });

  // The story checker passes both of these: each thing can happen, only not in every order, or not together.
  it('finds a choice that shuts off the way on', () => {
    const game = changed('starter', (r) => { hello(r).choices[0].steps = [step('set', 'refused')]; for (const t of r.map.meadow.things) if (t.id === 'pond') t.when = '!refused'; });
    expect(lintStory(game)).toEqual([]);
    const { plays } = explore(game, 8), stuck = plays.filter((p) => p.how === 'stuck');
    expect(stuck.length).toBeGreaterThan(0);
    expect(plays.some((p) => p.how === 'ending')).toBe(true);
    expect(stuck[0]!.news).toContain('"I\'ll see to it."');
  });
  it('finds an ending that waits for two things that are never so at once', () => {
    const game = changed('starter', (r) => {
      hello(r).steps.push(step('set', 'wheel-stopped'));
      r.battle.pond.win = 'dry';
      r.scene.dry = { ...r.scene.opening, steps: [step('clear', 'wheel-stopped'), step('set', 'wheel-dry')] };
      for (const s of r.talk.miller.nodes.find((n: any) => n.id === 'thanks').steps) if (s.verb === 'ending') s.when = 'wheel-stopped wheel-dry';
    });
    expect(lintStory(game)).toEqual([]);
    const { plays, unseen } = explore(game, 4);
    expect(new Set(plays.map((p) => p.how))).toEqual(new Set(['stuck']));
    expect(unseen).toContain('ending:turning');
  });
});
