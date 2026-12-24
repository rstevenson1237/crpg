// Walking about: the party a tile at a time, its followers behind it, and the people and things of the map.

import { type World } from 'display-engine/core';
import { PropKind, WeatherKind } from './kinds.ts';
import { DIRS, gridOf, pathTo, toward, type Placed } from './map.ts';
import { startFight } from './fight.ts';
import { Atlas, Clock, contentIn, Field, Story, type Walker } from './state.ts';
import { passTime, turnWeather } from './clock.ts';
import { arrive, cue, holds, homeOf, news, rulesOf, showLine, runScript, setFlag, startTalk } from './story.ts';

/** Ticks to walk one tile. The page draws the way between. */
export const WALK = 11;
const CLIMB = 1;
/** How far somebody who wanders goes from their place. */
const ROAM = 2;

export const walking = (world: World, w: Walker): boolean => world.tick < w.since + WALK;

export function stepTo(world: World, w: Walker, x: number, y: number): void {
  w.facing = toward(w, { x, y });
  Object.assign(w, { fromX: w.x, fromY: w.y, x, y, since: world.tick });
}

/** Whether a thing is hidden, and nobody has found it yet. */
export const unseen = (world: World, p: Placed): boolean => p.def.hidden && !world.resource(Story).flags.includes(`found:${p.key}`);

/** The things of this map that are there now, with where they stand. Those nobody has found are left out, unless `all`. */
export function thingsHere(world: World, all = false): (Placed & { walker: Walker })[] {
  const f = world.resource(Field);
  const grid = gridOf(contentIn(world), f.map);
  return f.things.flatMap((w) => {
    const placed = grid.things.find((p) => p.id === w.id);
    if (placed === undefined || !holds(world, placed.def.when)) return [];
    // A thing done with leaves, unless it says what it looks like after.
    if ((spent(world, placed) && placed.def.after === '') || (!all && unseen(world, placed))) return [];
    return [{ ...placed, x: w.x, y: w.y, walker: w }];
  });
}

export const spent = (world: World, p: Placed): boolean => (p.def.once || p.def.trap) && world.resource(Story).flags.includes(`done:${p.key}`);

/** What a thing looks like now. */
export const propNow = (world: World, p: Placed): string => (spent(world, p) ? p.def.after : p.def.prop);

/** Whether a thing is in the way. */
export const solid = (world: World, p: Placed): boolean => {
  if (p.def.step) return false;
  if (p.def.look !== '') return p.def.solid;
  const prop = propNow(world, p);
  return p.def.solid && (prop === '' || contentIn(world).get(PropKind, prop).solid);
};

function free(world: World, x: number, y: number, from: { x: number; y: number }, things: readonly Placed[]): boolean {
  const grid = gotGrid(world);
  if (!grid.open(x, y) || Math.abs(grid.ground(x, y) - grid.ground(from.x, from.y)) > CLIMB) return false;
  return !things.some((p) => p.x === x && p.y === y && solid(world, p));
}
const gotGrid = (world: World) => gridOf(contentIn(world), world.resource(Field).map);

/** Keeps the people and things in step with the map, so one that is added, moved or taken out while the game runs follows. */
export function followMap(world: World): void {
  const f = world.resource(Field);
  if (f.map === '') return;
  const want = gotGrid(world).things;
  if (f.things.length === want.length && want.every((p, i) => { const w = f.things[i]!; return w.id === p.id && w.homeX === p.x && w.homeY === p.y; })) return;
  f.things = want.map((p) => {
    const now = f.things.find((w) => w.id === p.id);
    return now !== undefined && now.homeX === p.x && now.homeY === p.y ? now
      : { id: p.id, path: [], homeX: p.x, homeY: p.y, x: p.x, y: p.y, fromX: p.x, fromY: p.y, since: -999, facing: p.def.facing };
  });
}

/** Shows a hidden thing for good. */
function find(world: World, p: Placed): void {
  setFlag(world, `found:${p.key}`);
  news(world, 'found', p.key);
}

/** Finds what somebody in the party notices from here. */
function notice(world: World): void {
  const f = world.resource(Field), range = rulesOf(contentIn(world)).noticeRange;
  for (const p of thingsHere(world, true)) {
    if (p.def.notice !== '' && unseen(world, p) && Math.abs(p.x - f.x) + Math.abs(p.y - f.y) <= range && holds(world, p.def.notice)) find(world, p);
  }
}

/** Looks for hidden things close by. It takes time, whether or not there is anything. */
export function search(world: World): void {
  const f = world.resource(Field), rules = rulesOf(contentIn(world));
  if (walking(world, f)) return;
  const found = thingsHere(world, true).filter((p) => unseen(world, p) && Math.max(Math.abs(p.x - f.x), Math.abs(p.y - f.y)) <= rules.searchRange);
  for (const p of found) find(world, p);
  if (found.length === 0) news(world, 'nothing', '');
  passTime(world, rules.searchMinutes);
  turnWeather(world, (when) => holds(world, when));
}

