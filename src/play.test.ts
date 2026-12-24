// The whole game played in Node, with the commands the page sends. If one of these breaks, a player would be stuck.
import { describe, expect, it } from 'vitest';
import { checkReplay } from './testing.ts';
import { headless } from './headless.ts';
import { Bot } from './bot.ts';
import { alone, thorough } from './routes.ts';
import { dayOf, goToTime, hourOf, passTime, turnWeather } from './sim/clock.ts';
import { thingsHere } from './sim/field.ts';
import { gridOf } from './sim/map.ts';
import { type World } from 'display-engine/core';
import { abilitiesOf, abilityOf, addStanding, arrive, carried, carry, holds, lessonBar, memberOf, nextPractice, practise, rankOf, standingOf, statsOf, wares, worth } from './sim/story.ts';
import { retryFight, startFight } from './sim/fight.ts';
import { Act, Atlas, Clock, Equip, Field, Fight, Story, UseItem, type Member } from './sim/state.ts';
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

describe('the hours', () => {
  const content = loadGame('wayfarer');
  const start = () => { const sim = headless(content), b = new Bot(sim); b.settle(); return { sim, b, w: sim.world, clock: sim.world.resource(Clock), f: sim.world.resource(Field) }; };
  it('time passes with steps, faster in open country, and goes on to a time asked for', () => {
    const { b, w, clock, f } = start();
    expect(clock.minutes).toBe(15 * 60);
    b.go('out');
    const before = clock.minutes, steps = f.steps;
    b.walk({ x: f.x + 4, y: f.y });
    expect(clock.minutes - before).toBe((f.steps - steps) * 10);
    goToTime(w, '07:00');
    expect([dayOf(w), hourOf(w), holds(w, 'time:day'), holds(w, 'hour<7'), holds(w, 'day>=2')]).toEqual([2, 7, true, false, true]);
    goToTime(w, '07:00');
    expect(dayOf(w)).toBe(3);
    passTime(w, 14 * 60);
    expect([holds(w, 'time:night'), holds(w, 'time:day')]).toEqual([true, false]);
  });
  it('people walk to where the hour wants them, and back', () => {
    const { sim, clock, f } = start(), nan = f.things.find((t) => t.id === 'post')!, home = [nan.x, nan.y];
    clock.minutes = 18 * 60; sim.tick(6);
    // A step at a time, and not all at once.
    expect(Math.abs(nan.x - home[0]!) + Math.abs(nan.y - home[1]!)).toBeLessThanOrEqual(1);
    sim.tick(200);
    expect([nan.x, nan.y, nan.facing]).toEqual([7, 4, 'down']);
    clock.minutes = 32 * 60; sim.tick(200);
    expect([nan.x, nan.y]).toEqual(home);
  });
  it('the weather changes, and only to what the map allows', () => {
    const { b, w, clock } = start();
    b.go('out');
    const seen = new Set<string>();
    for (let i = 0; i < 80; i++) { passTime(w, 400); turnWeather(w, (when) => holds(w, when)); seen.add(clock.weather); if (clock.weather === 'fog') expect(holds(w, 'time:dawn|time:night')).toBe(true); }
    expect([...seen].sort()).toEqual(['clear', 'fog', 'overcast', 'rain', 'storm']);
  });
  it('stands still in a game with no clock', () => {
    const sim = headless(loadGame('ninth-bell')), b = new Bot(sim); b.settle();
    b.walk({ x: sim.world.resource(Field).x, y: sim.world.resource(Field).y - 2 });
    expect([sim.world.resource(Clock).minutes, holds(sim.world, 'time:day')]).toEqual([0, true]);
  });
});

describe('factions', () => {
  const content = loadGame('wayfarer');
  it('standing moves within 0 and 100, rivals move the other way, and conditions read it', () => {
    const w = headless(content).world, s = w.resource(Story);
    expect([standingOf(w, 'riders'), holds(w, 'standing:riders>=50'), s.standing.length]).toEqual([50, true, 0]);
    addStanding(w, 'riders', 20);
    expect([standingOf(w, 'riders'), standingOf(w, 'wardens'), rankOf(content, 'riders', 70)]).toEqual([70, 40, 'A help']);
    addStanding(w, 'riders', 500);
    expect([standingOf(w, 'riders'), standingOf(w, 'wardens')]).toEqual([100, 0]);
    expect(holds(w, 'standing:wardens>=1')).toBe(false);
  });
  it('a gift is remembered: better prices, and something kept for friends', () => {
    const b = new Bot(headless(content)), w = b.world; b.settle();
    b.go('post').choose("We'll keep");
    const price = (item: string) => wares(w, 'post-house').find((x) => x.item === item)?.price;
    addStanding(w, 'riders', -50); expect(price('bread')).toBe(4);
    addStanding(w, 'riders', 50); expect([price('bread'), price('rider-badge')]).toEqual([3, undefined]);
    carry(w, 'pelt', 2);
    b.go('post').choose('We brought you').bye();
    expect([carried(w, 'pelt'), standingOf(w, 'riders')]).toEqual([0, 65]);
    expect(price('rider-badge')).toBe(9);
    expect(price('bread')!).toBeGreaterThan(worth(w, 'post-house', 'bread'));
  });
});

