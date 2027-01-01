// A map record as a grid. Built once for each map and content version, and read by the rules, the page and the tools.

import { type Content } from 'display-engine/content';
import { MapKind, PropKind, TileKind, type Step } from './kinds.ts';
import { type DataOf } from 'display-engine/core';

export type MapRecord = Readonly<DataOf<typeof MapKind.schema>>;
export type TileRecord = Readonly<DataOf<typeof TileKind.schema>>;
export interface Point { x: number; y: number }

/** A thing of a map with a place. A thing whose spot appears twice stands in both, as `id` and `id#2`. */
export interface Placed extends Point {
  id: string;
  /** What flags use: `done:<key>`. */
  key: string;
  def: MapRecord['things'][number];
}

export interface Grid {
  id: string;
  record: MapRecord;
  width: number;
  height: number;
  tiles: string[];
  lift: number[];
  spots: Map<string, Point[]>;
  things: Placed[];
  tile(x: number, y: number): TileRecord;
  tileId(x: number, y: number): string;
  /** The height somebody stands at, in half metres. */
  ground(x: number, y: number): number;
  inside(x: number, y: number): boolean;
  /** Whether the ground itself can be stood on. */
  open(x: number, y: number): boolean;
}

export const DIRS: Readonly<Record<string, Point>> = {
  down: { x: 0, y: 1 }, up: { x: 0, y: -1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 },
};
export const OPPOSITE: Readonly<Record<string, string>> = { down: 'up', up: 'down', left: 'right', right: 'left' };

/** The facing that looks from one tile toward another. */
export function toward(from: Point, to: Point): string {
  const dx = to.x - from.x, dy = to.y - from.y;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'right' : 'left';
  return dy < 0 ? 'up' : 'down';
}

const NOWHERE: TileRecord = { top: '', side: '', height: 0, walk: false, cost: 1, prop: '', water: false, becomes: '', pit: false };
const cache = new WeakMap<object, Map<string, Grid>>();

export function gridOf(content: Content, id: string): Grid {
  // The compiled data is a new object after every content reload, so an edited map is built again.
  let grids = cache.get(content.data);
  if (grids === undefined) cache.set(content.data, (grids = new Map()));
  let grid = grids.get(id);
  if (grid === undefined) grids.set(id, (grid = build(content, id)));
  return grid;
}

export interface Change extends Point { tile: string }
const altered = new WeakMap<Grid, { key: string; grid: Grid }>();

/** A grid with some tiles turned into others. The same changes give the same grid object, until there are others. */
export function changedGrid(content: Content, grid: Grid, changes: readonly Change[]): Grid {
  if (changes.length === 0) return grid;
  const key = changes.map((c) => `${c.x},${c.y},${c.tile}`).join(), had = altered.get(grid);
  if (had?.key === key) return had.grid;
  const tiles = [...grid.tiles];
  for (const c of changes) tiles[c.y * grid.width + c.x] = c.tile;
  const out = { ...grid, tiles, ...lookup(content, grid.width, grid.height, tiles, grid.lift) };
  altered.set(grid, { key, grid: out });
  return out;
}

function build(content: Content, id: string): Grid {
  const record = content.get(MapKind, id);
  const height = record.rows.length;
  const width = Math.max(0, ...record.rows.map((r) => r.line.length));
  const byChar = new Map<string, string>(record.keys.map((k) => [k.char, k.tile]));
  const spotOf = new Map(record.spots.map((s) => [s.char, s]));
  const tiles: string[] = [];
  const lift: number[] = [];
  const spots = new Map<string, Point[]>();
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const c = record.rows[y]!.line[x] ?? ' ';
      const spot = spotOf.get(c);
      tiles.push(spot?.on ?? byChar.get(c) ?? '');
      lift.push(Number.parseInt(record.lifts[y]?.line[x] ?? '0', 36) || 0);
      if (spot !== undefined) spots.set(spot.name, [...(spots.get(spot.name) ?? []), { x, y }]);
    }
  }
  const things: Placed[] = record.things.flatMap((def) => (spots.get(def.at || def.id) ?? []).map((p, i) => {
    const own = i === 0 ? def.id : `${def.id}#${i + 1}`;
    return { ...p, id: own, key: `${id}/${own}`, def };
  }));
  return { id, record, width, height, tiles, lift, spots, things, ...lookup(content, width, height, tiles, lift) };
}

function lookup(content: Content, width: number, height: number, tiles: readonly string[], lift: readonly number[]): Pick<Grid, 'inside' | 'tileId' | 'tile' | 'ground' | 'open'> {
  const inside = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < width && y < height;
  const tileId = (x: number, y: number): string => (inside(x, y) ? tiles[y * width + x]! : '');
  const tile = (x: number, y: number): TileRecord => {
    const name = tileId(x, y);
    return name === '' ? NOWHERE : content.get(TileKind, name);
  };
  return {
    inside, tileId, tile,
    ground: (x, y) => (inside(x, y) ? lift[y * width + x]! + tile(x, y).height : 0),
    open(x, y) {
      const t = tile(x, y);
      return t.walk && !(t.prop !== '' && content.get(PropKind, t.prop).solid);
    },
  };
}

/** Breadth-first path over tiles `free` allows, `to` included and `from` left out. Undefined when there is none. */
export function pathTo(from: Point, to: Point, free: (x: number, y: number, fromX: number, fromY: number) => boolean): Point[] | undefined {
  const key = (x: number, y: number): number => y * 4096 + x;
  const came = new Map<number, Point | null>([[key(from.x, from.y), null]]);
  const queue: Point[] = [from];
  for (let i = 0; i < queue.length && i < 6000; i++) {
    const p = queue[i]!;
    if (p.x === to.x && p.y === to.y) {
      const out: Point[] = [];
      for (let q: Point | null | undefined = p; q !== null && q !== undefined; q = came.get(key(q.x, q.y))) out.push(q);
      return out.reverse().slice(1);
    }
    for (const d of Object.values(DIRS)) {
      const x = p.x + d.x, y = p.y + d.y;
      if (x < 0 || y < 0 || came.has(key(x, y)) || !free(x, y, p.x, p.y)) continue;
      came.set(key(x, y), p);
      queue.push({ x, y });
    }
  }
  return undefined;
}

export type { Step };
