// Battles on a grid. Everyone's clock fills by their speed; whoever reaches 100 first takes a turn: a move, an action
// and a word, in any order. Height, facing and friends close by decide how hard a blow lands.

import { type World } from 'display-engine/core';
import { type Content } from 'display-engine/content';
import { AbilityKind, BattleKind, CharacterKind, ItemKind, STATS, StatusKind, WordKind, type Stat } from './kinds.ts';
import { DIRS, gridOf, OPPOSITE, toward, type Point } from './map.ts';
import { contentIn, Field, Fight, Script, Story, type Unit } from './state.ts';
import { abilitiesOf, campaignOf, carried, carry, cue, holds, memberOf, runScript, setFlag, showLine, statsOf } from './story.ts';

const STEP = 10;
export const ACT_TICKS = 46;
const DUET_REACH = 2;

export type Ability = ReturnType<typeof abilityOf>;
export const abilityOf = (content: Content, id: string) => content.get(AbilityKind, id);
export const isBig = (content: Content, u: Unit): boolean => content.get(CharacterKind, u.character).big;
export const distance = (a: Point, b: Point): number => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const unitAt = (world: World, x: number, y: number): Unit | undefined => world.resource(Fight).units.find((u) => !u.down && u.x === x && u.y === y);
export const currentUnit = (world: World): Unit | undefined => { const f = world.resource(Fight); return f.units[f.turn]; };

/** A unit's stats in this battle, with its statuses. */
export function fightStats(world: World, u: Unit): Record<Stat, number> {
  const content = contentIn(world);
  const out = statsOf(content, u.character, u.foe ? undefined : memberOf(world, u.character));
  for (const s of u.statuses) {
    const st = content.get(StatusKind, s.id);
    out.might += st.might; out.wit += st.wit; out.guard += st.guard; out.speed += st.speed; out.move += st.move;
  }
  for (const k of STATS) out[k] = Math.max(k === 'speed' ? 1 : 0, out[k]);
  return out;
}

export const unitAbilities = (world: World, u: Unit): string[] => abilitiesOf(contentIn(world), u.character, u.foe ? undefined : memberOf(world, u.character));

// --- Starting and ending --------------------------------------------------------------------------------------------

export function startFight(world: World, id: string): void {
  const content = contentIn(world);
  const b = content.get(BattleKind, id);
  const grid = gridOf(content, b.map);
  const f = world.resource(Fight);
  const make = (uid: string, character: string, foe: boolean, at: Point, hp: number, focus: number): Unit => ({
    id: uid, character, foe, hp, focus, ct: 0, x: at.x, y: at.y, fromX: at.x, fromY: at.y, since: -999, facing: foe ? 'down' : 'up', path: [],
    moved: false, acted: false, backX: at.x, backY: at.y, statuses: [], down: false, poseUntil: 0, pose: '',
  });
  const spots = grid.spots.get('party') ?? [];
  const units: Unit[] = world.resource(Story).party.flatMap((m, i) => {
    const at = spots[i];
    // Nobody misses a battle for being hurt: they come back on their feet, barely.
    return at === undefined ? [] : [make(m.id, m.id, false, at, Math.max(1, m.hp), statsOf(content, m.id, m).focus)];
  });
  for (const foe of b.foes) {
    const at = grid.spots.get(foe.at)?.[0];
    if (at === undefined || !holds(world, foe.when)) continue;
    const s = statsOf(content, foe.character);
    units.push(make(foe.id, foe.character, true, at, s.hp, s.focus));
  }
  for (const u of units) {
    const other = units.filter((o) => o.foe !== u.foe).sort((a, c) => distance(u, a) - distance(u, c))[0];
    if (other !== undefined) u.facing = toward(u, other);
  }
  Object.assign(f, { id, units, turn: -1, phase: 'clock', until: world.tick + 40, rounds: 0, depth: world.resource(Script).stack.length, spoken: [], fx: [], plan: null, banner: b.name, bannerUntil: world.tick + 110 });
  if (b.before !== '') runScript(world, `scene/${b.before}`);
}

