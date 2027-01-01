// Battles on a grid. Everyone's clock fills by their speed; whoever reaches 100 first takes a turn: a move and an action,
// in any order. Each takes segments, ten to a full clock, so quick blows come round sooner. Big spells build up before they land. Height, facing and friends close by decide how hard a blow lands.

import { type World } from 'display-engine/core';
import { type Content } from 'display-engine/content';
import { AbilityKind, BattleKind, CharacterKind, ItemKind, SceneKind, STATS, StatusKind, TileKind, WordKind, type Stat, type Step } from './kinds.ts';
import { changedGrid, DIRS, gridOf, OPPOSITE, toward, type Grid, type Point } from './map.ts';
import { contentIn, Field, Fight, Script, Story, type Unit } from './state.ts';
import { abilitiesOf, abilityOf, campaignOf, carried, carry, closeTalk, cue, holds, memberOf, news, practise, rulesOf, runScript, setFlag, showLine, statsOf } from './story.ts';

const STEP = 10;
export const ACT_TICKS = 46;
/** What a full clock holds, and how much of it a segment is. */
const FULL = 100, SEGMENT = 10;

export type Ability = ReturnType<typeof abilityOf>;
/** An ability as this unit has it: better for practice, if it is one of the party. */
export const skillOf = (world: World, u: Unit, id: string): Ability => abilityOf(contentIn(world), id, u.foe ? undefined : memberOf(world, u.character));
/** Whether an item does anything when it is thrown in battle. A book does not. */
export const throwable = (content: Content, item: string): boolean => { const it = content.get(ItemKind, item); return it.kind === 'use' && (it.heal > 0 || it.focus > 0 || it.cures || it.revive); };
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

const make = (uid: string, character: string, foe: boolean, at: Point, hp: number, focus: number, poise = 0): Unit => ({
  id: uid, character, foe, hp, focus, ct: 0, x: at.x, y: at.y, fromX: at.x, fromY: at.y, since: -999, facing: foe ? 'down' : 'up', path: [],
  moved: false, acted: false, backX: at.x, backY: at.y, statuses: [], down: false, poseUntil: 0, pose: '', poise, open: false, spent: 0, cast: null,
});

/** Brings in a foe that was waiting, on its own spot or as near as there is room. */
export function summon(world: World, id: string): void {
  const f = world.resource(Fight), content = contentIn(world);
  if (f.id === '' || f.units.some((u) => u.id === id)) return;
  const b = content.get(BattleKind, f.id), grid = fightGrid(world), foe = b.foes.find((x) => x.id === id), spot = grid.spots.get(foe?.at ?? '')?.[0];
  if (foe === undefined || spot === undefined || !holds(world, foe.when)) return;
  // One of ours standing on the spot keeps down what would come up there.
  if (foe.rises && unitAt(world, spot.x, spot.y)?.foe === false) { fx(world, 'kept', spot); return; }
  const at = roomNear(world, spot);
  if (at === undefined) return;
  const s = statsOf(content, foe.character);
  f.units.push(make(id, foe.character, true, at, s.hp, s.focus, content.get(CharacterKind, foe.character).poise));
  fx(world, 'shade', at);
}

/** The nearest tile somebody could stand on and be safe. */
function roomNear(world: World, spot: Point): Point | undefined {
  const grid = fightGrid(world);
  let at: Point | undefined;
  for (let y = 0; y < grid.height; y++) for (let x = 0; x < grid.width; x++) if (grid.open(x, y) && grid.tile(x, y).becomes === '' && unitAt(world, x, y) === undefined && (at === undefined || distance(spot, { x, y }) < distance(spot, at))) at = { x, y };
  return at;
}

export function startFight(world: World, id: string): void {
  const content = contentIn(world);
  const b = content.get(BattleKind, id);
  const grid = gridOf(content, b.map);
  const f = world.resource(Fight);
  const spots = grid.spots.get('party') ?? [];
  const units: Unit[] = world.resource(Story).party.flatMap((m, i) => {
    const at = spots[i];
    // Nobody misses a battle for being hurt: they come back on their feet, barely.
    return at === undefined ? [] : [make(m.id, m.id, false, at, Math.max(1, m.hp), statsOf(content, m.id, m).focus)];
  });
  for (const foe of b.foes) {
    const at = grid.spots.get(foe.at)?.[0];
    if (at === undefined || foe.later || !holds(world, foe.when)) continue;
    const s = statsOf(content, foe.character);
    units.push(make(foe.id, foe.character, true, at, s.hp, s.focus, content.get(CharacterKind, foe.character).poise));
  }
  for (const u of units) {
    const other = units.filter((o) => o.foe !== u.foe).sort((a, c) => distance(u, a) - distance(u, c))[0];
    if (other !== undefined) u.facing = toward(u, other);
  }
  Object.assign(f, { id, units, turn: -1, phase: 'clock', until: world.tick + 40, rounds: 0, depth: world.resource(Script).stack.length, spoken: [], beats: [], pending: [], ground: [], practised: [], landing: false, bag: world.resource(Story).bag.map((x) => ({ ...x })), fx: [], plan: null, banner: b.name, bannerUntil: world.tick + 110 });
  if (b.before !== '') runScript(world, `scene/${b.before}`);
}

/** What a won battle gives. */
function spoils(world: World, id: string): void {
  const b = contentIn(world).get(BattleKind, id), luck = world.stream('loot');
  const gold = b.gold + (b.goldMore > 0 ? luck.int(0, b.goldMore) : 0);
  if (gold > 0) { world.resource(Story).gold += gold; news(world, 'gold', '', gold); }
  for (const l of b.loot) {
    if (!holds(world, l.when) || (l.chance < 1 && !luck.chance(l.chance))) continue;
    carry(world, l.item, l.n);
    news(world, 'item', l.item, l.n);
  }
}

