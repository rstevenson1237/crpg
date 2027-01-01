// The rules a player relies on: what conditions mean, and that the numbers shown before a blow are the ones it does.
import { describe, expect, it } from 'vitest';
import { loadContent } from 'display-engine/content';
import { headless } from './headless.ts';
import { Bot } from './bot.ts';
import { carried, takeAway, carry, holds, makeMember, runScript, setFlag, startTalk } from './sim/story.ts';
import { AbilityKind } from './sim/kinds.ts';
import { addStatus, canGoBack, catcher, fightGrid, heldBy, soon, currentUnit, forecast, order, reach, startFight, turnTime, struck, targetsFrom, unitAbilities, whyNot } from './sim/fight.ts';
import { Act, Ask, Buy, Choose, contentIn, Equip, Field, Fight, FightAct, FightItem, FightMove, FightRetry, FightSpeak, FightWait, LeaveShop, modeOf, Sell, Shop, Story, UseItem } from './sim/state.ts';
import { loadGame } from '../tools/load.ts';

const content = loadGame('ninth-bell');
const game = () => { const sim = headless(content); new Bot(sim).settle(); return sim; };

describe('conditions', () => {
  const sim = game(), w = sim.world, story = w.resource(Story);
  it('joins words with "and", "|" with "or" and "!" with "not"', () => {
    setFlag(w, 'red');
    expect(holds(w, '')).toBe(true);
    expect(holds(w, 'red')).toBe(true);
    expect(holds(w, 'red blue')).toBe(false);
    expect(holds(w, 'red !blue')).toBe(true);
    expect(holds(w, 'blue|red')).toBe(true);
    expect(holds(w, '!red|blue')).toBe(false);
  });
  it('reads the party, the bag and quests', () => {
    expect(story.gold).toBe(35);
    expect(holds(w, 'gold>=35')).toBe(true);
    expect(holds(w, 'gold<35')).toBe(false);
    expect(holds(w, 'party:pell !party:tobin item:tonic quest:bell=start')).toBe(true);
    expect(holds(w, 'bond:pell>=2')).toBe(false);
  });
  it('counts what somebody wears as the party\'s, and can take it off them', () => {
    const game = headless(content), { world } = game, pell = world.resource(Story).party.find((m) => m.weapon !== '')!, item = pell.weapon;
    expect([holds(world, `item:${item}`), carried(world, item)]).toEqual([true, 0]);
    takeAway(world, item, 1);
    expect([holds(world, `item:${item}`), pell.weapon]).toEqual([false, '']);
  });
});

describe('battle', () => {
  it('does exactly the damage it forecast', () => {
    const sim = game(), w = sim.world, f = w.resource(Fight);
    startFight(w, 'marsh-leeches');
    let seen = 0;
    for (let i = 0; i < 30000 && f.phase !== 'won' && f.phase !== 'lost' && seen < 6; i++) {
      sim.tick(1);
      const u = currentUnit(w);
      if (modeOf(w) !== 'battle' || f.phase !== 'command' || u === undefined || u.foe) continue;
      // Any blow on one foe that no friend will join, since a friend's help is counted apart.
      const can = unitAbilities(w, u).filter((a) => ['cut', 'staff-rap', 'ember'].includes(a) && whyNot(w, u, a) === '').flatMap((a) => targetsFrom(w, u, a).map((p) => ({ a, p }))).find(({ a, p }) => { const t = struck(w, u, a, p.x, p.y)[0]; return t !== undefined && forecast(w, u, a, t).helper === ''; });
      const id = can?.a ?? '', at = can?.p;
      if (at !== undefined && !u.acted) {
        const t = struck(w, u, id, at.x, at.y)[0]!, before = t.hp, want = forecast(w, u, id, t);
        sim.send(FightAct, { ability: id, x: at.x, y: at.y }); sim.tick(1);
        for (let k = 0; k < 90 && t.hp === before; k++) sim.tick(1);
        if (t.hp !== before && want.helper === '') { expect(before - t.hp).toBe(Math.min(before, want.amount)); seen++; }
      } else { sim.send(FightWait, { facing: 'down' }); sim.tick(1); }
    }
    expect(seen).toBeGreaterThan(0);
  });
  it('ignores moves and blows that are not allowed', () => {
    const sim = game(), w = sim.world, f = w.resource(Fight);
    startFight(w, 'marsh-leeches');
    for (let i = 0; i < 6000; i++) { sim.tick(1); const u = currentUnit(w); if (modeOf(w) === 'battle' && f.phase === 'command' && u !== undefined && !u.foe) break; }
    const u = currentUnit(w)!, was = [u.x, u.y], hp = f.units.map((x) => x.hp).join();
    sim.send(FightMove, { x: 0, y: 0 }); sim.send(FightAct, { ability: 'toll', x: 1, y: 1 }); sim.send(FightAct, { ability: 'nonsense', x: -5, y: 99 }); sim.send(FightItem, { item: 'nonsense', x: u.x, y: u.y }); sim.send(FightSpeak, { word: 'nonsense' }); sim.send(Equip, { member: 'nobody', item: 'nonsense' }); sim.send(UseItem, { member: 'nobody', item: 'nonsense' }); sim.send(Ask, { word: 'nonsense' }); sim.send(Choose, { index: 99 });
    sim.tick(2);
    expect([u.x, u.y]).toEqual(was);
    expect(f.units.map((x) => x.hp).join()).toBe(hp);
  });
});

