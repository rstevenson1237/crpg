// The rules a player relies on: what conditions mean, and that the numbers shown before a blow are the ones it does.
import { describe, expect, it } from 'vitest';
import { headless } from './headless.ts';
import { Bot } from './bot.ts';
import { holds, setFlag } from './sim/story.ts';
import { currentUnit, forecast, startFight, struck, targetsFrom, unitAbilities, whyNot } from './sim/fight.ts';
import { Ask, Choose, Equip, Fight, FightAct, FightItem, FightMove, FightSpeak, FightWait, modeOf, Story, UseItem } from './sim/state.ts';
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
      const can = unitAbilities(w, u).filter((a) => ['cut', 'staff-rap', 'ember'].includes(a) && whyNot(w, u, a) === '').flatMap((a) => targetsFrom(w, a, u).map((p) => ({ a, p }))).find(({ a, p }) => { const t = struck(w, u, a, p.x, p.y)[0]; return t !== undefined && forecast(w, u, a, t).helper === ''; });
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