function endFight(world: World, won: boolean, again = false): void {
  const f = world.resource(Fight), content = contentIn(world);
  const id = f.id;
  // Another try is the same battle over again, so what was done in this one is not practice.
  if (!again) for (const p of f.practised) { const m = memberOf(world, p.id); if (m !== undefined) practise(world, m, p.ability); }
  if (won) {
    for (const u of f.units) {
      const m = u.foe ? undefined : world.resource(Story).party.find((x) => x.id === u.character);
      if (m !== undefined) m.hp = Math.max(1, u.down ? 1 : u.hp);
    }
    setFlag(world, `won:${id}`);
    spoils(world, id);
    const win = content.get(BattleKind, id).win;
    if (win !== '') runScript(world, `scene/${win}`);
  } else if (!again) {
    for (const m of world.resource(Story).party) m.hp = 1;
    setFlag(world, `lost:${id}`);
    // What was to follow the battle was for winning it. A defeat has its own scene.
    world.resource(Script).stack = [];
    closeTalk(world);
    runScript(world, `scene/${content.get(BattleKind, id).lose}`);
  }
  Object.assign(f, { id: '', units: [], turn: -1, phase: 'clock', fx: [], plan: null, landing: false, banner: '', pending: [], ground: [] });
  world.resource(Field).heldDir = '';
}

/** Fights the same battle again from its start, rested, with what was in the bag then. */
export function retryFight(world: World): void {
  const f = world.resource(Fight);
  if (f.phase !== 'lost') return;
  for (const m of world.resource(Story).party) m.hp = statsOf(contentIn(world), m.id, m).hp;
  const id = f.id;
  world.resource(Story).bag = f.bag.map((x) => ({ ...x }));
  endFight(world, false, true);
  startFight(world, id);
  // The scene before it has been seen.
  world.resource(Script).stack = world.resource(Script).stack.filter((s) => s.src !== `scene/${contentIn(world).get(BattleKind, id).before}`);
}

// --- The ground -----------------------------------------------------------------------------------------------------

/** The battlefield as it is now. */
export const fightGrid = (world: World): Grid => { const c = contentIn(world), f = world.resource(Fight); return changedGrid(c, gridOf(c, c.get(BattleKind, f.id).map), f.ground); };

/** Turns a tile into another. Whoever it can no longer hold is hurt, and scrambles to the nearest safe tile. */
function change(world: World, p: Point, tile: string): void {
  const f = world.resource(Fight);
  f.ground = [...f.ground.filter((g) => g.x !== p.x || g.y !== p.y), { x: p.x, y: p.y, tile }];
  fx(world, 'smash', p);
  cue(world, 'smash');
  if (fightGrid(world).open(p.x, p.y)) return;
  for (const u of f.units.filter((o) => o.x === p.x && o.y === p.y && (!o.down || !o.foe))) {
    const to = roomNear(world, u);
    if (to !== undefined) Object.assign(u, { fromX: u.x, fromY: u.y, x: to.x, y: to.y, since: world.tick });
    if (!u.down) hurt(world, u, rulesOf(contentIn(world)).pitFall);
  }
}

/** Cracked ground gives way, if that is what this is. */
function giveWay(world: World, p: Point): boolean {
  const { becomes } = fightGrid(world).tile(p.x, p.y);
  if (becomes !== '') change(world, p, becomes);
  return becomes !== '';
}

/** `do "ground"`: every tile of a spot turns into another. */
export function changeGround(world: World, spot: string, tile: string): void {
  if (world.resource(Fight).id === '') return;
  for (const p of fightGrid(world).spots.get(spot) ?? []) change(world, p, tile);
}

export interface Soon { text: string; /** Turns to go after this one. */ left: number; /** Where foes come up. */ rising: Point[]; /** Ground that will not be there. */ going: Point[]; /** Every tile it touches. */ tiles: Point[] }

/** What has been announced and is still to come. */
export function soon(world: World): Soon[] {
  const f = world.resource(Fight), content = contentIn(world);
  if (f.id === '' || f.pending.length === 0) return [];
  const b = content.get(BattleKind, f.id), grid = fightGrid(world), at = (s: string): Point[] => grid.spots.get(s) ?? [];
  return f.pending.map((p) => {
    const steps = b.beats[p.beat] === undefined ? [] : allSteps(content, b.beats[p.beat]!.steps);
    const foes = b.foes.filter((x) => steps.some((s) => s.verb === 'summon' && s.a === x.id) && holds(world, x.when)), ground = steps.filter((s) => s.verb === 'ground');
    const rising = foes.filter((x) => x.rises).flatMap((x) => at(x.at).slice(0, 1)), going = ground.filter((s) => { const t = content.get(TileKind, s.b); return !t.walk || t.becomes !== ''; }).flatMap((s) => at(s.a));
    return { text: b.beats[p.beat]?.warn ?? '', left: Math.max(0, p.turn - f.rounds), rising, going, tiles: [...foes.flatMap((x) => at(x.at).slice(0, 1)), ...ground.flatMap((s) => at(s.a))] };
  });
}

// --- Moving ---------------------------------------------------------------------------------------------------------

/** Whether somebody can stop others from walking by. Not while open, stunned or building up a spell. */
const watchful = (content: Content, u: Unit): boolean => !u.down && !u.open && u.cast === null && !u.statuses.some((s) => content.get(StatusKind, s.id).stun);

/** The ground a unit holds: the tile ahead and one at each side, never behind. Some abilities hold more, and so does a height. A foe's walk ends there. */
export function heldBy(world: World, u: Unit, facing = u.facing, at: Point = u): Point[] {
  const content = contentIn(world), grid = fightGrid(world);
  if (!watchful(content, u)) return [];
  const d = DIRS[facing] ?? DIRS['down']!, s = { x: -d.y, y: d.x }, here = grid.ground(at.x, at.y);
  const tile = (ahead: number, aside: number): Point => ({ x: at.x + d.x * ahead + s.x * aside, y: at.y + d.y * ahead + s.y * aside });
  const knows = new Set(unitAbilities(world, u).map((id) => content.get(AbilityKind, id).controls));
  const can = (p: Point): boolean => grid.open(p.x, p.y) && grid.ground(p.x, p.y) - here <= 1 && here - grid.ground(p.x, p.y) <= 3;
  const out = [tile(1, 0), tile(0, 1), tile(0, -1)];
  if (knows.has('corners')) out.push(tile(1, 1), tile(1, -1));
  const second = tile(2, 0);
  if (can(out[0]!) && (knows.has('ahead') || here > grid.ground(second.x, second.y))) out.push(second);
  return out.filter(can);
}