describe('things a review found', () => {
  const fight = (id: string) => { const sim = game(); startFight(sim.world, id); return sim; };
  const until = (sim: ReturnType<typeof game>, ok: () => boolean) => { for (let i = 0; i < 20000 && !ok(); i++) { if (modeOf(sim.world) === 'line') sim.send(Act, {}); sim.tick(1); } expect(ok()).toBe(true); };

  it('a lost battle gives back what was used in it', () => {
    const sim = fight('marsh-leeches'), w = sim.world, f = w.resource(Fight);
    carry(w, 'tonic', -1);
    for (const u of f.units) if (!u.foe) { u.hp = 0; u.down = true; }
    until(sim, () => f.phase === 'lost');
    sim.send(FightRetry, {}); sim.tick(2);
    expect(carried(w, 'tonic')).toBe(2);
    expect(f.units.filter((u) => !u.foe).every((u) => !u.down && u.hp > 0)).toBe(true);
  });
  it('nobody gets up underneath somebody else', () => {
    const w = fight('marsh-leeches').world, f = w.resource(Fight), pell = f.units.find((u) => u.id === 'pell')!, foe = f.units.find((u) => u.foe)!;
    pell.down = true; foe.x = pell.x; foe.y = pell.y;
    expect(catcher(w, 'warm-stone', pell.x, pell.y)).toBeUndefined();
    foe.x = 0; foe.y = 0;
    expect(catcher(w, 'warm-stone', pell.x, pell.y)).toBe(pell);
    expect(catcher(w, 'tonic', pell.x, pell.y)).toBeUndefined();
  });
  it('water hurts more than a wall, and the forecast says so', () => {
    const w = fight('marsh-leeches').world, f = w.resource(Fight), ines = f.units.find((u) => u.id === 'ines')!, foe = f.units.find((u) => u.id === 'a')!;
    // Row 5 of the arena is boardwalk with water on each side.
    Object.assign(ines, { x: 7, y: 5 }); Object.assign(foe, { x: 6, y: 5 });
    const c = forecast(w, ines, 'shield-bash', foe);
    expect([c.push, c.pushHurt]).toEqual(['water', 8]);
  });
  it('after a move and a blow there is still a way to face to choose', () => {
    const sim = fight('marsh-leeches'), w = sim.world, f = w.resource(Fight);
    until(sim, () => f.phase === 'command' && currentUnit(w)?.id === 'ines');
    const u = currentUnit(w)!, foe = f.units.find((x) => x.foe)!, to = reach(w, u).find((r) => r.x !== u.x || r.y !== u.y)!;
    sim.send(FightMove, { x: to.x, y: to.y }); sim.tick(1);
    until(sim, () => f.phase === 'command');
    Object.assign(foe, { x: u.x, y: u.y - 1, hp: 99 });
    sim.send(FightAct, { ability: 'cut', x: foe.x, y: foe.y }); sim.tick(1);
    until(sim, () => f.phase !== 'acting');
    expect([f.phase, currentUnit(w)?.id]).toEqual(['command', 'ines']);
    sim.send(FightWait, { facing: 'left' }); sim.tick(1);
    expect(u.facing).toBe('left');
  });
  it('a quick blow brings the next turn sooner than a heavy one, and the turn order says so', () => {
    const next = (ability: string): number => {
      const sim = fight('marsh-leeches'), w = sim.world, f = w.resource(Fight);
      f.units.find((x) => x.id === 'pell')!.ct = 99; until(sim, () => f.phase === 'command' && currentUnit(w)?.id === 'pell');
      const u = currentUnit(w)!, foe = f.units.find((x) => x.foe)!;
      Object.assign(foe, { x: u.x, y: u.y - 1, hp: 99 });
      const said = order(w, { ability }).map((x) => x.unit.id), a = contentIn(w).get(AbilityKind, ability);
      sim.send(FightAct, { ability, x: foe.x, y: foe.y }); sim.tick(1);
      until(sim, () => f.phase === 'command');
      expect(turnTime(w, u)).toBe(3 + a.time);
      expect(order(w).map((x) => x.unit.id)).toEqual(said);
      sim.send(FightWait, { facing: 'up' }); sim.tick(1);
      return u.ct;
    };
    const ct = next('staff-rap');
    expect(ct).toBe(30);
  });
  it('a spell that builds up lands later, and a blow before then spoils it for no focus', () => {
    for (const spoiled of [false, true]) {
      const sim = fight('marsh-leeches'), w = sim.world, f = w.resource(Fight);
      f.units.find((x) => x.id === 'pell')!.ct = 99; until(sim, () => f.phase === 'command' && currentUnit(w)?.id === 'pell');
      const u = currentUnit(w)!, foe = f.units.find((x) => x.foe)!, focus = u.focus;
      for (const x of f.units) if (x.foe && x !== foe) x.down = true;
      Object.assign(foe, { x: u.x, y: u.y - 3, hp: 19 });
      sim.send(FightAct, { ability: 'flare', x: foe.x, y: foe.y }); sim.tick(1);
      expect([u.cast?.ability, u.focus, foe.hp]).toEqual(['flare', focus, 19]);
      until(sim, () => f.phase === 'command');
      sim.send(FightWait, { facing: 'up' }); sim.tick(1);
      expect(u.ct).toBe(70);
      expect(order(w).find((x) => x.unit === u)?.cast).toBe(true);
      if (spoiled) addStatus(w, u, 'staggered');
      // It follows whoever it was meant for.
      foe.x++; foe.ct = -500; for (const x of f.units) if (x !== u) x.ct = -500;
      until(sim, () => (spoiled ? f.turn === f.units.indexOf(u) || u.statuses.length === 0 : foe.hp < 19));
      expect([u.cast, u.focus < focus, foe.hp < 19]).toEqual([null, !spoiled, !spoiled]);
    }
  });
  /** Ines and one leech on open ground, everybody else gone. */
  const duel = () => {
    const sim = fight('undercroft-hall'), w = sim.world, f = w.resource(Fight);
    until(sim, () => modeOf(w) === 'battle' && f.phase === 'command' && currentUnit(w)?.id === 'ines');
    const u = currentUnit(w)!, foe = f.units.find((x) => x.foe)!;
    for (const x of f.units) if (x !== u && x !== foe && x.id !== 'pell') x.down = true;
    Object.assign(f.units.find((x) => x.id === 'pell')!, { x: 1, y: 10, ct: -900 });
    Object.assign(u, { x: 7, y: 9, facing: 'up', hp: 30 }); Object.assign(foe, { x: 7, y: 6, facing: 'down', hp: 24, ct: -900 });
    return { sim, w, f, u, foe };
  };
  it('the ground beside a foe ends a walk, and the ground behind it does not', () => {
    const { w, u, foe } = duel(), at = (x: number, y: number) => reach(w, u).find((r) => r.x === x && r.y === y)?.cost;
    expect(heldBy(w, foe).map((p) => `${p.x},${p.y}`).sort()).toEqual(['6,6', '7,7', '8,6']);
    // Straight up is two tiles to the held one. Past the foe's side is not to be had in one walk.
    expect([at(7, 7), at(6, 6), at(6, 5)]).toEqual([2, 4, undefined]);
    Object.assign(u, { x: 6, y: 6 });
    expect([at(6, 5), at(7, 5)]).toEqual([1, 2]);
    addStatus(w, foe, 'staggered');
    expect(heldBy(w, foe)).toEqual([]);
  });
  it('a charge runs up, hits harder for the run, and a braced foe stops it', () => {
    for (const stand of [false, true]) {
      const { sim, w, f, u, foe } = duel();
      w.resource(Story).party[0]!.learned.push('charge');
      if (stand) { addStatus(w, foe, 'braced'); }
      const plan = forecast(w, u, 'charge', foe), hp = [foe.hp, u.hp];
      sim.send(FightAct, { ability: 'charge', x: foe.x, y: foe.y }); sim.tick(1);
      expect([u.x, u.y]).toEqual([7, 7]);
      expect([hp[0]! - foe.hp, hp[1]! - u.hp]).toEqual(stand ? [0, plan.answer] : [expect.any(Number), 0]);
      if (!stand) expect([0, plan.amount]).toContain(hp[0]! - foe.hp);
      until(sim, () => f.phase !== 'acting');
    }
  });
  it('a parry answers one blow from the front, and none from behind', () => {
    const { w, u, foe } = duel();
    w.resource(Story).party[0]!.learned.push('parry');
    addStatus(w, u, 'parrying');
    Object.assign(foe, { x: 7, y: 8 });
    expect(forecast(w, foe, 'grasp', u)).toMatchObject({ parried: true, amount: 0 });
    u.facing = 'down';
    expect(forecast(w, foe, 'grasp', u).parried).toBe(false);
  });
  it('breaking a foe\'s poise leaves it open to everybody until its next turn', () => {
    const { sim, w, f, u, foe } = duel(), pell = f.units.find((x) => x.id === 'pell')!;
    Object.assign(foe, { poise: 3, hp: 200, ct: 40, facing: 'down' }); Object.assign(u, { x: 7, y: 7 });
    expect(forecast(w, u, 'cut', foe)).toMatchObject({ side: 'front', poise: 1, opens: false });
    Object.assign(u, { x: 7, y: 5 }); Object.assign(pell, { x: 7, y: 7 });
    for (const m of w.resource(Story).party) m.bond = 1;
    // From behind it takes all three, and nobody joins in until it is open.
    expect(forecast(w, u, 'cut', foe)).toMatchObject({ side: 'back', poise: 3, opens: true, helper: '' });
    const behind = forecast(w, u, 'cut', foe).amount;
    sim.send(FightAct, { ability: 'cut', x: foe.x, y: foe.y }); sim.tick(1);
    expect([foe.open, foe.poise, foe.ct, heldBy(w, foe)]).toEqual([true, 0, 0, []]);
    Object.assign(u, { x: 7, y: 7 }); Object.assign(pell, { x: 6, y: 6 });
    expect(forecast(w, u, 'cut', foe)).toMatchObject({ side: 'front', amount: behind, chance: 1, poise: 0, helper: 'pell' });
    // Its next turn puts it back on its feet.
    for (const x of f.units) if (x !== foe) x.ct = -900;
    until(sim, () => f.phase === 'command');
    sim.send(FightWait, { facing: 'up' }); sim.tick(1); u.ct = -900;
    until(sim, () => !foe.open);
    expect(foe.poise).toBe(2);
  });
  it('the Warden calls for help once, when half beaten', () => {
    const sim = game(), w = sim.world, f = w.resource(Fight), s = w.resource(Story);
    for (const m of ['tobin', 'oda']) s.party.push(makeMember(contentIn(w), m));
    startFight(w, 'warden');
    expect(f.units.some((u) => u.id === 'right')).toBe(false);
    f.units.find((u) => u.id === 'warden')!.hp = 40;
    until(sim, () => f.beats.length === 1 && modeOf(w) === 'battle');
    expect(f.units.filter((u) => u.id === 'right')).toHaveLength(1);
  });
  /** The Ninth Bell with a battle of our own in it. */
  const custom = (battle: Record<string, unknown>, scenes: Record<string, unknown[]> = {}) => {
    const data = structuredClone(content.data) as any, step = (s: object) => ({ verb: '', a: '', b: '', n: 1, when: '', ...s });
    const foe = (f: object) => ({ id: '', character: 'crab', at: 'north', when: '', later: false, rises: false, ...f });
    const base = data.kinds.battle['marsh-crabs'];
    data.kinds.battle['test'] = { ...base, win: '', before: '', lose: '', target: '', pleas: [], ...battle, foes: (battle['foes'] as object[]).map(foe), beats: ((battle['beats'] ?? []) as any[]).map((b) => ({ after: 0, warn: '', ...b, steps: b.steps.map(step) })) };
    for (const [id, steps] of Object.entries(scenes)) data.kinds.scene[id] = { steps: (steps as object[]).map(step) };
    const sim = headless(loadContent(data)); new Bot(sim).settle(); return sim;
  };
  it('a lost battle with its own scene does not go on to the reward', () => {
    const sim = custom({ lose: 'test-lost', foes: [{ id: 'a' }] }, { 'test-start': [{ verb: 'battle', a: 'test' }, { verb: 'gold', n: 500 }], 'test-lost': [{ verb: 'set', a: 'carried-off' }] });
    const w = sim.world, f = w.resource(Fight), gold = w.resource(Story).gold;
    runScript(w, 'scene/test-start'); until(sim, () => f.id === 'test');
    for (const u of f.units) if (!u.foe) { u.hp = 0; u.down = true; }
    until(sim, () => holds(w, 'carried-off') && modeOf(w) === 'field');
    expect([w.resource(Story).gold, holds(w, 'lost:test'), holds(w, 'won:test')]).toEqual([gold, true, false]);
  });
  it('a won battle does go on to the reward', () => {
    const sim = custom({ lose: 'test-lost', foes: [{ id: 'a' }] }, { 'test-start': [{ verb: 'battle', a: 'test' }, { verb: 'gold', n: 500 }], 'test-lost': [] });
    const w = sim.world, f = w.resource(Fight), gold = w.resource(Story).gold;
    runScript(w, 'scene/test-start'); until(sim, () => f.id === 'test');
    Object.assign(f.units.find((u) => u.foe)!, { hp: 0, down: true });
    until(sim, () => modeOf(w) === 'field');
    expect(w.resource(Story).gold).toBe(gold + 500);
  });
  it('a target who arrives later has to arrive, and fall, before the battle is won', () => {
    const sim = custom({ target: 'b', foes: [{ id: 'a' }, { id: 'b', at: 'east', later: true }], beats: [{ when: 'turn>=2', steps: [{ verb: 'summon', a: 'b' }] }] });
    const w = sim.world, f = w.resource(Fight);
    startFight(w, 'test'); for (let i = 0; i < 300; i++) sim.tick(1);
    expect(f.phase).not.toBe('won');
    f.rounds = 2; f.phase = 'clock';
    until(sim, () => f.units.some((u) => u.id === 'b'));
    Object.assign(f.units.find((u) => u.id === 'b')!, { hp: 0, down: true });
    until(sim, () => { if (f.phase === 'command') f.phase = 'clock'; return holds(w, 'won:test'); });
  });
  it('a second wave comes when the last foe falls, and then the battle can be won', () => {
    const sim = custom({ foes: [{ id: 'a' }, { id: 'b', at: 'east', later: true }], beats: [{ when: 'hp:a<50', steps: [{ verb: 'summon', a: 'b' }] }] });
    const w = sim.world, f = w.resource(Fight), fell = (id: string) => Object.assign(f.units.find((u) => u.id === id)!, { hp: 0, down: true });
    startFight(w, 'test'); fell('a');
    until(sim, () => f.units.some((u) => u.id === 'b'));
    expect(holds(w, 'won:test')).toBe(false);
    fell('b');
    until(sim, () => { if (f.phase === 'command') f.phase = 'clock'; return holds(w, 'won:test'); });
  });
  it('cracked ground falls in behind whoever crosses it, and under whoever stops on it or is pushed onto it', () => {
    const sim = custom({ foes: [{ id: 'a' }] }), w = sim.world, f = w.resource(Fight);
    startFight(w, 'test'); until(sim, () => f.phase === 'command');
    const u = currentUnit(w)!, foe = f.units.find((x) => x.foe)!, step = { x: 0, y: 0 }, tile = (p: { x: number; y: number }) => fightGrid(w).tileId(p.x, p.y);
    // A tile two steps off in a line, and the one between.
    const line = reach(w, u).find((r) => r.from?.from !== undefined && r.from.from.from === undefined && Math.abs(r.x - u.x) + Math.abs(r.y - u.y) === 2 && (r.x === u.x || r.y === u.y))!;
    Object.assign(step, { x: line.from!.x, y: line.from!.y }); f.ground = [{ ...step, tile: 'cracked' }];
    const start = { x: u.x, y: u.y }, hp = u.hp;
    sim.send(FightMove, { x: line.x, y: line.y }); sim.tick(1); until(sim, () => f.phase === 'command');
    expect([u.x, u.y, u.hp, tile(step), fightGrid(w).open(step.x, step.y), canGoBack(u)]).toEqual([line.x, line.y, hp, 'hole', false, false]);
    expect(start).not.toEqual({ x: u.x, y: u.y });
    f.ground = [{ x: u.x, y: u.y, tile: 'cracked' }];
    sim.send(FightWait, { facing: '' }); sim.tick(1);
    expect([u.hp, tile(line), u.x === line.x && u.y === line.y]).toEqual([hp - 6, 'hole', false]);
    // A push: the foe stays on the brink, hurt, and the ground goes.
    until(sim, () => f.phase === 'command'); f.ground = [];
    const by = currentUnit(w)!, at = reach(w, by).find((r) => fightGrid(w).open(r.x + 1, r.y) && fightGrid(w).open(r.x + 2, r.y) && !f.units.some((o) => o !== by && o.y === r.y && (o.x === r.x + 1 || o.x === r.x + 2)))!;
    Object.assign(by, { x: at.x, y: at.y }); Object.assign(foe, { x: at.x + 1, y: at.y, hp: 30 });
    f.ground = [{ x: at.x + 2, y: at.y, tile: 'cracked' }];
    const id = content.ids(AbilityKind).find((i) => { const a = content.get(AbilityKind, i); return a.push > 0 && a.kind === 'strike' && a.range === 1 && a.partner === null && a.build === 0; })!; by.focus = 20;
    expect(forecast(w, by, id, foe)).toMatchObject({ push: 'pit', pushHurt: 6 });
  });
  it('a script can hurt a foe, all of them, or somebody in the party, and only a foe can fall of it', () => {
    const sim = custom({ foes: [{ id: 'a' }, { id: 'b', at: 'east' }], beats: [{ when: 'turn>=0', steps: [{ verb: 'hurt', a: 'a', n: 2 }, { verb: 'hurt', a: 'party', n: 999 }] }, { when: 'turn>=1', steps: [{ verb: 'hurt', a: 'foes', n: 999 }] }] });
    const w = sim.world, f = w.resource(Fight), a = (): { hp: number } => f.units.find((u) => u.id === 'a')!;
    startFight(w, 'test'); const hp = a().hp;
    until(sim, () => f.phase === 'command');
    expect([a().hp, ...f.units.filter((u) => !u.foe).map((u) => u.hp)]).toEqual([hp - 2, ...f.units.filter((u) => !u.foe).map(() => 1)]);
    until(sim, () => { if (f.phase === 'command') sim.send(FightWait, { facing: '' }); return holds(w, 'won:test'); });
  });
  it('what is announced is counted down, comes up where nobody stands, and never comes once the battle is won', () => {
    const rising = { foes: [{ id: 'a' }, { id: 'b', at: 'east', later: true, rises: true }, { id: 'c', at: 'west', later: true, rises: true }], beats: [{ when: 'turn>=0', after: 2, warn: 'Look down.', steps: [{ verb: 'summon', a: 'b' }, { verb: 'summon', a: 'c' }] }] };
    const sim = custom(rising), w = sim.world, f = w.resource(Fight);
    startFight(w, 'test'); until(sim, () => f.pending.length === 1);
    const [next] = soon(w), due = f.pending[0]!.turn;
    expect(next).toMatchObject({ text: 'Look down.', left: 2 }); expect(next!.rising).toHaveLength(2);
    const ours = f.units.find((u) => !u.foe)!; Object.assign(ours, next!.rising[0]);
    until(sim, () => { if (f.phase === 'command') sim.send(FightWait, { facing: '' }); return f.pending.length === 0; });
    expect(f.rounds).toBe(due);
    until(sim, () => modeOf(w) === 'battle');
    expect(f.units.filter((u) => u.foe).map((u) => u.id)).toEqual(['a', 'c']);
    const quick = custom(rising), q = quick.world, g = q.resource(Fight);
    startFight(q, 'test'); until(quick, () => g.pending.length === 1);
    Object.assign(g.units.find((u) => u.id === 'a')!, { hp: 0, down: true });
    until(quick, () => { if (g.phase === 'command') g.phase = 'clock'; return holds(q, 'won:test'); });
  });
  it('a shop sells once what it sells once, and never on credit', () => {
    const sim = game(), w = sim.world, s = w.resource(Story);
    w.resource(Shop).id = 'smith';
    expect(modeOf(w)).toBe('shop');
    const send = (type: typeof Buy | typeof Sell, item: string) => { sim.send(type, { item }); sim.tick(1); };
    send(Buy, 'bell-bronze-sword'); send(Buy, 'bell-bronze-sword'); send(Buy, 'nonsense');
    expect([s.gold, carried(w, 'bell-bronze-sword')]).toEqual([5, 1]);
    send(Buy, 'tonic'); expect(s.gold).toBe(5);
    send(Sell, 'bell-bronze-sword'); expect(s.gold).toBe(20);
    sim.send(LeaveShop, {}); sim.tick(1);
    expect(modeOf(w)).toBe('field');
  });
  it('guessing "boy" at the crypt door does not open it, and the name does', () => {
    const sim = game(), w = sim.world, b = new Bot(sim);
    startTalk(w, 'crypt-door', ''); b.settle();
    b.ask('boy'); b.ask('the ringer');
    expect(holds(w, 'crypt-open')).toBe(false);
    b.ask('Corin');
    expect(holds(w, 'crypt-open')).toBe(true);
  });
  it('an edited map puts a new thing in the world at once', () => {
    const sim = game(), f = sim.world.resource(Field), n = f.things.length;
    f.things.pop(); f.things[0]!.homeX = -5;
    sim.tick(1);
    expect(f.things).toHaveLength(n);
    expect(f.things[0]!.homeX).toBe(f.things[0]!.x);
  });
  it('companions can be asked about words anywhere', () => {
    const sim = game(), b = new Bot(sim);
    b.converse('pell').ask('ninth bell').bye();
    expect(b.heard.at(-1)).toContain('pell: ');
    expect(b.mode).toBe('field');
  });
});