/** Makes a trap safe, if somebody here knows how. */
function disarm(world: World, p: Placed): void {
  if (p.def.disarm === '' || !holds(world, p.def.disarm)) { news(world, 'trap', p.key); cue(world, 'bump'); return; }
  setFlag(world, `done:${p.key}`);
  news(world, 'disarmed', p.key);
  if (p.def.disarmed !== '') runScript(world, `scene/${p.def.disarmed}`);
}

/** Whether a thing's lock lets the party in. Forcing it opens it too, once the scene for that has run. */
function unlocked(world: World, p: Placed): boolean {
  const open = `open:${p.key}`;
  if (p.def.lock === '' || world.resource(Story).flags.includes(open)) return true;
  if (holds(world, p.def.lock)) { setFlag(world, open); return true; }
  if (p.def.force === '') {
    if (p.def.locked === '') news(world, 'locked', p.key); else showLine(world, '', p.def.locked);
    cue(world, 'bump');
    return false;
  }
  setFlag(world, open);
  // What is inside comes after: the last script begun is the first to run.
  if (p.def.to === '' && p.def.talk === '') { if (p.def.once) setFlag(world, `done:${p.key}`); runScript(world, `thing/${gotGrid(world).id}/${p.id}`); }
  runScript(world, `scene/${p.def.force}`);
  return false;
}

/** Runs a thing: its conversation, or its script. */
function use(world: World, p: Placed): void {
  if (spent(world, p) || !unlocked(world, p)) return;
  if (p.def.to !== '') { arrive(world, p.def.to, p.def.spot); cue(world, 'door'); return; }
  if (p.def.talk !== '') { startTalk(world, p.def.talk, p.id); return; }
  if (p.def.once) setFlag(world, `done:${p.key}`);
  runScript(world, `thing/${gotGrid(world).id}/${p.id}`);
}

/** The thing the party would use now. The page shows it. */
export function facingThing(world: World): Placed | undefined {
  const f = world.resource(Field);
  const d = DIRS[f.facing]!;
  const usable = (p: Placed): boolean => (!p.def.step || p.def.trap) && !spent(world, p) && (p.def.trap || p.def.talk !== '' || p.def.steps.length > 0 || p.def.to !== '');
  const here = thingsHere(world);
  const front = here.find((p) => p.x === f.x + d.x && p.y === f.y + d.y && usable(p));
  if (front !== undefined) return front;
  const grid = gotGrid(world);
  // Across a counter or a table.
  const prop = grid.tile(f.x + d.x, f.y + d.y).prop;
  if (prop !== '' && ['counter', 'table', 'stall'].includes(contentIn(world).get(PropKind, prop).shape)) {
    return here.find((p) => p.x === f.x + 2 * d.x && p.y === f.y + 2 * d.y && usable(p));
  }
  return here.find((p) => p.x === f.x && p.y === f.y && usable(p));
}

export function interact(world: World): void {
  const f = world.resource(Field);
  if (walking(world, f)) return;
  const p = facingThing(world);
  if (p === undefined) return;
  const w = f.things.find((t) => t.id === p.id)!;
  if (p.def.look !== '' && !walking(world, w)) w.facing = toward(w, f);
  if (p.def.trap) disarm(world, p); else use(world, p);
}

/** Moves the party a tile, with each follower stepping where the one before it stood. */
function moveParty(world: World, x: number, y: number): void {
  const f = world.resource(Field);
  let to = { x: f.x, y: f.y };
  stepTo(world, f, x, y);
  for (const w of f.trail) {
    const was = { x: w.x, y: w.y };
    if (to.x !== w.x || to.y !== w.y) stepTo(world, w, to.x, to.y);
    to = was;
  }
  f.steps++;
  f.calm++;
}

/** Marks what the party can see from here on a `travel` map. */
export function look(world: World): void {
  const f = world.resource(Field), grid = gotGrid(world), { travel } = grid.record, weather = world.resource(Clock).weather;
  if (!travel) return;
  const most = weather === '' ? 0 : contentIn(world).get(WeatherKind, weather).sight, sight = most > 0 ? Math.min(most, grid.record.sight) : grid.record.sight;
  const atlas = world.resource(Atlas), size = grid.width * grid.height;
  let page = atlas.maps.find((m) => m.map === f.map);
  if (page === undefined) atlas.maps.push((page = { map: f.map, seen: '' }));
  // A map whose size was edited is seen afresh.
  const seen = page.seen.length === size ? [...page.seen] : Array<string>(size).fill('0');
  for (let y = Math.max(0, f.y - sight); y <= Math.min(grid.height - 1, f.y + sight); y++) {
    for (let x = Math.max(0, f.x - sight); x <= Math.min(grid.width - 1, f.x + sight); x++) {
      if ((x - f.x) * (x - f.x) + (y - f.y) * (y - f.y) <= sight * sight + 1) seen[y * grid.width + x] = '1';
    }
  }
  page.seen = seen.join('');
}