const keyOf = (p: Point): number => p.y * 1024 + p.x;
/** Every tile held against a unit. */
export const heldAgainst = (world: World, u: Unit): Set<number> => new Set(world.resource(Fight).units.filter((o) => o.foe !== u.foe).flatMap((o) => heldBy(world, o).map(keyOf)));
export const isHeld = (held: ReadonlySet<number>, p: Point): boolean => held.has(keyOf(p));

export interface Reach extends Point { cost: number; from: Reach | undefined }

/** Every tile a unit can walk to, with the way there. Friends are passed through, not stopped on. Held ground ends the walk. */
export function reach(world: World, u: Unit): Reach[] {
  const content = contentIn(world);
  const grid = fightGrid(world);
  const s = fightStats(world, u), held = heldAgainst(world, u);
  const best = new Map<number, Reach>();
  const open: Reach[] = [{ x: u.x, y: u.y, cost: 0, from: undefined }];
  best.set(u.y * 1024 + u.x, open[0]!);
  while (open.length > 0) {
    open.sort((a, b) => a.cost - b.cost);
    const p = open.shift()!;
    if (p.from !== undefined && isHeld(held, p)) continue;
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
  Object.assign(u, { backX: u.x, backY: u.y, path: wayTo(to), moved: true, spent: u.spent + walkTime(world, to.cost) });
  world.resource(Fight).phase = 'moving';
}

/** Whether a move can still be taken back: nothing has been done with the turn, nobody struck on the way, and the ground did not give way. */
export const canGoBack = (u: Unit): boolean => u.moved && u.backX >= 0 && !u.acted && (u.x !== u.backX || u.y !== u.backY);

/** Takes back a move, until something has been done with the turn. */
export function moveBack(world: World): void {
  const f = world.resource(Fight), u = currentUnit(world);
  if (f.phase !== 'command' || u === undefined || !canGoBack(u)) return;
  Object.assign(u, { x: u.backX, y: u.backY, fromX: u.backX, fromY: u.backY, since: -999, moved: false, spent: 0 });
}

// --- Acting ---------------------------------------------------------------------------------------------------------

/** Why a unit cannot use an ability now, or "" when it can. The page shows the reason as it is. */
export function whyNot(world: World, u: Unit, id: string): '' | 'focus' | 'partner' | 'bond' | 'moved' {
  const a = skillOf(world, u, id);
  if (a.charge > 0 && u.moved && (u.x !== u.backX || u.y !== u.backY)) return 'moved';
  if (a.cost > u.focus) return 'focus';
  if (a.partner !== null) {
    const other = world.resource(Fight).units.find((x) => !x.foe && !x.down && x.character === a.partner);
    if (Math.max(memberOf(world, u.character)?.bond ?? 0, memberOf(world, a.partner)?.bond ?? 0) < a.bond) return 'bond';
    if (other === undefined || distance(u, other) > rulesOf(contentIn(world)).duetReach) return 'partner';
  }
  return '';
}


/** Tiles an ability may be aimed at from a place. */
export function targetsFrom(world: World, u: Unit, id: string, from: Point = u): Point[] {
  const a = skillOf(world, u, id), grid = fightGrid(world), here = grid.ground(from.x, from.y), straight = a.charge > 0 || a.shape === 'line';
  // A shot or a spell carries farther from a height.
  const more = a.range > 1 && !straight && !helps(a) ? rulesOf(contentIn(world)).heightRange : 0, far = a.range + more;
  const out: Point[] = [];
  for (let y = from.y - far; y <= from.y + far; y++) {
    for (let x = from.x - far; x <= from.x + far; x++) {
      const d = Math.abs(x - from.x) + Math.abs(y - from.y);
      if (d > a.range + Math.max(0, Math.min(more, here - grid.ground(x, y))) || d < a.minRange || (straight && x !== from.x && y !== from.y) || !grid.inside(x, y) || (!grid.open(x, y) && unitAt(world, x, y) === undefined)) continue;
      if (Math.abs(grid.ground(x, y) - grid.ground(from.x, from.y)) > a.climb) continue;
      if (a.charge > 0 && !clearRun(world, u, from, { x, y })) continue;
      out.push({ x, y });
    }
  }
  return out;
}

/** Whether somebody can run from a place to the tile before another, in a straight line. Anyone in the way stops it, and so does held ground. */
function clearRun(world: World, u: Unit, from: Point, to: Point): boolean {
  const grid = fightGrid(world), jump = fightStats(world, u).jump, held = heldAgainst(world, u), d = DIRS[toward(from, to)]!, n = distance(from, to) - 1;
  for (let i = 1; i <= n; i++) {
    const x = from.x + d.x * i, y = from.y + d.y * i;
    if (!grid.open(x, y) || unitAt(world, x, y) !== undefined || Math.abs(grid.ground(x, y) - grid.ground(x - d.x, y - d.y)) > jump || (i < n && isHeld(held, { x, y }))) return false;
  }
  return true;
}

/** The tiles an ability aimed at a tile would touch. */
export function tilesHit(world: World, u: Unit, id: string, x: number, y: number, from: Point = u): Point[] {
  const a = skillOf(world, u, id), grid = fightGrid(world), out: Point[] = [];
  if (a.shape === 'blast') {
    for (let ty = y - a.area; ty <= y + a.area; ty++) for (let tx = x - a.area; tx <= x + a.area; tx++) if (Math.abs(tx - x) + Math.abs(ty - y) <= a.area) out.push({ x: tx, y: ty });
    return out;
  }
  const d = DIRS[toward(from, { x, y })]!, here = grid.ground(from.x, from.y), can = (p: Point): boolean => grid.open(p.x, p.y) && Math.abs(grid.ground(p.x, p.y) - here) <= a.climb;
  if (a.shape === 'arc') return [{ x, y }, { x: x + d.y, y: y + d.x }, { x: x - d.y, y: y - d.x }].filter(can);
  for (let i = 1; i <= a.range; i++) { const p = { x: from.x + d.x * i, y: from.y + d.y * i }; if (!can(p)) break; out.push(p); }
  return out;
}

const helps = (a: Ability): boolean => a.kind === 'mend' || a.kind === 'aid';

/** Everyone an ability aimed at a tile would touch. */
export function struck(world: World, u: Unit, id: string, x: number, y: number, from: Point = u): Unit[] {
  const a = skillOf(world, u, id), tiles = new Set(tilesHit(world, u, id, x, y, from).map(keyOf));
  return world.resource(Fight).units.filter((t) => !t.down && tiles.has(keyOf(t)) && (helps(a) ? t.foe === u.foe : t.foe !== u.foe));
}

export interface Forecast { amount: number; chance: number; side: 'front' | 'side' | 'back'; height: number; falls: boolean; helper: string;
  /** What a friend who joins in adds. */ assist: number;
  /** The poise it takes, and whether that leaves them open. */ poise: number; opens: boolean;
  /** The blow is turned aside, and this is what the answer does. */ parried: boolean; answer: number;
  /** Where a push ends, and the harm it does. */ push: '' | 'moves' | 'wall' | 'water' | 'pit' | 'fall'; pushHurt: number }

/** What an ability would do to one target from a place: the numbers the player sees before they commit. */
export function forecast(world: World, u: Unit, id: string, target: Unit, place: Point = u): Forecast {
  const content = contentIn(world), a = skillOf(world, u, id), grid = fightGrid(world);
  const run = a.charge > 0 ? distance(place, target) - 1 : 0, from = run > 0 ? stopOf(place, target) : place;
  const s = fightStats(world, u), o = fightStats(world, target);
  if (helps(a)) {
    const amount = a.kind === 'mend' ? Math.min(o.hp - target.hp, a.power + s.wit) : 0;
    return { amount, chance: 1, side: 'front', height: 0, falls: false, helper: '', assist: 0, poise: 0, opens: false, parried: false, answer: 0, push: '', pushHurt: 0 };
  }
  const height = grid.ground(from.x, from.y) - grid.ground(target.x, target.y);
  const seen = toward(target, from);
  const side = seen === target.facing ? 'front' : seen === OPPOSITE[target.facing] ? 'back' : 'side';
  const strike = a.kind === 'strike', rules = rulesOf(content);
  // A stance answers the first blow: whoever holds one is turned to this attacker, or braced for the charge.
  const close = distance(from, target) === 1;
  const parried = strike && close && a.power > 0 && ((side === 'front' && stanceOf(content, target, 'parry') !== undefined) || (run > 0 && braced(world, u, from) !== undefined));
  if (parried) return { amount: 0, chance: 1, side, height, falls: false, helper: '', assist: 0, poise: 0, opens: false, parried, answer: answerTo(world, braced(world, u, from) ?? target, u), push: '', pushHurt: 0 };
  let amount = a.power + run * a.charge + (strike ? s.might : s.wit) - (strike ? o.guard : Math.floor(o.wit / 2));
  // Somebody open is struck as if from behind, wherever the blow comes from.
  if (strike || target.open) amount *= side === 'back' || target.open ? rules.backBlow : side === 'side' ? rules.sideBlow : 1;
  amount *= 1 + Math.max(-rules.heightMost, Math.min(rules.heightMost, height * rules.heightBlow));
  const chance = strike ? Math.min(1, (target.open ? 1 : side === 'back' ? rules.backChance : side === 'side' ? rules.sideChance : rules.frontChance) - Math.max(0, (o.speed - s.speed) * rules.speedChance)) : 1;
  const hit = a.power === 0 ? 0 : Math.max(1, Math.round(amount));
  const helper = strike && a.partner === null ? helperFor(world, u, target) : undefined;
  const assist = helper === undefined ? 0 : Math.max(1, Math.round((rules.assistPower + fightStats(world, helper).might - o.guard) * (bondBetween(world, u, helper) >= rules.assistTopBond ? rules.assistTopShare : rules.assistShare)));
  const pushed = a.push > 0 && !isBig(content, target) ? shoved(world, target, toward(from, target), a.push) : undefined;
  const into = pushed !== undefined && pushed.end !== 'moves', poise = target.open || target.poise === 0 || a.power === 0 ? 0 : Math.min(target.poise, (strike ? { front: rules.frontPoise, side: rules.sidePoise, back: rules.backPoise }[side] : rules.frontPoise) + (into ? rules.pushPoise : 0));
  return { poise, opens: poise > 0 && poise === target.poise, amount: hit, chance: a.power === 0 ? a.chance : chance, side, height, falls: hit + (pushed?.hurt ?? 0) >= target.hp, helper: helper?.id ?? '', assist, parried: false, answer: 0, push: pushed?.end ?? '', pushHurt: pushed?.hurt ?? 0 };
}

/** The stance somebody holds that does this, if any. */
const stanceOf = (content: Content, u: Unit, what: 'parry' | 'brace'): string | undefined => u.statuses.find((s) => content.get(StatusKind, s.id)[what])?.id;
/** Where a charge at a tile ends: the one before it. */
const stopOf = (from: Point, to: Point): Point => { const d = DIRS[toward(from, to)]!; return { x: to.x - d.x, y: to.y - d.y }; };
/** Whoever is braced, and holds this ground against a unit. */
const braced = (world: World, u: Unit, at: Point): Unit | undefined => world.resource(Fight).units.find((o) => o.foe !== u.foe && !o.down && stanceOf(contentIn(world), o, 'brace') !== undefined && heldBy(world, o).some((p) => p.x === at.x && p.y === at.y));
/** What an answer from a stance does. */
const answerTo = (world: World, by: Unit, to: Unit): number => Math.max(1, rulesOf(contentIn(world)).answerPower + fightStats(world, by).might - fightStats(world, to).guard);

/** Strikes back from a stance, which that uses up. */
function answer(world: World, by: Unit, to: Unit, what: 'parry' | 'brace'): void {
  const id = stanceOf(contentIn(world), by, what), harm = answerTo(world, by, to);
  by.statuses = by.statuses.filter((s) => s.id !== id);
  Object.assign(by, { pose: 'attack', poseUntil: world.tick + 28, facing: toward(by, to) });
  fx(world, what, by);
  fx(world, 'slash', to, '', by);
  cue(world, 'blade');
  hurt(world, to, harm);
}

/** The bond between two of the party, one of whom leads it. */
function bondBetween(world: World, u: Unit, h: Unit): number {
  const lead = world.resource(Story).party[0]?.id;
  return (u.character === lead ? memberOf(world, h.character)?.bond : h.character === lead ? memberOf(world, u.character)?.bond : 0) ?? 0;
}

/** A friend beside an open target joins the blow, if the bond with the leader is there. */
export function helperFor(world: World, u: Unit, target: Unit): Unit | undefined {
  if (u.foe || !target.open) return undefined;
  const need = rulesOf(contentIn(world)).assistBond;
  return world.resource(Fight).units.find((h) => !h.foe && !h.down && h.cast === null && h !== u && distance(h, target) === 1 && bondBetween(world, u, h) >= need);
}

export function fx(world: World, kind: string, at: Point, text = '', from: Point = at): void {
  const f = world.resource(Fight);
  f.fx = [...f.fx.filter((x) => world.tick - x.tick < 120), { kind, x: at.x, y: at.y, text, tick: world.tick, fromX: from.x, fromY: from.y }];
}

function hurt(world: World, t: Unit, amount: number): void {
  t.hp = Math.max(0, t.hp - amount);
  if (amount > 0) spoil(world, t);
  Object.assign(t, { pose: 'hurt', poseUntil: world.tick + 26 });
  fx(world, 'number', t, String(amount));
  if (t.hp > 0) return;
  t.down = true;
  t.statuses = [];
  fx(world, 'fall', t);
  cue(world, t.foe ? 'fall' : 'ally-fall');
}

/** Harm that a script does in a battle: to a foe, to all the "foes", or to somebody in the party, who keeps the last of their health.
 *  False when there is nobody of that name in one. */
export function strike(world: World, who: string, amount: number): boolean {
  const hit = world.resource(Fight).units.filter((u) => !u.down && (who === 'party' ? !u.foe : who === 'foes' ? u.foe : u.id === who));
  for (const u of hit) hurt(world, u, u.foe ? amount : Math.min(amount, u.hp - 1));
  return hit.length > 0;
}

/** Takes some of a foe's poise. With none left it is open: it loses what it was building up, its stance, and its place in the turn order. */
function unsettle(world: World, t: Unit, poise: number): void {
  if (t.down || t.open || t.poise === 0 || poise === 0) return;
  t.poise = Math.max(0, t.poise - poise);
  if (t.poise > 0) return;
  const content = contentIn(world);
  spoil(world, t);
  Object.assign(t, { open: true, ct: Math.min(t.ct, 0), statuses: t.statuses.filter((s) => { const st = content.get(StatusKind, s.id); return !st.parry && !st.brace; }) });
  fx(world, 'open', t);
  cue(world, 'smash');
}

/** Ends what somebody was building up. It has cost them no focus. */
function spoil(world: World, t: Unit): void {
  if (t.cast === null) return;
  t.cast = null;
  fx(world, 'spoiled', t);
}

export function addStatus(world: World, t: Unit, id: string): void {
  if (t.down) return;
  const { turns, stun } = contentIn(world).get(StatusKind, id);
  if (stun) spoil(world, t);
  const has = t.statuses.find((s) => s.id === id);
  if (has !== undefined) has.turns = turns; else t.statuses.push({ id, turns });
  fx(world, 'status', t, id);
}

export function act(world: World, u: Unit, id: string, x: number, y: number): boolean {
  const f = world.resource(Fight);
  if (u.acted || !unitAbilities(world, u).includes(id) || whyNot(world, u, id) !== '') return false;
  const a = skillOf(world, u, id);
  if (!targetsFrom(world, u, id).some((p) => p.x === x && p.y === y)) return false;
  if (struck(world, u, id, x, y).length === 0) return false;
  u.acted = true;
  if (a.build === 0) { u.spent += a.time; land(world, u, id, x, y); return true; }
  // It begins now and lands later, and whoever builds it stands still until then.
  u.moved = true;
  u.cast = { ability: id, x, y, on: unitAt(world, x, y)?.id ?? '' };
  if (x !== u.x || y !== u.y) u.facing = toward(u, { x, y });
  Object.assign(f, { phase: 'acting', until: world.tick + ACT_TICKS, banner: a.name, bannerUntil: world.tick + 50 });
  fx(world, 'cast', u);
  cue(world, 'ward');
  return true;
}

/** What was built up lands: on whoever it was meant for, wherever they have got to, or on the ground it was meant for. */
function landCast(world: World, u: Unit, cast: NonNullable<Unit['cast']>): void {
  const f = world.resource(Fight), on = f.units.find((t) => t.id === cast.on) ?? cast;
  u.cast = null;
  Object.assign(f, { turn: f.units.indexOf(u), landing: true });
  u.spent = skillOf(world, u, cast.ability).time;
  land(world, u, cast.ability, on.x, on.y);
}

function land(world: World, u: Unit, id: string, x: number, y: number): void {
  const content = contentIn(world), f = world.resource(Fight), a = skillOf(world, u, id), hit = struck(world, u, id, x, y);
  const plans = new Map(hit.map((t) => [t, forecast(world, u, id, t)]));
  if (a.charge > 0) {
    const to = stopOf(u, { x, y });
    if (to.x !== u.x || to.y !== u.y) { u.spent += walkTime(world, distance(u, to)); const d = DIRS[toward(u, to)]!, n = distance(u, to), from = { x: u.x, y: u.y }; Object.assign(u, { fromX: u.x, fromY: u.y, x: to.x, y: to.y, since: world.tick }); for (let i = 1; i < n; i++) giveWay(world, { x: from.x + d.x * i, y: from.y + d.y * i }); }
    u.moved = true;
  }
  f.returning = a.returns && u.moved && (u.x !== u.backX || u.y !== u.backY);
  // With nobody left there, nothing is spent.
  if (hit.length > 0) u.focus -= a.cost;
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
  let worked = false;
  for (const t of hit) {
    // Whoever was answered and fell strikes nobody else.
    if (u.down) break;
    const plan = plans.get(t)!;
    if (plan.parried) { const by = a.charge > 0 ? braced(world, u, u) : undefined; answer(world, by ?? t, u, by === undefined ? 'parry' : 'brace'); continue; }
    worked ||= a.kind !== 'mend' && a.power === 0 || a.kind === 'mend' && plan.amount > 0;
    if (a.kind === 'mend') { t.hp += Math.max(0, plan.amount); fx(world, 'mend', t, String(Math.max(0, plan.amount))); }
    else if (a.power > 0) {
      if (!world.stream('fight').chance(plan.chance)) { fx(world, 'miss', t); continue; }
      worked = true;
      hurt(world, t, plan.amount);
      const helper = f.units.find((h) => h.id === plan.helper);
      if (helper !== undefined && !t.down) {
        Object.assign(helper, { pose: 'attack', poseUntil: world.tick + 28, facing: toward(helper, t) });
        fx(world, 'assist', helper);
        hurt(world, t, plan.assist);
        f.until += 14;
      }
    }
    if (a.power > 0) unsettle(world, t, plan.poise);
    if (a.status !== null && world.stream('fight').chance(a.chance)) addStatus(world, t, a.status);
    if (a.push > 0 && !t.down && !isBig(content, t)) shove(world, t, toward(u, t), a.push);
  }
  if (worked && !u.foe) f.practised.push({ id: u.character, ability: id });
}

/** Where a push would take somebody, how it would end, and the harm it would do. */
function shoved(world: World, t: Unit, dir: string, tiles: number): { x: number; y: number; end: 'moves' | 'wall' | 'water' | 'pit' | 'fall'; hurt: number } {
  const d = DIRS[dir]!, grid = fightGrid(world), rules = rulesOf(contentIn(world));
  let x = t.x, y = t.y;
  for (let i = 0; i < tiles; i++) {
    const nx = x + d.x, ny = y + d.y;
    if (grid.tile(nx, ny).water) return { x, y, end: 'water', hurt: rules.pushWater };
    if (grid.tile(nx, ny).pit || grid.tile(nx, ny).becomes !== '') return { x, y, end: 'pit', hurt: rules.pitFall };
    const rise = grid.ground(nx, ny) - grid.ground(x, y);
    if (!grid.open(nx, ny) || unitAt(world, nx, ny) !== undefined || rise > 1) return { x, y, end: 'wall', hurt: rules.pushWall };
    x = nx; y = ny;
    if (-rise >= rules.fallFrom) return { x, y, end: 'fall', hurt: -rise * rules.pushFall };
  }
  return { x, y, end: 'moves', hurt: 0 };
}

function shove(world: World, t: Unit, dir: string, tiles: number): void {
  const to = shoved(world, t, dir, tiles);
  if (to.x !== t.x || to.y !== t.y) Object.assign(t, { fromX: t.x, fromY: t.y, x: to.x, y: to.y, since: world.tick });
  if (to.end === 'water') { fx(world, 'water', { x: t.x + DIRS[dir]!.x, y: t.y + DIRS[dir]!.y }); cue(world, 'water'); }
  if (to.end === 'pit') giveWay(world, { x: t.x + DIRS[dir]!.x, y: t.y + DIRS[dir]!.y });
  if (to.hurt > 0) hurt(world, t, to.hurt);
}

/** Who an item thrown at a tile would reach: whoever stands there, or lies there with nobody on top of them. */
export function catcher(world: World, item: string, x: number, y: number): Unit | undefined {
  const here = world.resource(Fight).units.filter((o) => o.x === x && o.y === y), standing = here.find((o) => !o.down);
  if (standing !== undefined) return standing.foe ? undefined : standing;
  return contentIn(world).get(ItemKind, item).revive ? here.find((o) => !o.foe) : undefined;
}

export function throwItem(world: World, u: Unit, item: string, x: number, y: number): boolean {
  if (u.acted || carried(world, item) === 0) return false;
  const it = contentIn(world).get(ItemKind, item), f = world.resource(Fight);
  const t = catcher(world, item, x, y);
  if (!throwable(contentIn(world), item) || t === undefined || distance(u, t) > rulesOf(contentIn(world)).throwReach) return false;
  const max = fightStats(world, t);
  carry(world, item, -1);
  if (t.down) { t.down = false; t.ct = 0; }
  if (it.heal > 0) { const n = Math.min(it.heal, max.hp - t.hp); t.hp += n; fx(world, 'mend', t, String(n)); }
  if (it.focus > 0) { t.focus = Math.min(max.focus, t.focus + it.focus); fx(world, 'ward', t); }
  if (it.cures) t.statuses = t.statuses.filter((s) => contentIn(world).get(StatusKind, s.id).good);
  u.acted = true;
  u.spent += rulesOf(contentIn(world)).itemTime;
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
  u.spent += rulesOf(content).wordTime;
  f.banner = `“${content.get(WordKind, word).name}”`;
  f.bannerUntil = world.tick + 80;
  f.phase = 'acting';
  f.until = world.tick + ACT_TICKS;
  fx(world, 'word', u, content.get(WordKind, word).name);
  cue(world, 'speak');
  const at = b.pleas.findIndex((p) => p.word === word && holds(world, p.when));
  const plea = b.pleas[at];
  const again = f.spoken.includes(word);
  if (!again) f.spoken.push(word);
  if (plea === undefined || again) { showLine(world, '', b.silence || campaignOf(world).silence); return true; }
  setFlag(world, `spoke:${f.id}/${word}`);
  for (const t of f.units.filter((x) => x.foe && !x.down && (plea.foe === '' || x.id === plea.foe))) {
    if (plea.hurt > 0) hurt(world, t, plea.hurt);
    if (plea.status !== null) addStatus(world, t, plea.status);
    // The right word takes all of it.
    unsettle(world, t, t.poise);
  }
  if (plea.text !== '') showLine(world, plea.foe === '' ? '' : f.units.find((x) => x.id === plea.foe)?.character ?? '', plea.text);
  runScript(world, `plea/${f.id}/${at}`);
  return true;
}

/** Segments it takes to walk ground of this cost. */
export const walkTime = (world: World, cost: number): number => Math.ceil(cost * rulesOf(contentIn(world)).walkTime);

/** Segments until a unit is next heard from, if its turn ended now: its next turn, or the landing of what it is building up. */
export function turnTime(world: World, u: Unit, more = 0): number {
  const rules = rulesOf(contentIn(world));
  return u.cast !== null ? skillOf(world, u, u.cast.ability).build + u.spent : Math.max(rules.leastTime, rules.restTime + u.spent + more);
}

export function endTurn(world: World, facing = '', lost = false): void {
  const f = world.resource(Fight), u = currentUnit(world);
  if (u === undefined) return;
  if (facing in DIRS) u.facing = facing;
  // Cracked ground holds for a step, and not for a stop.
  if (!u.down) giveWay(world, u);
  // A turn lost to a status is a whole clock lost.
  u.ct = lost ? 0 : FULL - SEGMENT * turnTime(world, u);
  Object.assign(u, { moved: false, acted: false, spent: 0 });
  Object.assign(f, { landing: false, returning: false, turn: -1, phase: 'clock', until: world.tick + 6, plan: null });
}

export interface Coming { unit: Unit; /** Something built up lands then. It is not a turn. */ cast: boolean }

/** What comes next, soonest first, for the turn order strip. `choice` is what the unit whose turn it is thinks of doing. */
export function order(world: World, choice: { ability?: string; walk?: number } = {}, count = 7): Coming[] {
  const f = world.resource(Fight), rules = rulesOf(contentIn(world)), now = currentUnit(world);
  const live = f.units.filter((u) => !u.down).map((u) => ({ u, ct: u.ct, speed: fightStats(world, u).speed, cast: u.cast?.ability ?? '' }));
  const out: Coming[] = [];
  const own = live.find((x) => x.u === now);
  if (own !== undefined) {
    out.push({ unit: own.u, cast: f.landing });
    const a = choice.ability === undefined ? undefined : skillOf(world, own.u, choice.ability), walk = walkTime(world, choice.walk ?? 0);
    if (a !== undefined && a.build > 0) { own.cast = choice.ability!; own.ct = FULL - SEGMENT * (own.u.spent + a.build); }
    else own.ct = FULL - SEGMENT * turnTime(world, own.u, walk + (a?.returns === true ? own.u.spent : 0) + (own.u.acted || f.landing ? 0 : a?.time ?? rules.usualTime));
  }
  while (out.length < count && live.length > 0) {
    const next = live.reduce((a, b) => ((FULL - b.ct) / b.speed < (FULL - a.ct) / a.speed ? b : a));
    const time = Math.max(0, (FULL - next.ct) / next.speed);
    for (const x of live) x.ct += time * x.speed;
    out.push({ unit: next.u, cast: next.cast !== '' });
    next.ct = next.cast === '' ? 0 : FULL - SEGMENT * Math.max(rules.leastTime, rules.restTime + skillOf(world, next.u, next.cast).time);
    next.cast = '';
  }
  return out;
}

// --- The foes' turns ------------------------------------------------------------------------------------------------

interface Plan { to: Reach; ability: string; x: number; y: number; score: number }

/** Picks the best thing to do from everywhere the unit can reach. `also` adds what else a player would weigh about a place and an ability there. */
export function bestPlan(world: World, u: Unit, also: (to: Point, ability: string) => number = () => 0): Plan | undefined {
  const content = contentIn(world), f = world.resource(Fight), rules = rulesOf(content);
  let best: Plan | undefined;
  const tiles = reach(world, u);
  const others = f.units.filter((o) => !o.down && o.foe !== u.foe);
  const usable = unitAbilities(world, u).filter((id) => whyNot(world, u, id) === '' && skillOf(world, u, id).partner === null);
  const here = tiles.find((t) => t.from === undefined)!, grid = fightGrid(world), coming = soon(world);
  const same = (a: Point) => (b: Point): boolean => a.x === b.x && a.y === b.y;
  for (const to of tiles) {
    const near = Math.min(...others.map((o) => distance(to, o)));
    // Nobody stops on ground that is about to go, and ours like to stand where something would come up.
    const footing = (grid.tile(to.x, to.y).becomes !== '' || coming.some((c) => c.left <= others.length && c.going.some(same(to))) ? -rules.pitFall : 0) + (!u.foe && coming.some((c) => c.rising.some(same(to))) ? 4 : 0);
    for (const id of usable) {
      const a = skillOf(world, u, id);
      if (a.charge > 0 && to !== here) continue;
      const stance = a.status !== null && a.kind === 'aid' && (content.get(StatusKind, a.status).parry || content.get(StatusKind, a.status).brace);
      for (const p of targetsFrom(world, u, id, to)) {
        let score = 0;
        const self = a.area >= Math.abs(p.x - to.x) + Math.abs(p.y - to.y);
        for (const t of struck(world, u, id, p.x, p.y, to)) {
          if (t === u && !self) continue;
          const c = forecast(world, u, id, t, to);
          if (a.kind === 'mend') score += c.amount >= 6 ? c.amount * 1.1 : -4;
          // A stance is for when somebody is near enough to walk into it.
          else if (stance) score += near <= 2 ? 3 : -4;
          else if (a.kind === 'aid') score += a.status !== null && t.statuses.some((s) => s.id === a.status) ? -4 : 5;
          else if (c.parried) score -= c.answer;
          else score += Math.min(c.amount, t.hp) * c.chance + (c.falls ? 14 : 0) + (c.opens ? 4 : 0) + c.pushHurt * c.chance + (a.status !== null && !t.statuses.some((s) => s.id === a.status) ? 4 : 0);
        }
        if (score <= 0) continue;
        score += footing;
        // What takes long has to be worth it, and what builds up may be spoiled.
        score *= (rules.restTime + rules.usualTime) / (rules.restTime + a.time + a.build) * (a.build > 0 ? 0.85 : 1);
        // Reach is safety; walking far for nothing is not.
        score += (a.returns ? 1.5 : a.range > 1 ? near * 0.4 : 0) - to.cost * 0.15 - a.cost * 0.2 + also(to, id);
        if (best === undefined || score > best.score) best = { to, ability: id, x: p.x, y: p.y, score };
      }
    }
  }
  if (best !== undefined || others.length === 0) return best;
  // Nobody in reach: close in by the way on foot, so walls are walked round and not stared at.
  const closest = nearestWay(world, u, tiles.filter((t) => t === here || grid.tile(t.x, t.y).becomes === ''));
  return closest === undefined ? undefined : { to: closest, ability: '', x: 0, y: 0, score: 0 };
}

function nearestWay(world: World, u: Unit, tiles: Reach[]): Reach | undefined {
  const grid = fightGrid(world), jump = fightStats(world, u).jump;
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
  if (u.open) { u.open = false; u.poise = contentIn(world).get(CharacterKind, u.character).poise; }
  u.focus = Math.min(fightStats(world, u).focus, u.focus + rulesOf(content).focusBack);
  let stunned = false;
  for (const s of u.statuses) {
    const st = content.get(StatusKind, s.id);
    if (st.hurt > 0) hurt(world, u, st.hurt);
    if (st.hurt < 0) { const n = Math.min(-st.hurt, fightStats(world, u).hp - u.hp); u.hp += n; if (n > 0) fx(world, 'mend', u, String(n)); }
    stunned ||= st.stun;
    s.turns--;
  }
  u.statuses = u.statuses.filter((s) => s.turns > 0);
  if (u.down || stunned) { endTurn(world, '', true); f.until = world.tick + 30; return; }
  f.phase = u.foe ? 'thinking' : 'command';
  f.until = world.tick + 22;
  if (!u.foe) cue(world, 'turn');
}

/** Some steps, with those of the scenes they play. */
export function allSteps(content: Content, steps: readonly Step[], seen: readonly string[] = []): Step[] {
  return steps.flatMap((s) => (s.verb === 'scene' && !seen.includes(s.a) && content.has(SceneKind, s.a) ? allSteps(content, content.get(SceneKind, s.a).steps, [...seen, s.a]) : [s]));
}
/** The foes some steps bring in. */
export const summonedBy = (content: Content, steps: readonly Step[]): string[] => allSteps(content, steps).filter((s) => s.verb === 'summon').map((s) => s.a);

/** Whether a beat is due that brings in a foe who can still come. */
function helpComing(world: World): boolean {
  const f = world.resource(Fight), content = contentIn(world), b = content.get(BattleKind, f.id);
  const canCome = (id: string): boolean => b.foes.some((x) => x.id === id && holds(world, x.when)) && !f.units.some((u) => u.id === id);
  // What is only announced can be beaten to it.
  return b.beats.some((x, i) => x.after === 0 && !f.beats.includes(i) && holds(world, x.when) && summonedBy(content, x.steps).some(canCome));
}

function hasWon(world: World): boolean {
  const f = world.resource(Fight), b = contentIn(world).get(BattleKind, f.id);
  const target = b.foes.find((x) => x.id === b.target), unit = f.units.find((u) => u.foe && u.id === b.target);
  if (unit !== undefined) return unit.down;
  // A target who has yet to arrive has not fallen.
  if (target !== undefined && target.later && holds(world, target.when)) return false;
  return f.units.every((u) => !u.foe || u.down) && !helpComing(world);
}

function settled(world: World): boolean {
  const f = world.resource(Fight);
  const won = hasWon(world);
  const lost = f.units.every((u) => u.foe || u.down);
  if (!won && !lost) return false;
  Object.assign(f, { phase: won ? 'won' : 'lost', until: world.tick + 110, turn: -1, banner: '' });
  cue(world, won ? 'victory' : 'defeat');
  return true;
}

/** Starts the next thing that happens in this battle, if its time has come. */
function beat(world: World): boolean {
  const f = world.resource(Fight), { beats } = contentIn(world).get(BattleKind, f.id);
  const due = f.pending.find((p) => f.rounds >= p.turn);
  if (due !== undefined) {
    f.pending = f.pending.filter((p) => p !== due);
    runScript(world, `beat/${f.id}/${due.beat}`);
    return true;
  }
  const at = beats.findIndex((b, i) => !f.beats.includes(i) && holds(world, b.when));
  if (at < 0) return false;
  f.beats.push(at);
  const { after, warn } = beats[at]!;
  if (after > 0) {
    f.pending.push({ beat: at, turn: f.rounds + after });
    if (warn !== '') Object.assign(f, { banner: warn, bannerUntil: world.tick + 130, until: world.tick + 70 });
    cue(world, 'ward');
    return true;
  }
  runScript(world, `beat/${f.id}/${at}`);
  return true;
}

export function fightTick(world: World): void {
  const f = world.resource(Fight);
  if (f.id === '') return;
  const now = world.tick, u = currentUnit(world);
  switch (f.phase) {
    case 'clock': {
      if (now < f.until || settled(world) || beat(world)) return;
      const live = f.units.filter((x) => !x.down).map((x) => ({ x, speed: fightStats(world, x).speed }));
      const next = live.reduce((a, b) => ((FULL - b.x.ct) / b.speed < (FULL - a.x.ct) / a.speed ? b : a));
      const ticks = Math.max(0, Math.ceil((FULL - next.x.ct) / next.speed));
      for (const l of live) l.x.ct += ticks * l.speed;
      next.x.ct = FULL;
      if (next.x.cast !== null) landCast(world, next.x, next.x.cast); else beginTurn(world, next.x);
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
        // Ground that gives way behind somebody leaves no way back.
        if (giveWay(world, { x: u.fromX, y: u.fromY })) u.backX = -1;
        return;
      }
      // Whoever is braced strikes first at somebody who steps onto their ground.
      const by = u.x !== u.backX || u.y !== u.backY ? braced(world, u, u) : undefined;
      if (by !== undefined) {
        answer(world, by, u, 'brace');
        Object.assign(u, { backX: u.x, backY: u.y });
        if (u.down) { Object.assign(f, { phase: 'acting', until: now + ACT_TICKS, plan: null }); return; }
      }
      if (!u.foe) { f.phase = 'command'; return; }
      // Back from a blow: it turns to face whoever is nearest.
      if (u.acted) { const near = f.units.filter((o) => !o.foe && !o.down).sort((a, b) => distance(u, a) - distance(u, b))[0]; if (near !== undefined) u.facing = toward(u, near); }
      const plan = f.plan;
      f.plan = null;
      if (plan === null || plan.ability === '' || !act(world, u, plan.ability, plan.x, plan.y)) { endTurn(world); f.until = now + 12; }
      return;
    }
    case 'acting':
      if (now < f.until) return;
      if (settled(world)) return;
      if (u === undefined) { f.phase = 'clock'; return; }
      if (f.returning) {
        f.returning = false;
        const to = u.down ? undefined : reach(world, u).find((r) => r.x === u.backX && r.y === u.backY);
        if (to !== undefined) { begin(world, u, to); return; }
      }
      // Somebody of ours still has a way to face to choose.
      if (u.down || u.foe || f.landing) endTurn(world); else f.phase = 'command';
      return;
    case 'won': if (now >= f.until) endFight(world, true); return;
    case 'lost': if (now >= f.until && contentIn(world).get(BattleKind, f.id).lose !== '') endFight(world, false); return;
    default: return;
  }
}