function endFight(world: World, won: boolean): void {
  const f = world.resource(Fight), content = contentIn(world);
  const id = f.id;
  if (won) {
    for (const u of f.units) {
      const m = u.foe ? undefined : world.resource(Story).party.find((x) => x.id === u.character);
      if (m !== undefined) m.hp = Math.max(1, u.down ? 1 : u.hp);
    }
    setFlag(world, `won:${id}`);
    const win = content.get(BattleKind, id).win;
    if (win !== '') runScript(world, `scene/${win}`);
  }
  Object.assign(f, { id: '', units: [], turn: -1, phase: 'clock', fx: [], plan: null, banner: '' });
  world.resource(Field).heldDir = '';
}

/** Fights the same battle again from its start. */
export function retryFight(world: World): void {
  const f = world.resource(Fight);
  if (f.phase !== 'lost') return;
  for (const m of world.resource(Story).party) m.hp = statsOf(contentIn(world), m.id, m).hp;
  const id = f.id;
  endFight(world, false);
  startFight(world, id);
  // The scene before it has been seen.
  world.resource(Script).stack = world.resource(Script).stack.filter((s) => s.src !== `scene/${contentIn(world).get(BattleKind, id).before}`);
}

// --- Moving ---------------------------------------------------------------------------------------------------------

export interface Reach extends Point { cost: number; from: Reach | undefined }

/** Every tile a unit can walk to, with the way there. Friends are passed through, not stopped on. */
export function reach(world: World, u: Unit): Reach[] {
  const content = contentIn(world);
  const grid = gridOf(content, content.get(BattleKind, world.resource(Fight).id).map);
  const s = fightStats(world, u);
  const best = new Map<number, Reach>();
  const open: Reach[] = [{ x: u.x, y: u.y, cost: 0, from: undefined }];
  best.set(u.y * 1024 + u.x, open[0]!);
  while (open.length > 0) {
    open.sort((a, b) => a.cost - b.cost);
    const p = open.shift()!;
    for (const d of Object.values(DIRS)) {
      const x = p.x + d.x, y = p.y + d.y;
      if (!grid.open(x, y) || Math.abs(grid.ground(x, y) - grid.ground(p.x, p.y)) > s.jump) continue;
      const other = unitAt(world, x, y);
      if (other !== undefined && other.foe !== u.foe) continue;
      const cost = p.cost + grid.tile(x, y).cost;
      const known = best.get(y * 1024 + x);
      if (cost > s.move || (known !== undefined && known.cost <= cost)) continue;
      const next: Reach = { x, y, cost, from: p };
      best.set(y * 1024 + x, next);
      open.push(next);
    }
  }
  return [...best.values()].filter((p) => (p.x === u.x && p.y === u.y) || unitAt(world, p.x, p.y) === undefined);
}

const wayTo = (r: Reach): number[] => {
  const out: number[] = [];
  for (let p: Reach | undefined = r; p?.from !== undefined; p = p.from) out.unshift(p.x, p.y);
  return out;
};

export function moveUnit(world: World, x: number, y: number): void {
  const f = world.resource(Fight), u = currentUnit(world);
  if (f.phase !== 'command' || u === undefined || u.foe || u.moved) return;
  const to = reach(world, u).find((r) => r.x === x && r.y === y);
  if (to === undefined || to.from === undefined) return;
  begin(world, u, to);
}

function begin(world: World, u: Unit, to: Reach): void {
  Object.assign(u, { backX: u.x, backY: u.y, path: wayTo(to), moved: true });
  world.resource(Fight).phase = 'moving';
}

/** Takes back a move, until something has been done with the turn. */
export function moveBack(world: World): void {
  const f = world.resource(Fight), u = currentUnit(world);
  if (f.phase !== 'command' || u === undefined || !u.moved || u.acted) return;
  Object.assign(u, { x: u.backX, y: u.backY, fromX: u.backX, fromY: u.backY, since: -999, moved: false });
}

