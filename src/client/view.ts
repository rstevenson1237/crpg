// Turns the state of the game into the picture: who stands where between two ticks, which pose they are in, and where
// the camera looks. It only reads.

import { Color } from 'three';
import { type World } from 'display-engine/core';
import { BattleKind, CampaignKind, CharacterKind, DaylightKind, LookKind, MapKind, PropKind, WeatherKind } from '../sim/kinds.ts';
import { gridOf } from '../sim/map.ts';
import { Clock, contentIn, Field, Fight, Script, Story, type Walker } from '../sim/state.ts';
import { propNow, spent, thingsHere, WALK } from '../sim/field.ts';
import { hourOf, minutesOf, ticking } from '../sim/clock.ts';
import { currentUnit, fightGrid, fightStats } from '../sim/fight.ts';
import { type ActorPose, type Fx, type Mark, type PropPose, type Sky, type Stage } from './stage.ts';

const FIGHT_STEP = 10, FX_TICKS = 26, FLIGHT = 9;
const FLIES = new Set(['fire', 'arrow']);
/** Drawings that hang on the wall behind their tile. */
const ON_WALL = new Set(['door', 'door-open', 'window', 'grate', 'hearth', 'bookcase']);

const white = new Color('#ffffff');
/** The light of this minute under this weather, or undefined where neither changes anything. */
function skyOf(world: World, always = ''): Sky | undefined {
  const content = contentIn(world), { weather } = world.resource(Clock);
  const fixed = minutesOf(always);
  if (!ticking(world) && weather === '' && fixed === undefined) return undefined;
  const light = white.clone();
  if (ticking(world) || fixed !== undefined) {
    const hour = fixed === undefined ? hourOf(world) : fixed / 60, all = content.get(DaylightKind, 'day').hours;
    const next = all.findIndex((h) => h.hour > hour), b = all[next < 0 ? 0 : next], a = all[next < 0 ? all.length - 1 : Math.max(0, next - 1)];
    if (a !== undefined && b !== undefined) {
      const k = b.hour > a.hour ? Math.max(0, (hour - a.hour) / (b.hour - a.hour)) : 0;
      light.set(a.light).lerp(new Color(b.light), k).multiplyScalar(a.power + (b.power - a.power) * k);
    }
  }
  if (weather === '') return { light, fall: 'none', amount: 0, fallColor: 0, fog: 0, fogColor: 0 };
  const w = content.get(WeatherKind, weather);
  // Fog is as dark as the hour, and takes only a little of its colour.
  const grey = light.r * 0.3 + light.g * 0.59 + light.b * 0.11, dim = (c: number): number => new Color(c).multiply(light.clone().lerp(new Color(grey, grey, grey), 0.75)).getHex();
  const sky: Sky = { fall: w.fall, amount: w.amount, fallColor: w.fallColor, fog: w.fog, fogColor: dim(w.fogColor), light };
  light.multiply(new Color(w.light)).multiplyScalar(w.power);
  return sky;
}

export interface FightMarks { marks: Mark[]; focus: { x: number; y: number } | undefined }

export class View {
  readonly #stage: Stage;
  #battle = '';
  #map = '';
  #x = 0;
  #y = 0;
  #z = 0;
  #wipeAt = -9;
  /** On the title screen the picture drifts over the first map instead. */
  title = false;
  constructor(stage: Stage) { this.#stage = stage; }

  /** Between where a walker was and where it is, with a step in its legs. */
  #walk(w: Walker, now: number, ticks: number, ground: (x: number, y: number) => number): { x: number; y: number; z: number; frame: number } {
    const k = Math.max(0, Math.min(1, (now - w.since) / ticks));
    const from = ground(w.fromX, w.fromY), to = ground(w.x, w.y);
    // A step up is taken early and a step down late, so feet do not sink into the ledge.
    const rise = to > from ? Math.min(1, k * 2) : to < from ? Math.max(0, k * 2 - 1) : k;
    const frame = k < 1 ? (k < 0.5 ? 1 + ((w.x + w.y) & 1) : 0) : 0;
    return { x: w.fromX + (w.x - w.fromX) * k, z: w.fromY + (w.y - w.fromY) * k, y: (from + (to - from) * rise) / 2, frame };
  }

