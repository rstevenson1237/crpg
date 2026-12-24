// Walking by pointing: a click or a tap on a tile walks there, and uses what is on it. Works for touch screens too.

import { type Sim, type World } from 'display-engine/core';
import { DIRS, gridOf, pathTo, toward, type Point } from '../sim/map.ts';
import { Act, contentIn, Field } from '../sim/state.ts';
import { solid, thingsHere, walking } from '../sim/field.ts';

type Send = (...args: Parameters<Sim['send']>) => void;

export class Walker {
  #goal: Point | undefined;
  #map = '';
  #use = false;
  #turned = 0;
  stop(): void { this.#goal = undefined; }
  act(send: Send): void { this.stop(); send(Act, {}); }

  aim(world: World, to: Point | undefined): void {
    const f = world.resource(Field);
    this.#goal = undefined;
    if (to === undefined) return;
    // A tall thing covers the tile behind it, so a click just above somebody means them.
    const here = thingsHere(world), thing = here.find((p) => p.x === to.x && p.y === to.y) ?? here.find((p) => p.def.look !== '' && p.x === to.x && p.y === to.y + 1);
    this.#goal = thing === undefined ? to : { x: thing.x, y: thing.y };
    this.#map = f.map; this.#turned = 0;
    this.#use = thing !== undefined && (!thing.def.step || thing.def.trap);
  }

  /** The direction to hold now. Uses the goal once beside it. */
  steer(world: World, send: Send): string {
    const f = world.resource(Field), goal = this.#goal;
    if (goal === undefined) return '';
    if (f.map !== this.#map || (f.x === goal.x && f.y === goal.y)) { this.stop(); return ''; }
    if (walking(world, f)) return f.heldDir;
    const grid = gridOf(contentIn(world), f.map), here = thingsHere(world), dist = Math.abs(f.x - goal.x) + Math.abs(f.y - goal.y);
    const counter = dist === 2 && (f.x === goal.x || f.y === goal.y) && !grid.open((f.x + goal.x) / 2, (f.y + goal.y) / 2);
    if (this.#use && (dist === 1 || counter)) {
      const dir = toward(f, goal);
      if (f.facing === dir) { this.act(send); return ''; }
      if (this.#turned++ > 6) { this.stop(); return ''; }
      return dir;
    }
    const free = (x: number, y: number, fx: number, fy: number): boolean => {
      if (this.#use && x === goal.x && y === goal.y) return true;
      return grid.open(x, y) && Math.abs(grid.ground(x, y) - grid.ground(fx, fy)) <= 1 && !here.some((p) => p.x === x && p.y === y && (p.x !== goal.x || p.y !== goal.y) && (solid(world, p) || (p.def.step && (p.def.to !== '' || p.def.trap))));
    };
    let path = pathTo(f, goal, free);
    if (path === undefined && this.#use) for (const d of Object.values(DIRS)) { const p = { x: goal.x + d.x * 2, y: goal.y + d.y * 2 }; if (!grid.open(goal.x + d.x, goal.y + d.y)) path ??= pathTo(f, p, free); }
    if (path === undefined || path.length === 0) { this.stop(); return ''; }
    return toward(f, path[0]!);
  }
}