// --- Acting ---------------------------------------------------------------------------------------------------------

/** Why a unit cannot use an ability now, or "" when it can. The page shows the reason as it is. */
export function whyNot(world: World, u: Unit, id: string): '' | 'focus' | 'partner' | 'bond' {
  const a = abilityOf(contentIn(world), id);
  if (a.cost > u.focus) return 'focus';
  if (a.partner !== null) {
    const other = world.resource(Fight).units.find((x) => !x.foe && !x.down && x.character === a.partner);
    if (Math.max(memberOf(world, u.character)?.bond ?? 0, memberOf(world, a.partner)?.bond ?? 0) < a.bond) return 'bond';
    if (other === undefined || distance(u, other) > DUET_REACH) return 'partner';
  }
  return '';
}

const battleGrid = (world: World) => { const c = contentIn(world); return gridOf(c, c.get(BattleKind, world.resource(Fight).id).map); };

/** Tiles an ability may be aimed at from a place. */
export function targetsFrom(world: World, id: string, from: Point): Point[] {
  const a = abilityOf(contentIn(world), id), grid = battleGrid(world);
  const out: Point[] = [];
  for (let y = from.y - a.range; y <= from.y + a.range; y++) {
    for (let x = from.x - a.range; x <= from.x + a.range; x++) {
      const d = Math.abs(x - from.x) + Math.abs(y - from.y);
      if (d > a.range || d < a.minRange || !grid.inside(x, y) || (!grid.open(x, y) && unitAt(world, x, y) === undefined)) continue;
      if (Math.abs(grid.ground(x, y) - grid.ground(from.x, from.y)) > a.climb) continue;
      out.push({ x, y });
    }
  }
  return out;
}

const helps = (a: Ability): boolean => a.kind === 'mend' || a.kind === 'aid';

/** Everyone an ability aimed at a tile would touch. */
export function struck(world: World, u: Unit, id: string, x: number, y: number): Unit[] {
  const a = abilityOf(contentIn(world), id);
  return world.resource(Fight).units.filter((t) => !t.down && Math.abs(t.x - x) + Math.abs(t.y - y) <= a.area && (helps(a) ? t.foe === u.foe : t.foe !== u.foe));
}

export interface Forecast { amount: number; chance: number; side: 'front' | 'side' | 'back'; height: number; falls: boolean; helper: string }

/** What an ability would do to one target from a place: the numbers the player sees before they commit. */
export function forecast(world: World, u: Unit, id: string, target: Unit, from: Point = u): Forecast {
  const content = contentIn(world), a = abilityOf(content, id), grid = battleGrid(world);
  const s = fightStats(world, u), o = fightStats(world, target);
  if (helps(a)) {
    const amount = a.kind === 'mend' ? Math.min(o.hp - target.hp, a.power + s.wit) : 0;
    return { amount, chance: 1, side: 'front', height: 0, falls: false, helper: '' };
  }
  const height = grid.ground(from.x, from.y) - grid.ground(target.x, target.y);
  const seen = toward(target, from);
  const side = seen === target.facing ? 'front' : seen === OPPOSITE[target.facing] ? 'back' : 'side';
  const strike = a.kind === 'strike';
  let amount = a.power + (strike ? s.might : s.wit) - (strike ? o.guard : Math.floor(o.wit / 2));
  if (strike) amount *= side === 'back' ? 1.5 : side === 'side' ? 1.2 : 1;
  amount *= 1 + Math.max(-0.3, Math.min(0.3, height * 0.1));
  const chance = strike ? Math.min(1, (side === 'back' ? 1 : side === 'side' ? 0.95 : 0.88) - Math.max(0, (o.speed - s.speed) * 0.01)) : 1;
  const hit = a.power === 0 ? 0 : Math.max(1, Math.round(amount));
  return { amount: hit, chance: a.power === 0 ? a.chance : chance, side, height, falls: hit >= target.hp, helper: a.kind === 'strike' && a.partner === null ? helperFor(world, u, target)?.id ?? '' : '' };
}

