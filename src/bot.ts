// A player made of code. It only sends the commands the page sends, so what it can finish, a person can finish. Tests
// play whole campaigns with it, and `npm run playtest` measures battles with it.

import { type Sim } from 'display-engine/core';
import { type Content } from 'display-engine/content';
import { BattleKind, ItemKind, RulesKind, StatusKind, STATS } from './sim/kinds.ts';
import { DIRS, gridOf, pathTo, toward, type Point } from './sim/map.ts';
import { Act, Ask, Buy, Choose, contentIn, Converse, Equip, Farewell, Field, Fight, FightAct, FightItem, FightMove, FightRetry, FightSpeak, FightWait, Hold, LeaveShop, modeOf, Script, Search, Story, Talk, Train, type Unit, UseItem } from './sim/state.ts';
import { asking, canLearnFrom, canWear, choicesNow, holds } from './sim/story.ts';
import { facingThing, solid, thingsHere, walking } from './sim/field.ts';
import { bestPlan, currentUnit, distance, fightGrid, fightStats, forecast, reach, struck, targetsFrom, unitAbilities, whyNot, skillOf } from './sim/fight.ts';

/** The bot cannot get to something, which may only mean not yet. */
export class NoWay extends Error {}
/** The bot has lost a battle too many times. */
export class NoWin extends Error {}

/** How good a thing is to wear: all it adds, together. */
export const worthOf = (content: Content, item: string): number => { const it = content.get(ItemKind, item); return STATS.reduce((n, k) => n + it.stats[k], it.grants.length); };

/** How much a careful player minds a blow, beside giving one. */
const CARE = 0.5;

export class Bot {
  readonly sim: Sim;
  /** Every line shown, in order, with who said it. */
  readonly heard: string[] = [];
  /** How each battle went. `hp` is what each had left, and `most` is what they have between them at their best. */
  readonly battles: { id: string; turns: number; tries: number; hp: number[]; most: number; seconds: number; won: boolean }[] = [];
  /** Words to speak in battle, best first. */
  words: string[] = [];
  /** False plays battles without duets, items or words, as somebody new might. */
  clever = true;
  /** Plays battles like somebody new to them: walks up to the nearest foe by the shortest way and uses the first attack on the list. */
  novice = false;
  constructor(sim: Sim) { this.sim = sim; }
  get world() { return this.sim.world; }
  get mode() { return modeOf(this.world); }

