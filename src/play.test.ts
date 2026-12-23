// The whole game played in Node, with the commands the page sends. If one of these breaks, a player would be stuck.
import { describe, expect, it } from 'vitest';
import { checkReplay } from './testing.ts';
import { headless } from './headless.ts';
import { Bot } from './bot.ts';
import { alone, thorough } from './routes.ts';
import { Fight, Story } from './sim/state.ts';
import { loadGame } from '../tools/load.ts';

const content = loadGame('ninth-bell');

describe('The Ninth Bell', () => {
  it('can be finished by someone who talks to everybody', () => {
    const b = thorough(new Bot(headless(content)));
    const s = b.world.resource(Story);
    expect(s.ending).toBe('named');
    expect(s.party.map((m) => m.id)).toEqual(['ines', 'pell', 'tobin', 'oda']);
    expect(b.battles.map((x) => x.id)).toContain('warden');
  });
  it('can be finished with only Pell', () => {
    const b = alone(new Bot(headless(content)));
    expect(b.world.resource(Story).ending).toBe('silenced');
    expect(b.world.resource(Story).party).toHaveLength(2);
  });
  it('plays the same twice, and from a save in the middle of a battle', () => {
    const a = headless(content);
    let save: ReturnType<typeof a.snapshot> | undefined;
    const tick = a.tick.bind(a);
    // Keeps the state from inside the second battle.
    (a as { tick(n?: number): void }).tick = (n = 1) => { for (let i = 0; i < n; i++) { tick(1); if (save === undefined && a.world.resource(Fight).rounds > 4 && a.world.tick > 3000) save = a.snapshot(); } };
    alone(new Bot(a));
    expect(save).toBeDefined();
    expect(checkReplay(content, a.recording(), a.world.tick)).toBe(a.hash());
    expect(checkReplay(content, a.recording(), a.world.tick, save)).toBe(a.hash());
  });
});

describe('the starter', () => {
  it('is a different game, with no code of its own', () => {
    const b = new Bot(headless(loadGame('starter')));
    b.settle();
    b.go('miller').choose('How many').bye();
    b.go('pond').go('miller');
    expect(b.world.resource(Story).ending).toBe('turning');
  });
});