/** A friend beside the target joins the blow, if the bond is there: from bond 1 with Ines, or whoever leads. */
export function helperFor(world: World, u: Unit, target: Unit): Unit | undefined {
  if (u.foe) return undefined;
  const lead = world.resource(Story).party[0]?.id;
  return world.resource(Fight).units.find((h) => {
    if (h.foe || h.down || h === u || distance(h, target) !== 1) return false;
    const bond = u.character === lead ? memberOf(world, h.character)?.bond : h.character === lead ? memberOf(world, u.character)?.bond : 0;
    return (bond ?? 0) >= 1;
  });
}

export function fx(world: World, kind: string, at: Point, text = '', from: Point = at): void {
  const f = world.resource(Fight);
  f.fx = [...f.fx.filter((x) => world.tick - x.tick < 120), { kind, x: at.x, y: at.y, text, tick: world.tick, fromX: from.x, fromY: from.y }];
}

function hurt(world: World, t: Unit, amount: number): void {
  t.hp = Math.max(0, t.hp - amount);
  Object.assign(t, { pose: 'hurt', poseUntil: world.tick + 26 });
  fx(world, 'number', t, String(amount));
  if (t.hp > 0) return;
  t.down = true;
  t.statuses = [];
  fx(world, 'fall', t);
  cue(world, t.foe ? 'fall' : 'ally-fall');
}

export function addStatus(world: World, t: Unit, id: string): void {
  if (t.down) return;
  const turns = contentIn(world).get(StatusKind, id).turns;
  const has = t.statuses.find((s) => s.id === id);
  if (has !== undefined) has.turns = turns; else t.statuses.push({ id, turns });
  fx(world, 'status', t, id);
}

export function act(world: World, u: Unit, id: string, x: number, y: number): boolean {
  const content = contentIn(world), f = world.resource(Fight), grid = battleGrid(world);
  if (u.acted || !unitAbilities(world, u).includes(id) || whyNot(world, u, id) !== '') return false;
  const a = abilityOf(content, id);
  if (!targetsFrom(world, id, u).some((p) => p.x === x && p.y === y)) return false;
  const hit = struck(world, u, id, x, y);
  if (hit.length === 0) return false;
  u.focus -= a.cost;
  u.acted = true;
  if (x !== u.x || y !== u.y) u.facing = toward(u, { x, y });
  Object.assign(u, { pose: 'attack', poseUntil: world.tick + 28 });
  f.phase = 'acting';
  f.until = world.tick + ACT_TICKS;
  f.banner = a.name;
  f.bannerUntil = world.tick + 50;
  fx(world, a.fx, { x, y }, '', u);
  cue(world, a.cue);
  const partner = a.partner === null ? undefined : f.units.find((p) => p.character === a.partner && !p.foe);
  if (partner !== undefined) Object.assign(partner, { pose: 'attack', poseUntil: world.tick + 28, facing: partner.x === x && partner.y === y ? partner.facing : toward(partner, { x, y }) });
  for (const t of hit) {
    const plan = forecast(world, u, id, t);
    if (a.kind === 'mend') { t.hp += Math.max(0, plan.amount); fx(world, 'mend', t, String(Math.max(0, plan.amount))); }
    else if (a.power > 0) {
      if (!world.stream('fight').chance(plan.chance)) { fx(world, 'miss', t); continue; }
      hurt(world, t, plan.amount);
      const helper = f.units.find((h) => h.id === plan.helper);
      if (helper !== undefined && !t.down) {
        Object.assign(helper, { pose: 'attack', poseUntil: world.tick + 28, facing: toward(helper, t) });
        fx(world, 'assist', helper);
        hurt(world, t, Math.max(1, Math.round((3 + fightStats(world, helper).might - fightStats(world, t).guard) * 0.7)));
        f.until += 14;
      }
    }
    if (a.status !== null && world.stream('fight').chance(a.chance)) addStatus(world, t, a.status);
    if (a.push > 0 && !t.down && !isBig(content, t)) shove(world, grid, t, toward(u, t), a.push);
  }
  return true;
}