/** Starts a battle on some steps in the wilds. */
function met(world: World): boolean {
  const f = world.resource(Field), grid = gotGrid(world), tile = grid.tileId(f.x, f.y);
  const wilds = grid.record.wilds.filter((w) => w.tile === tile && holds(world, w.when));
  if (wilds.length === 0 || f.calm <= grid.record.quiet) return false;
  const found = wilds.find((w) => world.stream('wild').chance(w.chance));
  if (found === undefined) return false;
  f.calm = 0;
  startFight(world, found.battle);
  return true;
}

function landed(world: World): boolean {
  const f = world.resource(Field);
  const p = thingsHere(world, true).find((q) => q.x === f.x && q.y === f.y && q.def.step && !spent(world, q));
  if (p === undefined) return false;
  // A trap that has gone off is no secret.
  if (p.def.trap) { setFlag(world, `found:${p.key}`); cue(world, 'smash'); }
  use(world, p);
  return true;
}

/** Walks scripted paths. These run while a script waits for them. */
export function walkPaths(world: World): void {
  const f = world.resource(Field);
  if (f.partyPath.length > 0 && !walking(world, f)) { const [x, y] = f.partyPath.splice(0, 2); moveParty(world, x!, y!); }
  for (const w of f.things) if (w.path.length > 0 && !walking(world, w)) { const [x, y] = w.path.splice(0, 2); stepTo(world, w, x!, y!); }
}

/** One tick of free walking. */
export function walkField(world: World): void {
  const f = world.resource(Field);
  if (!f.arrived) {
    f.arrived = true;
    setFlag(world, `been:${f.map}`);
    look(world);
    notice(world);
    const scene = gotGrid(world).record.arrive;
    if (scene !== '') { runScript(world, `scene/${scene}`); return; }
  }
  if (!walking(world, f)) {
    // `steps` counts landings: a tile acts once when stepped on, never while standing on it.
    if (f.since > 0 && world.tick === f.since + WALK) { passTime(world, gotGrid(world).record.minutes); turnWeather(world, (when) => holds(world, when)); look(world); if (landed(world)) return; notice(world); if (met(world)) return; }
    const d = DIRS[f.heldDir];
    if (d !== undefined) {
      f.facing = f.heldDir;
      const x = f.x + d.x, y = f.y + d.y;
      if (free(world, x, y, f, thingsHere(world))) moveParty(world, x, y);
    }
  }
  keepHours(world);
  wander(world);
}

/** People walk to where the hour wants them, a step at a time, and wait when somebody is in the way. */
function keepHours(world: World): void {
  const f = world.resource(Field), here = thingsHere(world), grid = gotGrid(world);
  for (const p of here) {
    const w = p.walker;
    if (p.def.stays.length === 0 || walking(world, w)) continue;
    const home = homeOf(world, grid.things.find((q) => q.id === p.id)!), gone = Math.abs(w.x - home.x) + Math.abs(w.y - home.y);
    if (gone === 0) { if (!p.def.wander && w.since > 0 && world.tick === w.since + WALK) w.facing = home.facing; continue; }
    if (p.def.wander && gone <= ROAM) continue;
    // Around what stands on the map; somebody who may move on is waited for.
    const way = pathTo(w, home, (x, y, fx, fy) => grid.open(x, y) && Math.abs(grid.ground(x, y) - grid.ground(fx, fy)) <= CLIMB && !here.some((q) => q.x === x && q.y === y && q.def.look === '' && solid(world, q)));
    if (way === undefined) { Object.assign(w, { x: home.x, y: home.y, fromX: home.x, fromY: home.y, since: -999, facing: home.facing }); continue; }
    const next = way[0]!, taken = [f, ...f.trail].some((q) => q.x === next.x && q.y === next.y) || here.some((q) => q !== p && q.walker.x === next.x && q.walker.y === next.y && solid(world, q));
    if (!taken) stepTo(world, w, next.x, next.y);
  }
}

function wander(world: World): void {
  if (world.tick % 48 !== 0) return;
  const f = world.resource(Field), here = thingsHere(world);
  for (const p of here) {
    if (!p.def.wander || walking(world, p.walker) || !world.stream('wander').chance(0.35)) continue;
    const d = world.stream('wander').pick(Object.values(DIRS))!;
    const home = homeOf(world, gotGrid(world).things.find((q) => q.id === p.id)!);
    const x = p.x + d.x, y = p.y + d.y;
    const taken = [f, ...f.trail].some((w) => w.x === x && w.y === y) || here.some((q) => q.x === x && q.y === y);
    if (taken || Math.abs(x - home.x) + Math.abs(y - home.y) > ROAM || !free(world, x, y, p, here)) continue;
    stepTo(world, p.walker, x, y);
  }
}
