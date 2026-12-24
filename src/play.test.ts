// The whole game played in Node, with the commands the page sends. If one of these breaks, a player would be stuck.
import { describe, expect, it } from 'vitest';
import { checkReplay } from './testing.ts';
import { headless } from './headless.ts';
import { Bot } from './bot.ts';
import { alone, thorough } from './routes.ts';
import { Atlas, Field, Fight, Story } from './sim/state.ts';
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

describe('open country', () => {
  const content = loadGame('wayfarer');
  it('can be crossed by road, and fills in the small map', () => {
    const b = new Bot(headless(content)); b.settle();
    b.go('post').choose("We'll keep").go('out');
    const f = b.world.resource(Field), seen = (): number => [...b.world.resource(Atlas).maps[0]!.seen].filter((c) => c === '1').length;
    expect(f.map).toBe('vale');
    const first = seen();
    expect(first).toBeGreaterThan(20);
    b.go('highcairn');
    expect(f.map).toBe('highcairn');
    expect(seen()).toBeGreaterThan(first * 3);
    b.go('warden');
    expect(b.world.resource(Story).ending).toBe('delivered');
  });
  it('meets things off the road and never on it, with quiet steps between, and pays for them', () => {
    const sim = headless(content), b = new Bot(sim); b.settle();
    b.go('out');
    const f = b.world.resource(Field), s = b.world.resource(Story), fight = b.world.resource(Fight), gold = s.gold, met: string[] = [];
    // Up and down among the pines.
    Object.assign(f, { x: 5, y: 16, fromX: 5, fromY: 16, since: -999, calm: 0 });
    let steps = f.steps;
    for (let i = 0; i < 400 && met.length < 6; i++) {
      b.walk({ x: 5, y: f.y === 16 ? 17 : 16 });
      if (b.battles.length > met.length) { met.push(b.battles.at(-1)!.id); expect(f.steps - steps).toBeGreaterThan(7); steps = f.steps; for (const m of s.party) m.hp = 20; }
    }
    expect(new Set(met)).toEqual(new Set(['wolves', 'slimes']));
    expect(s.gold).toBeGreaterThan(gold);
    expect([fight.id, f.map]).toEqual(['', 'vale']);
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