/** Pushes a unit back. Falling a long way, or stopping against something, hurts. */
function shove(world: World, grid: ReturnType<typeof gridOf>, t: Unit, dir: string, tiles: number): void {
  const d = DIRS[dir]!;
  for (let i = 0; i < tiles; i++) {
    const x = t.x + d.x, y = t.y + d.y;
    const rise = grid.ground(x, y) - grid.ground(t.x, t.y);
    if (!grid.open(x, y) || unitAt(world, x, y) !== undefined || rise > 1) { hurt(world, t, 3); return; }
    const facing = t.facing;
    Object.assign(t, { fromX: t.x, fromY: t.y, x, y, since: world.tick, facing });
    if (rise < -2) { hurt(world, t, -rise * 2); return; }
  }
}

export function throwItem(world: World, u: Unit, item: string, x: number, y: number): boolean {
  if (u.acted || carried(world, item) === 0) return false;
  const it = contentIn(world).get(ItemKind, item), f = world.resource(Fight);
  const t = f.units.find((o) => o.x === x && o.y === y && !o.foe && (o.down ? it.revive : true));
  if (it.kind !== 'use' || t === undefined || distance(u, t) > 2) return false;
  const max = fightStats(world, t);
  carry(world, item, -1);
  if (t.down) { t.down = false; t.ct = 0; }
  if (it.heal > 0) { const n = Math.min(it.heal, max.hp - t.hp); t.hp += n; fx(world, 'mend', t, String(n)); }
  if (it.focus > 0) { t.focus = Math.min(max.focus, t.focus + it.focus); fx(world, 'ward', t); }
  if (it.cures) t.statuses = t.statuses.filter((s) => contentIn(world).get(StatusKind, s.id).good);
  u.acted = true;
  f.phase = 'acting';
  f.until = world.tick + 36;
  cue(world, 'mend');
  return true;
}

/** Speaks a word aloud. It costs the turn's action, and what it does is the battle's to say. */
export function speak(world: World, u: Unit, word: string): boolean {
  const content = contentIn(world), f = world.resource(Fight), b = content.get(BattleKind, f.id);
  if (u.acted || !content.has(WordKind, word) || !world.resource(Story).words.includes(word)) return false;
  u.acted = true;
  f.banner = `“${content.get(WordKind, word).name}”`;
  f.bannerUntil = world.tick + 80;
  f.phase = 'acting';
  f.until = world.tick + ACT_TICKS;
  fx(world, 'word', u, content.get(WordKind, word).name);
  cue(world, 'speak');
  const at = b.pleas.findIndex((p) => p.word === word && holds(world, p.when));
  const plea = b.pleas[at];
  if (plea === undefined || f.spoken.includes(word)) { showLine(world, '', b.silence || campaignOf(world).silence); return true; }
  f.spoken.push(word);
  setFlag(world, `spoke:${f.id}/${word}`);
  for (const t of f.units.filter((x) => x.foe && !x.down && (plea.foe === '' || x.id === plea.foe))) {
    if (plea.hurt > 0) hurt(world, t, plea.hurt);
    if (plea.status !== null) addStatus(world, t, plea.status);
  }
  if (plea.text !== '') showLine(world, plea.foe === '' ? '' : f.units.find((x) => x.id === plea.foe)?.character ?? '', plea.text);
  runScript(world, `plea/${f.id}/${at}`);
  return true;
}

export function endTurn(world: World, facing = ''): void {
  const f = world.resource(Fight), u = currentUnit(world);
  if (u === undefined) return;
  if (facing in DIRS) u.facing = facing;
  // Somebody who holds back is ready again sooner.
  u.ct = u.moved && u.acted ? 0 : u.moved || u.acted ? 15 : 30;
  Object.assign(u, { moved: false, acted: false });
  Object.assign(f, { turn: -1, phase: 'clock', until: world.tick + 6, plan: null });
}