  frame(world: World, alpha: number, time: number, dt: number, ui: FightMarks): void {
    const stage = this.#stage, content = contentIn(world), script = world.resource(Script), now = world.tick + alpha;
    if (this.title) {
      const c = content.get(CampaignKind, content.ids(CampaignKind)[0]!), grid = gridOf(content, c.startMap);
      stage.show(grid);
      const at = grid.spots.get(c.startSpot)?.[0] ?? { x: 1, y: 1 };
      this.#props(world, grid.things.map((p) => ({ prop: p.def.prop, x: p.x, y: grid.ground(p.x, p.y) / 2, z: p.y })), content);
      const people = new Map<string, ActorPose>();
      for (const p of grid.things) if (p.def.look !== '') people.set(p.id, { look: p.def.look, x: p.x, y: grid.ground(p.x, p.y) / 2, z: p.y, facing: p.def.facing, frame: 0 });
      stage.actors(people); stage.marks([], undefined, time); stage.effects([]);
      stage.fade = 0; stage.wipe = 0; stage.sky = undefined;
      stage.look(at.x + Math.sin(time * 0.05) * 5, 0, at.y - 9 + Math.cos(time * 0.037) * 4);
      this.#battle = ''; this.#map = '';
      stage.draw(time, 0);
      return;
    }
    const fight = world.resource(Fight), inFight = fight.id !== '';
    const map = inFight ? content.get(BattleKind, fight.id).map : world.resource(Field).map;
    const cut = map !== this.#map || fight.id !== this.#battle;
    if (cut) { this.#wipeAt = time; this.#map = map; this.#battle = fight.id; }
    stage.sky = content.get(MapKind, map).indoor ? undefined : skyOf(world, content.get(MapKind, map).hour);
    const grid = inFight ? fightGrid(world) : gridOf(content, map), ground = (x: number, y: number): number => grid.ground(x, y);
    stage.show(grid);
    const actors = new Map<string, ActorPose>(), effects: Fx[] = [];
    let focus = { x: this.#x, y: this.#y, z: this.#z };

    if (inFight) {
      this.#props(world, grid.things.filter((p) => p.def.prop !== '').map((p) => ({ prop: p.def.prop, x: p.x, y: ground(p.x, p.y) / 2, z: p.y })), content);
      // People who are there and take no part.
      for (const p of grid.things) if (p.def.look !== '') actors.set(`thing/${p.id}`, { look: p.def.look, x: p.x, z: p.y, y: ground(p.x, p.y) / 2, facing: p.def.facing, frame: 0 });
      const active = currentUnit(world);
      for (const u of fight.units) {
        const at = this.#walk(u, now, FIGHT_STEP, ground), who = content.get(CharacterKind, u.character);
        const posing = now < u.poseUntil, hurt = posing && u.pose === 'hurt', left = u.poseUntil - now;
        const since = fight.fx.find((f) => f.kind === 'fall' && f.x === u.x && f.y === u.y)?.tick;
        const gone = u.down && u.foe ? Math.min(1, since === undefined ? 1 : (now - since) / 34) : 0;
        if (gone >= 1) continue;
        const d = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] }[u.facing] ?? [0, 0];
        const lunge = posing && u.pose === 'attack' ? Math.sin(Math.min(1, left / 28) * Math.PI) * 0.3 : 0;
        actors.set(u.id, {
          look: who.look, x: at.x + d[0]! * lunge, z: at.z + d[1]! * lunge, y: at.y, facing: u.facing,
          frame: u.down ? 5 : hurt ? 5 : posing && u.pose === 'attack' ? (left > 20 ? 3 : 4) : at.frame !== 0 ? at.frame : u.cast !== null || (u === active && fight.phase === 'command') ? (Math.floor(time * 3) % 2 ? 3 : 0) : 0,
          flash: hurt && left > 18 ? 0.8 : 0, ghost: gone, fallen: u.down && !u.foe,
          hp: u.down ? undefined : u.hp / fightStats(world, u).hp, foe: u.foe, poise: u.foe && !u.down ? [u.poise, content.get(CharacterKind, u.character).poise] : undefined, grey: u.statuses.some((s) => s.id === 'listening'),
        });
        if (u === active) focus = { x: at.x + 0.5, y: at.y, z: at.z + 0.5 };
      }
      if (ui.focus !== undefined) focus = { x: ui.focus.x + 0.5, y: ground(ui.focus.x, ui.focus.y) / 2, z: ui.focus.y + 0.5 };
      fight.fx.forEach((f, i) => {
        if (['number', 'mend', 'miss', 'status', 'fall', 'assist', 'word', 'cast', 'spoiled', 'parry', 'brace', 'open', 'kept'].includes(f.kind)) return;
        const age = now - f.tick, flies = FLIES.has(f.kind) && (f.fromX !== f.x || f.fromY !== f.y), wait = flies ? FLIGHT : 6;
        if (age < 0 || age > FX_TICKS + wait) return;
        const k = flies ? Math.min(1, age / FLIGHT) : 1;
        if (!flies && age < wait) return;
        const ax = f.fromX + (f.x - f.fromX) * k, az = f.fromY + (f.y - f.fromY) * k, ay = ground(f.fromX, f.fromY) / 2 + (ground(f.x, f.y) - ground(f.fromX, f.fromY)) / 2 * k;
        effects.push({ id: `${f.tick}/${i}/${f.kind}`, kind: f.kind, x: ax, y: ay + (k < 1 ? Math.sin(k * Math.PI) * 0.5 : 0), z: az, at: k < 1 ? 0.1 : Math.min(0.999, (age - wait) / FX_TICKS) });
      });
      const u = active, high = u === undefined ? 0 : (u.foe ? content.get(LookKind, content.get(CharacterKind, u.character).look).scale : 1) * 1.95 + 0.45;
      stage.marks(ui.marks, u === undefined || u.down ? undefined : { x: actors.get(u.id)?.x ?? u.x, y: actors.get(u.id)?.y ?? 0, z: actors.get(u.id)?.z ?? u.y, high }, time);
    } else {
      const f = world.resource(Field), here = thingsHere(world);
      this.#props(world, here.filter((p) => propNow(world, p) !== '').map((p) => ({ prop: propNow(world, p), x: p.x, y: ground(p.x, p.y) / 2, z: p.y })), content);
      for (const p of here) {
        if (p.def.look === '' || (spent(world, p) && p.def.after !== '')) continue;
        const at = this.#walk(p.walker, now, WALK, ground);
        actors.set(p.id, { look: p.def.look, ...at, facing: p.walker.facing });
      }
      const party = world.resource(Story).party;
      party.forEach((m, i) => {
        const w = i === 0 ? f : f.trail[i - 1];
        // In open country the leader stands for them all.
        if (w === undefined || (i > 0 && grid.record.travel)) return;
        const at = this.#walk(w, now, WALK, ground);
        if (i === 0) focus = { x: at.x + 0.5, y: at.y, z: at.z + 0.5 };
        // Followers who have not stepped out yet are behind the leader.
        if (i > 0 && w.x === f.x && w.y === f.y && w.fromX === w.x && w.fromY === w.y) return;
        actors.set(`party/${m.id}`, { look: content.get(CharacterKind, m.id).look, ...at, facing: w.facing });
      });
      stage.marks([], undefined, time);
    }
    stage.actors(actors);
    stage.effects(effects);
    const ease = cut || !inFight ? 1 : 1 - Math.exp(-dt * 7);
    this.#x += (focus.x - this.#x) * ease; this.#y += (focus.y - this.#y) * ease; this.#z += (focus.z - this.#z) * ease;
    stage.look(this.#x, this.#y, this.#z);
    const f = Math.max(0, Math.min(1, (now - script.fadeAt) / 30));
    stage.fade = script.fadeFrom + (script.fade - script.fadeFrom) * f;
    stage.wipe = Math.max(0, 1 - (time - this.#wipeAt) / 0.45);
    stage.draw(time, Math.max(0, (script.shakeUntil - now) / 60));
  }

  #props(_world: World, list: Omit<PropPose, 'back'>[], content: ReturnType<typeof contentIn>): void {
    this.#stage.props(list.filter((p) => p.prop !== '').map((p) => ({ ...p, back: ON_WALL.has(content.get(PropKind, p.prop).shape) })));
  }
}