describe('secrets, traps and locks', () => {
  const content = loadGame('wayfarer');
  const inside = (alone = false) => {
    const b = new Bot(headless(content)), w = b.world, s = w.resource(Story), f = w.resource(Field); b.settle();
    if (alone) { s.party.pop(); f.trail.pop(); }
    arrive(w, 'barrow', 'in'); b.settle();
    const at = (id: string) => gridOf(content, 'barrow').spots.get(id)![0]!, shown = (id: string) => thingsHere(w).some((p) => p.id === id);
    return { b, w, s, f, at, shown };
  };
  it('a ranger notices the trap, and makes it safe', () => {
    const { b, w, s, f, at, shown } = inside(), hp = s.party.map((m) => m.hp);
    expect(shown('spikes')).toBe(true);
    b.walk({ x: at('spikes').x, y: at('spikes').y + 1 });
    b.sim.send(Act, {}); b.sim.tick(1); b.settle();
    expect([holds(w, 'done:barrow/spikes'), shown('spikes'), memberOf(w, 'brae')!.bond]).toEqual([true, false, 1]);
    b.walk({ x: at('spikes').x, y: at('spikes').y - 1 });
    expect(s.party.map((m) => m.hp)).toEqual(hp);
    expect(f.y).toBe(at('spikes').y - 1);
  });
  it('without one it goes off, shows itself, and cannot be made safe', () => {
    const { b, w, s, at, shown } = inside(true), hp = s.party[0]!.hp;
    expect(shown('spikes')).toBe(false);
    b.walk({ x: at('spikes').x, y: at('spikes').y - 1 });
    expect([s.party[0]!.hp, shown('spikes')]).toEqual([hp - 8, true]);
    b.walk({ x: at('spikes').x, y: at('spikes').y - 1 });
    b.walk({ x: at('spikes').x, y: at('spikes').y - 2 }); b.walk({ x: at('spikes').x, y: at('spikes').y - 1 });
    b.sim.send(Act, {}); b.sim.tick(1); b.settle();
    expect(s.news.at(-1)!.what).toBe('trap');
    expect(holds(w, 'done:barrow/spikes')).toBe(false);
  });
  it('searching finds what is close and takes time; a key opens the chest for nothing', () => {
    const { b, w, s, at, shown } = inside(), clock = w.resource(Clock), before = clock.minutes;
    b.search();
    expect([shown('niche'), clock.minutes - before, s.news.at(-1)!.what]).toEqual([false, 10, 'nothing']);
    b.go('spikes'); b.walk({ x: at('niche').x - 1, y: at('niche').y }).search();
    expect(shown('niche')).toBe(true);
    b.go('niche');
    const hp = memberOf(w, 'rowan')!.hp;
    b.go('chest');
    expect([carried(w, 'pelt'), memberOf(w, 'rowan')!.hp, holds(w, 'open:barrow/chest')]).toEqual([2, hp, true]);
  });
  it('a chest can be forced, once, and it costs', () => {
    const { b, w } = inside(); b.go('spikes');
    const hp = memberOf(w, 'rowan')!.hp;
    b.go('chest');
    expect([carried(w, 'pelt'), memberOf(w, 'rowan')!.hp]).toEqual([2, hp - 5]);
    expect(b.heard.at(-1)).toContain('splinter');
  });
});