  #tick(n = 1): void { this.sim.tick(n); }
  #act(): void {
    const line = this.world.resource(Script).line;
    if (line !== null) this.heard.push(`${line.who}: ${line.text}`);
    this.sim.send(Act, {}); this.#tick();
  }
  /** Reads on, and fights, until the player has something to decide. */
  settle(limit = 200_000): this {
    for (let i = 0; i < limit; i++) {
      const mode = this.mode;
      if (mode === 'line') this.#act();
      else if (mode === 'battle') this.#battle();
      else if (mode === 'script') this.#tick();
      else if (mode === 'field' && (walking(this.world, this.world.resource(Field)) || !this.world.resource(Field).arrived)) this.#tick();
      else return this;
    }
    throw new Error(`stuck in "${this.mode}" on ${this.where()}`);
  }
  where(): string { const f = this.world.resource(Field); return `${f.map} at ${f.x},${f.y}`; }

  /** Takes the choice whose text starts like this. */
  choose(text: string): this {
    const all = choicesNow(this.world), c = all.find((x) => x.text.startsWith(text));
    if (this.mode !== 'talk' || c === undefined) throw new Error(`no choice "${text}" on ${this.where()} (${this.mode}, ${this.world.resource(Talk).id}/${this.world.resource(Talk).node}). There is: ${all.map((x) => x.text).join(' | ')}`);
    this.sim.send(Choose, { index: c.index }); this.#tick();
    return this.settle();
  }
  ask(word: string): this {
    if (!asking(this.world)) throw new Error(`nobody to ask about "${word}" on ${this.where()}`);
    this.sim.send(Ask, { word }); this.#tick();
    return this.settle();
  }
  buy(item: string): this { this.sim.send(Buy, { item }); this.#tick(); return this; }
  /** Takes a lesson from the mentor who is teaching. */
  train(lesson: string, member: string): this { this.sim.send(Train, { lesson, member }); this.#tick(); return this.settle(); }
  leaveShop(): this { this.sim.send(LeaveShop, {}); this.#tick(); return this.settle(); }
  /** Talks to somebody in the party. */
  converse(member: string): this { this.sim.send(Converse, { member }); this.#tick(); return this.settle(); }
  search(): this { this.sim.send(Search, {}); this.#tick(); return this.settle(); }
  /** Puts the best of the bag on everybody, and gives them what they can learn from. */
  dress(): this {
    const content = contentIn(this.world), s = this.world.resource(Story);
    for (const m of s.party) {
      for (const slot of ['weapon', 'armour', 'charm'] as const) {
        const now = m[slot] === '' ? 0 : worthOf(content, m[slot]);
        const best = s.bag.map((x) => x.item).filter((i) => content.get(ItemKind, i).kind === slot && canWear(content, m.id, i) && worthOf(content, i) > now).sort((x, y) => worthOf(content, y) - worthOf(content, x))[0];
        if (best !== undefined) { this.sim.send(Equip, { member: m.id, item: best }); this.#tick(); }
      }
      for (const { item } of [...s.bag]) if (content.get(ItemKind, item).kind === 'use' && canLearnFrom(content, m, item)) { this.sim.send(UseItem, { member: m.id, item }); this.#tick(); }
    }
    return this;
  }
  bye(): this { if (this.mode === 'talk') { this.sim.send(Farewell, {}); this.#tick(); } return this.settle(); }

  /** Walks to a tile, holding directions as a player does. Stops early if something happens on the way. */
  walk(to: Point): this {
    const f = this.world.resource(Field), map = f.map;
    const grid = gridOf(contentIn(this.world), map);
    for (let i = 0; i < 4000; i++) {
      if (f.map !== map || this.mode !== 'field') break;
      if (walking(this.world, f)) { this.#tick(); continue; }
      if (f.x === to.x && f.y === to.y) break;
      const here = thingsHere(this.world);
      const path = pathTo(f, to, (x, y, fx, fy) => grid.open(x, y) && Math.abs(grid.ground(x, y) - grid.ground(fx, fy)) <= 1
        && !here.some((p) => p.x === x && p.y === y && (x !== to.x || y !== to.y) && (p.def.step ? p.def.to !== '' || p.def.trap : solid(this.world, p))));
      if (path === undefined || path.length === 0) throw new NoWay(`no way to ${to.x},${to.y} on ${this.where()}`);
      this.sim.send(Hold, { dir: toward(f, path[0]!) }); this.#tick();
    }
    this.sim.send(Hold, { dir: '' }); this.#tick();
    return this.settle();
  }
  /** Goes to a thing and uses it, or steps on it. */
  go(id: string): this { return this.#get(id, true); }
  /** Faces a trap that has been found, and tries to make it safe. */
  disarm(id: string): this { return this.#get(id, false); }
  #get(id: string, onto: boolean): this {
    for (let i = 0; i < 12; i++) if (this.#go(id, onto)) return this;
    throw new NoWay(`cannot use "${id}" from anywhere on ${this.where()}`);
  }
  /** One try. False when something came up on the way, or whoever it was walked off. */
  #go(id: string, onto: boolean): boolean {
    const p = thingsHere(this.world).find((x) => x.id === id);
    const f = this.world.resource(Field), grid = gridOf(contentIn(this.world), f.map);
    if (p === undefined) throw new NoWay(`there is no "${id}" on ${this.where()}`);
    if (p.def.step && onto) { const map = f.map; this.walk(p); return f.map !== map || (f.x === p.x && f.y === p.y) || !thingsHere(this.world).some((x) => x.id === id); }
    const here = thingsHere(this.world);
    const free = (x: number, y: number, fx: number, fy: number): boolean => grid.open(x, y) && Math.abs(grid.ground(x, y) - grid.ground(fx, fy)) <= 1 && !here.some((q) => q.x === x && q.y === y && (q.def.step ? q.def.to !== '' || q.def.trap : solid(this.world, q)));
    const from = Object.values(DIRS).flatMap((d) => [1, 2].map((k) => ({ x: p.x - d.x * k, y: p.y - d.y * k, k })))
      .filter((q) => q.k === 1 || !grid.open((q.x + p.x) / 2, (q.y + p.y) / 2))
      .map((q) => ({ q, path: q.x === f.x && q.y === f.y ? [] : pathTo(f, q, free) }))
      .filter((x) => x.path !== undefined).sort((a, b) => a.q.k - b.q.k || a.path!.length - b.path!.length);
    for (const { q } of from) {
      this.walk(q);
      if (f.x !== q.x || f.y !== q.y) return false;
      this.sim.send(Hold, { dir: toward(f, p) }); this.#tick();
      this.sim.send(Hold, { dir: '' }); this.#tick();
      while (walking(this.world, f)) this.#tick();
      const facing = facingThing(this.world);
      if (facing?.id.split('#')[0] !== id.split('#')[0]) continue;
      this.sim.send(Act, {}); this.#tick();
      this.settle();
      return true;
    }
    this.#tick(30);
    return false;
  }

  /** Fights the battle that has started until it is won or lost, and stops there. */
  fightOnce(): void {
    const f = this.world.resource(Fight);
    for (let i = 0; i < 60_000 && f.phase !== 'won' && f.phase !== 'lost'; i++) {
      if (this.mode === 'line') this.#act(); else if (this.mode === 'battle' && f.phase === 'command') this.#turn(); else this.#tick();
    }
  }

  #battle(): void {
    const f = this.world.resource(Fight), world = this.world;
    let record = this.battles.at(-1);
    if (record === undefined || record.id !== f.id || (record.won && f.phase !== 'won')) this.battles.push((record = { id: f.id, turns: 0, tries: 1, hp: [], most: 0, seconds: 0, won: false }));
    const start = world.tick, id = f.id;
    for (let i = 0; i < 60_000 && f.id === id && this.mode === 'battle'; i++) {
      if (f.phase === 'lost') {
        if (record.tries++ > 8) throw new NoWin(id);
        this.sim.send(FightRetry, {}); this.#tick(2); continue;
      }
      if (f.phase === 'won') { const ours = f.units.filter((u) => !u.foe); record.won = true; record.hp = ours.map((u) => u.hp); record.most = ours.reduce((n, u) => n + fightStats(world, u).hp, 0); }
      if (f.phase !== 'command') { this.#tick(); continue; }
      record.turns++;
      this.#turn();
    }
    record.seconds += (world.tick - start) / 60;
    if (f.id !== id) { record.hp = record.hp.length > 0 ? record.hp : []; }
  }

  /** What somebody new to battles would do: mend whoever is badly hurt, or else hit the nearest foe from the nearest tile. */
  #simplest(u: Unit): ReturnType<typeof bestPlan> {
    const world = this.world, f = world.resource(Fight), ways = reach(world, u).sort((a, b) => a.cost - b.cost), can = unitAbilities(world, u).filter((id) => whyNot(world, u, id) === '' && skillOf(world, u, id).partner === null);
    const hurt = f.units.find((o) => !o.foe && !o.down && o.hp < fightStats(world, o).hp * 0.4);
    const foes = f.units.filter((o) => o.foe && !o.down).sort((a, b) => distance(u, a) - distance(u, b));
    for (const [kinds, who] of [[['mend'], hurt === undefined ? [] : [hurt]], [['strike', 'spell'], foes]] as const) for (const t of who) for (const to of ways) for (const id of can) {
      const a = skillOf(world, u, id);
      if (!(kinds as readonly string[]).includes(a.kind) || (a.charge > 0 && to.from !== undefined) || !targetsFrom(world, u, id, to).some((p) => p.x === t.x && p.y === t.y)) continue;
      return { to, ability: id, x: t.x, y: t.y, score: 0 };
    }
    return bestPlan(world, u);
  }

  /** The stance each of ours took last turn. */
  readonly #stance = new Map<string, string>();

  /** What a careful player adds to each choice: the blows a place invites, worst for whoever is weak, and what a stance would save there. */
  #care(u: Unit): (to: Point, ability: string) => number {
    const world = this.world, f = world.resource(Fight), content = contentIn(world), rules = content.get(RulesKind, content.ids(RulesKind)[0]!), mine = fightStats(world, u);
    const foes = f.units.filter((o) => o.foe && !o.down).map((o) => {
      const s = fightStats(world, o), blows = unitAbilities(world, o).map((id) => skillOf(world, o, id)).filter((a) => a.power > 0 && a.kind !== 'mend');
      const hit = (a: (typeof blows)[number]): number => Math.max(1, a.power + (a.kind === 'strike' ? s.might - mine.guard : s.wit - Math.floor(mine.wit / 2)));
      return { o, harm: Math.max(0, ...blows.map(hit)), close: Math.max(0, ...blows.filter((a) => a.kind === 'strike' && a.range === 1).map(hit)), far: s.move + Math.max(1, ...blows.map((a) => a.range)), answer: Math.max(1, rules.answerPower + mine.might - s.guard) };
    });
    const friends = f.units.filter((o) => !o.foe && !o.down && o !== u);
    return (to, ability) => {
      const near = foes.filter((x) => distance(to, x.o) <= x.far);
      // A foe has one blow, and others may be in its way.
      const harm = near.reduce((n, x) => n + (x.harm * 0.85) / (1 + friends.filter((o) => distance(o, x.o) <= x.far).length), 0);
      let score = -harm * CARE * Math.min(2, 30 / Math.max(6, u.hp));
      // Twice running, a stance only gives the other side time.
      if (ability !== '' && ability === this.#stance.get(u.id)) return -99;
      const a = ability === '' ? undefined : skillOf(world, u, ability), stance = a?.status === null || a === undefined ? undefined : content.get(StatusKind, a.status);
      const beside = near.filter((x) => x.close > 0).sort((x, y) => distance(to, x.o) - distance(to, y.o));
      if (a?.kind === 'aid' && stance?.parry && beside[0] !== undefined) score += (beside[0].close + beside[0].answer) * (distance(to, beside[0].o) === 1 ? 0.6 : 0.4);
      if (a?.kind === 'aid' && stance?.brace) score += beside.filter((x) => distance(to, x.o) > 1).slice(0, 1).reduce((n, x) => n + x.answer * 0.7, 0);
      return score;
    };
  }

  #turn(): void {
    const world = this.world, f = world.resource(Fight), u = currentUnit(world)!, content = contentIn(world);
    const wait = (): void => { for (let i = 0; i < 2000 && (f.phase === 'moving' || f.phase === 'acting' || this.mode === 'line' || this.mode === 'script'); i++) { if (this.mode === 'line') this.#act(); else this.#tick(); } };
    const mine = (): boolean => f.id !== '' && f.phase === 'command' && currentUnit(world) === u;
    if (this.clever && u.character === world.resource(Story).party[0]!.id) {
      const word = this.words.find((w) => world.resource(Story).words.includes(w) && !f.spoken.includes(w) && content.get(BattleKind, f.id).pleas.some((p) => p.word === w && holds(world, p.when)));
      if (word !== undefined) { this.sim.send(FightSpeak, { word }); this.#tick(); wait(); }
    }
    if (this.clever && mine() && !u.acted) {
      // Somebody badly hurt is helped first.
      const weak = f.units.find((o) => !o.foe && !o.down && o.hp < fightStats(world, o).hp * 0.35 && distance(u, o) <= 2);
      const cure = world.resource(Story).bag.find((b) => { const it = content.get(ItemKind, b.item); return it.kind === 'use' && it.heal >= 8 && !it.revive; })?.item;
      if (weak !== undefined && cure !== undefined) { this.sim.send(FightItem, { item: cure, x: weak.x, y: weak.y }); this.#tick(); wait(); }
    }
    if (this.clever && mine() && !u.acted) {
      for (const id of unitAbilities(world, u).filter((a) => skillOf(world, u, a).partner !== null && whyNot(world, u, a) === '')) {
        const best = targetsFrom(world, u, id).map((p) => ({ p, n: struck(world, u, id, p.x, p.y).reduce((sum, t) => sum + forecast(world, u, id, t).amount, 0) })).sort((a, b) => b.n - a.n)[0];
        if (best !== undefined && best.n >= 8) { this.sim.send(FightAct, { ability: id, x: best.p.x, y: best.p.y }); this.#tick(); wait(); break; }
      }
    }
    if (mine() && !u.acted) {
      const care = this.#care(u);
      let plan = this.novice ? this.#simplest(u) : this.clever ? bestPlan(world, u, care) : bestPlan(world, u);
      // Nobody in reach: a careful player lets them come, and does not run in ahead of the others. Not for ever: some foes wait too.
      if (this.clever && !this.novice && plan?.ability === '' && f.rounds < 24) {
        const foes = f.units.filter((o) => o.foe && !o.down), at = (p: Point): number => care(p, '') - Math.min(...foes.map((o) => distance(p, o))) * 0.5;
        const to = reach(world, u).filter((r) => fightGrid(world).tile(r.x, r.y).becomes === '').reduce((a, b) => (at(b) > at(a) ? b : a), plan.to);
        plan = { ...plan, to };
      }
      const guard = plan === undefined || plan.ability === '' ? undefined : skillOf(world, u, plan.ability);
      if (guard?.kind === 'aid' && guard.range === 0) this.#stance.set(u.id, plan!.ability); else this.#stance.delete(u.id);
      if (plan !== undefined && !u.moved && (plan.to.x !== u.x || plan.to.y !== u.y)) { this.sim.send(FightMove, { x: plan.to.x, y: plan.to.y }); this.#tick(); wait(); }
      if (plan !== undefined && plan.ability !== '' && mine()) { this.sim.send(FightAct, { ability: plan.ability, x: plan.x, y: plan.y }); this.#tick(); wait(); }
    }
    if (mine() && !u.moved && u.acted && !this.novice) {
      // Then steps away, or closer, by what the character is for.
      const foes = f.units.filter((o) => o.foe && !o.down), ranged = unitAbilities(world, u).some((a) => { const x = skillOf(world, u, a); return x.kind === 'spell' && x.range > 2; });
      const at = reach(world, u).filter((r) => fightGrid(world).tile(r.x, r.y).becomes === '').map((r) => ({ r, d: Math.min(...foes.map((o) => distance(r, o))) })).sort((a, b) => (ranged ? b.d - a.d : a.d - b.d))[0];
      if (at !== undefined && ranged && at.d <= 5) { this.sim.send(FightMove, { x: at.r.x, y: at.r.y }); this.#tick(); wait(); }
    }
    if (mine()) {
      const foe = f.units.filter((o) => o.foe && !o.down).sort((a, b) => distance(u, a) - distance(u, b))[0];
      this.sim.send(FightWait, { facing: foe === undefined ? '' : toward(u, foe) }); this.#tick();
    }
  }
}