/** The next turns, soonest first, for the turn order strip. */
export function order(world: World, count = 7): Unit[] {
  const f = world.resource(Fight);
  const live = f.units.filter((u) => !u.down).map((u) => ({ u, ct: u.ct, speed: fightStats(world, u).speed }));
  const out: Unit[] = [];
  const now = currentUnit(world);
  if (now !== undefined && !now.down) { out.push(now); const own = live.find((x) => x.u === now); if (own !== undefined) own.ct = 0; }
  while (out.length < count && live.length > 0) {
    const next = live.reduce((a, b) => ((100 - b.ct) / b.speed < (100 - a.ct) / a.speed ? b : a));
    const time = Math.max(0, (100 - next.ct) / next.speed);
    for (const x of live) x.ct += time * x.speed;
    next.ct = 0;
    out.push(next.u);
  }
  return out;
}

// --- The foes' turns ------------------------------------------------------------------------------------------------

interface Plan { to: Reach; ability: string; x: number; y: number; score: number }

/** Picks the best thing to do from everywhere the unit can reach. */
export function bestPlan(world: World, u: Unit): Plan | undefined {
  const content = contentIn(world), f = world.resource(Fight);
  let best: Plan | undefined;
  const tiles = reach(world, u);
  const others = f.units.filter((o) => !o.down && o.foe !== u.foe);
  const usable = unitAbilities(world, u).filter((id) => whyNot(world, u, id) === '' && abilityOf(content, id).partner === null);
  for (const to of tiles) {
    const near = Math.min(...others.map((o) => distance(to, o)));
    for (const id of usable) {
      const a = abilityOf(content, id);
      for (const p of targetsFrom(world, id, to)) {
        let score = 0;
        const self = a.area >= Math.abs(p.x - to.x) + Math.abs(p.y - to.y);
        for (const t of struck(world, u, id, p.x, p.y)) {
          if (t === u && !self) continue;
          const c = forecast(world, u, id, t, to);
          if (a.kind === 'mend') score += c.amount >= 6 ? c.amount * 1.1 : -4;
          else if (a.kind === 'aid') score += a.status !== null && t.statuses.some((s) => s.id === a.status) ? -4 : 5;
          else score += Math.min(c.amount, t.hp) * c.chance + (c.falls ? 14 : 0) + (a.status !== null && !t.statuses.some((s) => s.id === a.status) ? 4 : 0);
        }
        if (score <= 0) continue;
        // Reach is safety; walking far for nothing is not.
        score += (a.range > 1 ? near * 0.4 : 0) - to.cost * 0.15 - a.cost * 0.2;
        if (best === undefined || score > best.score) best = { to, ability: id, x: p.x, y: p.y, score };
      }
    }
  }
  if (best !== undefined || others.length === 0) return best;
  // Nobody in reach: close in by the way on foot, so walls are walked round and not stared at.
  const closest = nearestWay(world, u, tiles);
  return closest === undefined ? undefined : { to: closest, ability: '', x: 0, y: 0, score: 0 };
}

function nearestWay(world: World, u: Unit, tiles: Reach[]): Reach | undefined {
  const grid = battleGrid(world), jump = fightStats(world, u).jump;
  const far = new Map<number, number>();
  const queue: Point[] = world.resource(Fight).units.filter((o) => !o.down && o.foe !== u.foe).map((o) => ({ x: o.x, y: o.y }));
  for (const q of queue) far.set(q.y * 1024 + q.x, 0);
  for (let i = 0; i < queue.length; i++) {
    const p = queue[i]!;
    for (const d of Object.values(DIRS)) {
      const x = p.x + d.x, y = p.y + d.y;
      if (far.has(y * 1024 + x) || !grid.open(x, y) || Math.abs(grid.ground(x, y) - grid.ground(p.x, p.y)) > jump) continue;
      far.set(y * 1024 + x, far.get(p.y * 1024 + p.x)! + 1);
      queue.push({ x, y });
    }
  }
  const at = (r: Reach): number => far.get(r.y * 1024 + r.x) ?? 999;
  return tiles.reduce<Reach | undefined>((a, b) => (a === undefined || at(b) < at(a) ? b : a), undefined);
}