describe('growth', () => {
  const content = loadGame('wayfarer');
  const begin = () => { const b = new Bot(headless(content)), w = b.world, s = w.resource(Story); b.settle(); s.gold = 20; return { b, w, s, rowan: memberOf(w, 'rowan')!, brae: memberOf(w, 'brae')! }; };
  const barred = (w: World, lesson: string, who: string) => lessonBar(w, 'corrie', lesson, memberOf(w, who)!);

  it('a mentor teaches each lesson once, to the right class, for gold and time', () => {
    const { b, w, s, rowan, brae } = begin(), before = w.resource(Clock).minutes;
    b.go('corrie').choose('Show us');
    expect(b.mode).toBe('lessons');
    expect([barred(w, 'bash', 'rowan'), barred(w, 'bash', 'brae'), barred(w, 'stance', 'rowan')]).toEqual(['', 'class', 'when']);
    b.train('bash', 'brae').train('stance', 'rowan').train('nonsense', 'rowan').train('bash', 'nobody');
    expect([s.gold, rowan.lessons, brae.lessons]).toEqual([20, [], []]);
    b.train('bash', 'rowan').train('bash', 'rowan');
    expect([s.gold, rowan.learned, w.resource(Clock).minutes - before >= 60]).toEqual([16, ['bash'], true]);
    expect([barred(w, 'bash', 'rowan'), holds(w, 'taught:corrie/bash'), holds(w, 'knows:bash'), holds(w, 'knows:far-shot')]).toEqual(['known', true, true, false]);
    s.gold = 3; expect(barred(w, 'far-shot', 'brae')).toBe('gold');
    b.leaveShop();
    expect(b.mode).toBe('talk');
  });
  it('some lessons wait for a reputation, and one with steps plays them', () => {
    const { b, w, rowan } = begin(), guard = () => statsOf(content, 'rowan', rowan).guard, was = guard();
    addStanding(w, 'riders', 10);
    b.go('corrie').choose('Show us').train('stance', 'rowan');
    expect([guard() - was, b.heard.at(-2), b.mode]).toEqual([1, 'corrie: There. Now they\'ll have to mean it.', 'talk']);
  });
  it('an item can lend an ability while it is worn, and leave something for good', () => {
    const { b, w, s, rowan } = begin(), knows = () => abilitiesOf(content, 'rowan', rowan).includes('horn'), use = (item: string) => { b.sim.send(UseItem, { item, member: 'rowan' }); b.sim.tick(1); };
    carry(w, 'rider-badge', 1); carry(w, 'pelt', 1); carry(w, 'old-manual', 1);
    b.sim.send(Equip, { item: 'rider-badge', member: 'rowan' }); b.sim.tick(1); expect(knows()).toBe(true);
    b.sim.send(Equip, { item: 'pelt', member: 'rowan' }); b.sim.tick(1); expect(knows()).toBe(false);
    const before = statsOf(content, 'rowan', rowan);
    use('old-manual'); use('old-manual');
    const after = statsOf(content, 'rowan', rowan);
    expect([after.might - before.might, after.hp - before.hp, rowan.hp, carried(w, 'old-manual')]).toEqual([1, -2, after.hp, 1]);
    expect(s.news.filter((n) => n.what === 'grow').map((n) => n.id)).toEqual(['rowan/hp', 'rowan/might']);
  });
  it('practice makes an ability better, for the one who practised', () => {
    const { w, rowan, brae } = begin(), power = (m: Member) => abilityOf(content, 'slash', m).power, base = power(brae);
    for (let i = 0; i < 7; i++) practise(w, rowan, 'slash');
    expect([power(rowan), nextPractice(content, rowan, 'slash')]).toEqual([base, 8]);
    practise(w, rowan, 'slash');
    expect([power(rowan), power(brae), nextPractice(content, rowan, 'slash')]).toEqual([base + 1, base, 20]);
    for (let i = 0; i < 12; i++) practise(w, rowan, 'slash');
    expect([power(rowan), rowan.learned, nextPractice(content, rowan, 'slash')]).toEqual([base + 2, ['wide-slash'], 0]);
    practise(w, rowan, 'second-wind');
    expect(rowan.used.map((x) => x.ability)).toEqual(['slash']);
  });
  it('a battle counts as practice once it is over, and not when it is tried again', () => {
    const { b, w, s } = begin(), f = w.resource(Fight), used = () => s.party.reduce((n, m) => n + m.used.reduce((k, x) => k + x.n, 0), 0);
    startFight(w, 'wolves'); b.fightOnce();
    const done = f.practised.filter((p) => ['slash', 'shot'].includes(p.ability)).length;
    expect([done > 0, used()]).toEqual([true, 0]);
    f.phase = 'lost';
    retryFight(w); expect([used(), f.practised.length]).toEqual([0, 0]);
    b.fightOnce();
    expect(f.phase).toBe('won');
    const again = f.practised.filter((p) => ['slash', 'shot'].includes(p.ability)).length;
    b.settle();
    expect(used()).toBe(again);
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