// --- The clock ------------------------------------------------------------------------------------------------------

function beginTurn(world: World, u: Unit): void {
  const f = world.resource(Fight), content = contentIn(world);
  f.turn = f.units.indexOf(u);
  f.rounds++;
  u.focus = Math.min(fightStats(world, u).focus, u.focus + 1);
  let stunned = false;
  for (const s of u.statuses) {
    const st = content.get(StatusKind, s.id);
    if (st.hurt > 0) hurt(world, u, st.hurt);
    if (st.hurt < 0) { const n = Math.min(-st.hurt, fightStats(world, u).hp - u.hp); u.hp += n; if (n > 0) fx(world, 'mend', u, String(n)); }
    stunned ||= st.stun;
    s.turns--;
  }
  u.statuses = u.statuses.filter((s) => s.turns > 0);
  if (u.down || stunned) { endTurn(world); f.until = world.tick + 30; return; }
  f.phase = u.foe ? 'thinking' : 'command';
  f.until = world.tick + 22;
  if (!u.foe) cue(world, 'turn');
}

function settled(world: World): boolean {
  const f = world.resource(Fight), content = contentIn(world);
  const target = content.get(BattleKind, f.id).target;
  const foes = f.units.filter((u) => u.foe && !u.down);
  const won = target === '' ? foes.length === 0 : !foes.some((u) => u.id === target);
  const lost = f.units.every((u) => u.foe || u.down);
  if (!won && !lost) return false;
  Object.assign(f, { phase: won ? 'won' : 'lost', until: world.tick + 110, turn: -1, banner: '' });
  cue(world, won ? 'victory' : 'defeat');
  return true;
}

export function fightTick(world: World): void {
  const f = world.resource(Fight);
  if (f.id === '') return;
  const now = world.tick, u = currentUnit(world);
  switch (f.phase) {
    case 'clock': {
      if (now < f.until || settled(world)) return;
      const live = f.units.filter((x) => !x.down).map((x) => ({ x, speed: fightStats(world, x).speed }));
      const next = live.reduce((a, b) => ((100 - b.x.ct) / b.speed < (100 - a.x.ct) / a.speed ? b : a));
      const ticks = Math.max(0, Math.ceil((100 - next.x.ct) / next.speed));
      for (const l of live) l.x.ct += ticks * l.speed;
      next.x.ct = 100;
      beginTurn(world, next.x);
      return;
    }
    case 'thinking': {
      if (now < f.until || u === undefined) return;
      const plan = bestPlan(world, u);
      if (plan === undefined) { endTurn(world); return; }
      f.plan = { ability: plan.ability, x: plan.x, y: plan.y };
      begin(world, u, plan.to);
      return;
    }
    case 'moving': {
      if (u === undefined || now < u.since + STEP) return;
      if (u.path.length > 0) {
        const [x, y] = u.path.splice(0, 2);
        u.facing = toward(u, { x: x!, y: y! });
        Object.assign(u, { fromX: u.x, fromY: u.y, x, y, since: now });
        return;
      }
      if (!u.foe) { f.phase = 'command'; return; }
      const plan = f.plan;
      f.plan = null;
      if (plan === null || plan.ability === '' || !act(world, u, plan.ability, plan.x, plan.y)) { endTurn(world); f.until = now + 12; }
      return;
    }
    case 'acting':
      if (now < f.until) return;
      if (settled(world)) return;
      if (u === undefined) { f.phase = 'clock'; return; }
      if (u.down || u.foe || u.moved) endTurn(world); else f.phase = 'command';
      return;
    case 'won': if (now >= f.until) endFight(world, true); return;
    default: return;
  }
}
