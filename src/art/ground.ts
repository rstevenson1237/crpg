// The ground. Textures are patterns that repeat every four tiles; a map's whole top is baked into one picture, so grass
// can creep over a path's edge, walls can darken the floor beside them and no two tiles look the same.
// A tile's top is 32 by 24 pixels and a step of height is 12, which is the view's own slant: a texel is a pixel.

import { type Content } from 'display-engine/content';
import { type DataOf } from 'display-engine/core';
import { TextureKind } from '../sim/kinds.ts';
import { type Grid } from '../sim/map.ts';
import { bayer, hash, image, mix, noise, rgb, type Image, type Palette, type RGB } from './pix.ts';

export const TILE_W = 32, TILE_H = 24, STEP_H = 12, REPEAT = 4;
const W = TILE_W * REPEAT, H = TILE_H * REPEAT;
export type Texture = Readonly<DataOf<typeof TextureKind.schema>>;

/** A texture's light and which of its two colours, at a pixel. `lum` is 0 to 1 over the five shades. */
interface Dab { lum: number; second: boolean }

const mod = (a: number, b: number): number => ((a % b) + b) % b;

/** Rough courses of blocks: distance to the joint, and a number for the block. */
function course(x: number, y: number, bw: number, bh: number, wave: number): { edge: number; id: number; u: number; v: number } {
  const row = Math.floor(y / bh), shift = (row % 2) * (bw / 2) + Math.round((hash(row, 7) - 0.5) * wave);
  const X = mod(x + shift, W), col = Math.floor(X / bw), u = X - col * bw, v = y - row * bh;
  return { edge: Math.min(u, v), id: hash(col, row, 3), u, v };
}

function dab(t: Texture, x: number, y: number): Dab {
  const n = (s: number, seed: number): number => noise((x * s) / W, (y * s) / H, seed, s);
  const grain = hash(x, y, 5);
  switch (t.pattern) {
    case 'grass': {
      const broad = n(8, 1) * 0.6 + n(16, 2) * 0.4;
      // Tufts: small marks with a light side.
      const cell = hash(Math.floor(x / 6), Math.floor(y / 5), 9), cx = Math.floor(x / 6) * 6 + 1 + Math.floor(cell * 4), cy = Math.floor(y / 5) * 5 + 3;
      const tuft = cell > 0.8 && ((x === cx && y >= cy - 2 && y <= cy) || (x === cx - 1 && y === cy - 1) || (x === cx + 1 && y >= cy - 1 && y <= cy));
      const blade = grain > 0.93 ? 0.13 : grain < 0.06 ? -0.13 : 0;
      return { lum: 0.42 + (broad - 0.5) * 0.36 + (tuft ? (x <= cx ? 0.24 : -0.2) : blade), second: broad > 0.68 };
    }
    case 'earth': case 'mud': {
      const broad = n(8, 4) * 0.5 + n(24, 6) * 0.5, stone = hash(Math.floor(x / 5), Math.floor(y / 4), 12);
      const pebble = stone > 0.9 && mod(x, 5) < 3 && mod(y, 4) < 2;
      if (t.pattern === 'mud' && broad > 0.62) return { lum: 0.16 + (broad > 0.66 && mod(y, 4) === 0 && grain > 0.4 ? 0.5 : 0), second: true };
      return { lum: 0.42 + (broad - 0.5) * 0.34 + (pebble ? (mod(y, 4) === 0 ? 0.3 : -0.1) : 0) + (grain > 0.95 ? -0.16 : 0), second: false };
    }
    case 'sand': return { lum: 0.42 + n(8, 4) * 0.2 + (Math.sin((y + n(4, 8) * 14) * 0.9) > 0.75 ? 0.12 : 0), second: false };
    case 'cobble': {
      // Round stones: the nearest of a jittered lattice.
      let best = 99, next = 99, id = 0, hy = 0, hx = 0;
      const gw = 8, gh = 6, gx = Math.floor(x / gw), gy = Math.floor(y / gh);
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const cx = mod(gx + i, W / gw), cy = mod(gy + j, H / gh);
        const px = (gx + i + 0.5 + (hash(cx, cy, 21) - 0.5) * 0.6 + (cy % 2) * 0.35) * gw, py = (gy + j + 0.5 + (hash(cx, cy, 22) - 0.5) * 0.5) * gh;
        const d = ((x - px) / gw) ** 2 + ((y - py) / gh) ** 2;
        if (d < best) { next = best; best = d; id = hash(cx, cy, 23); hy = y - py; hx = x - px; } else if (d < next) next = d;
      }
      if (next - best < 0.16) return { lum: 0.1 + n(8, 3) * 0.12, second: t.accent !== '' };
      return { lum: 0.34 + id * 0.24 - hy * 0.045 - hx * 0.02 + (grain - 0.5) * 0.06, second: false };
    }
    case 'brick': case 'ashlar': case 'flag': {
      const s = t.pattern === 'brick' ? [16, 6] : t.pattern === 'ashlar' ? [32, 12] : [32, 24];
      const b = course(x, y, s[0]!, s[1]!, t.pattern === 'brick' ? 0 : 0);
      const flag = t.pattern === 'flag' ? { ...b, u: mod(x, 32), v: mod(y, 24), edge: Math.min(mod(x, 32), mod(y, 24)), id: hash(Math.floor(x / 32), Math.floor(y / 24), 31) } : b;
      if (flag.edge < 1) return { lum: 0.08 + grain * 0.06, second: false };
      const chip = noise(x / 5, y / 4, 14, 1 << 20) > 0.93;
      const lit = flag.v < 2 ? 0.2 : flag.v > s[1]! - 2 ? -0.13 : 0;
      return { lum: 0.42 + flag.id * 0.09 + lit + (flag.u < 2 ? 0.06 : 0) - (chip ? 0.18 : 0) + (grain - 0.5) * 0.07, second: t.accent !== '' && flag.id > 0.93 };
    }
    case 'planks': case 'timber': {
      const across = t.pattern === 'planks';
      const a = across ? y : x, b = across ? x : y, size = 8, row = Math.floor(a / size), v = a - row * size;
      const end = mod(b + Math.floor(hash(row, 41) * 64), across ? 64 : 48);
      if (v < 1 || end < 1) return { lum: 0.08, second: false };
      const streak = noise(b / 14, a * 1.2, 43, 1 << 20);
      return { lum: 0.36 + hash(row, 42) * 0.16 + (v < 2 ? 0.16 : 0) - (v > size - 2 ? 0.08 : 0) + (streak > 0.62 ? -0.14 : 0) + (end === 3 && v === 4 ? -0.3 : 0), second: false };
    }
    case 'shingle': {
      const row = Math.floor(y / 6), u = mod(x + (row % 2) * 4, 8), v = y - row * 6, id = hash(Math.floor(mod(x + (row % 2) * 4, W) / 8), row, 51);
      if (v > 4 - (u === 0 || u === 7 ? 1 : 0)) return { lum: 0.08, second: false };
      return { lum: 0.38 + id * 0.2 + (v === 0 ? -0.18 : v === 3 ? 0.16 : 0) - (u === 0 ? 0.14 : 0), second: t.accent !== '' && id > 0.9 };
    }
    case 'water': {
      const wave = Math.sin((y + n(4, 61) * 26) * 0.62 + Math.sin(x * 0.05 * Math.PI) * 1.2);
      return { lum: 0.3 + n(8, 62) * 0.16 + (wave > 0.9 && n(16, 63) > 0.52 ? 0.42 : 0), second: wave > 0.94 && n(16, 63) > 0.56 };
    }
    case 'plaster': {
      const crack = Math.abs(n(8, 71) - 0.5) < 0.008;
      return { lum: 0.56 + (n(8, 72) - 0.5) * 0.16 - (crack ? 0.2 : 0) + (grain - 0.5) * 0.05, second: false };
    }
    case 'carpet': { const e = mod(x, 16) - 8, f = mod(y, 12) - 6, d = Math.abs(e) / 8 + Math.abs(f) / 6; return { lum: 0.44 + (mod(x + y, 2) ? 0.05 : 0), second: d < 0.3 || Math.abs(d - 0.8) < 0.08 }; }
    default: return { lum: 0.5 + (n(8, 1) - 0.5) * 0.1, second: false };
  }
}

/** The five shades of each of a texture's colours, and its pattern worked out once. */
export class Texel {
  readonly #lum = new Float32Array(W * H);
  readonly #second = new Uint8Array(W * H);
  readonly #a: RGB[];
  readonly #b: RGB[];
  readonly #image: Image | undefined;
  /** `picture`, from an image file, takes the pattern's place. It repeats every four tiles whatever its size. */
  constructor(t: Texture, p: Palette, picture?: Image) {
    this.#image = picture;
    this.#a = p.ramp(t.color); this.#b = t.accent === '' ? this.#a : p.ramp(t.accent);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const d = dab(t, x, y); this.#lum[y * W + x] = d.lum; this.#second[y * W + x] = d.second ? 1 : 0; }
  }
  at(x: number, y: number, shade = 0): RGB {
    if (this.#image !== undefined) {
      const m = this.#image, o = (Math.floor((mod(y, H) / H) * m.height) * m.width + Math.floor((mod(x, W) / W) * m.width)) * 4, k = 1 + shade * 1.6;
      return [Math.min(255, m.data[o]! * k), Math.min(255, m.data[o + 1]! * k), Math.min(255, m.data[o + 2]! * k)];
    }
    const i = mod(y, H) * W + mod(x, W);
    const s = Math.max(0, Math.min(4, Math.floor((this.#lum[i]! + shade) * 5 + bayer(x, y) * 0.3)));
    return (this.#second[i] ? this.#b : this.#a)[s]!;
  }
}

export class Textures {
  readonly #content: Content;
  readonly #palette: Palette;
  readonly #made = new Map<string, Texel>();
  readonly #picture: (file: string) => Image | undefined;
  constructor(content: Content, palette: Palette, picture: (file: string) => Image | undefined = () => undefined) { this.#content = content; this.#palette = palette; this.#picture = picture; }
  get(id: string): Texel {
    let t = this.#made.get(id);
    if (t === undefined) {
      const record = this.#content.get(TextureKind, id || this.#content.ids(TextureKind)[0]!);
      this.#made.set(id, (t = new Texel(record, this.#palette, record.image === '' ? undefined : this.#picture(record.image))));
    }
    return t;
  }
  pattern(id: string): string { return id === '' ? '' : this.#content.get(TextureKind, id).pattern; }
}

/** Ground that others creep over, softest last. A pattern not here keeps its straight edge. */
const SOFT = ['mud', 'earth', 'sand', 'cobble', 'grass'];

/** How strongly each softer ground near a pixel reaches it, softest last: 1 in the middle of its tile, 0.5 at an edge. */
function around(grid: Grid, tex: Textures, tx: number, ty: number, X: number, Y: number, soft: number): [string, number][] {
  const h = grid.ground(tx, ty), wet = grid.tile(tx, ty).water, fx = (X + 0.5) / TILE_W - 0.5, fy = (Y + 0.5) / TILE_H - 0.5, x0 = Math.floor(fx), y0 = Math.floor(fy), u = fx - x0, v = fy - y0;
  const near: { rank: number; top: string; k: number }[] = [];
  for (const [x, y, k] of [[x0, y0, (1 - u) * (1 - v)], [x0 + 1, y0, u * (1 - v)], [x0, y0 + 1, (1 - u) * v], [x0 + 1, y0 + 1, u * v]] as const) {
    const t = grid.tile(x, y), rank = t.water ? -1 : SOFT.indexOf(tex.pattern(t.top));
    if (rank > soft && grid.tileId(x, y) !== '' && Math.abs(grid.ground(x, y) - h) <= (wet ? 1 : 0)) near.push({ rank, top: t.top, k });
  }
  if (near.length === 0) return [];
  return [...new Set(near.map((n) => n.rank))].sort((a, b) => a - b).map((r) => [near.find((n) => n.rank === r)!.top, near.reduce((sum, n) => sum + (n.rank >= r ? n.k : 0), 0)]);
}

/** The whole top of a map. Water is left clear, for the moving water beneath. */
export function bakeTop(grid: Grid, tex: Textures, p: Palette): Image {
  const out = image(grid.width * TILE_W, grid.height * TILE_H);
  const line = rgb(p.style.outline);
  const water = (x: number, y: number): boolean => grid.tile(x, y).water;
  for (let ty = 0; ty < grid.height; ty++) for (let tx = 0; tx < grid.width; tx++) {
    const here = grid.tile(tx, ty), h = grid.ground(tx, ty);
    if (grid.tileId(tx, ty) === '' || here.top === '') continue;
    const soft = SOFT.indexOf(tex.pattern(here.top));
    // A roof is lit by its slope: bright below the ridge, dark behind it.
    let above = 0, below = 0;
    const roof = tex.pattern(here.top) === 'shingle';
    if (roof) { while (grid.tileId(tx, ty - above - 1) === grid.tileId(tx, ty)) above++; while (grid.tileId(tx, ty + below + 1) === grid.tileId(tx, ty)) below++; }
    for (let j = 0; j < TILE_H; j++) for (let i = 0; i < TILE_W; i++) {
      const X = tx * TILE_W + i, Y = ty * TILE_H + j;
      let id = here.top, shade = 0, rim = 0;
      if (soft >= 0 || here.water) {
        // Each kind of ground is a field that falls off between tiles. The softest one still strong here wins, which
        // rounds every corner; close to its limit it gets a dark rim.
        const wob = (noise(X / 6, Y / 5, 81) - 0.5) * 0.2, found = around(grid, tex, tx, ty, X, Y, soft);
        for (const [top, k] of found) {
          const over = k + wob - (here.water ? 0.4 : 0.5);
          if (over > 0) { id = top; rim = !here.water && over < 0.085 ? -0.2 : 0; } else if (!here.water && over > -0.05) rim = -0.12;
        }
      }
      if (here.water && id === here.top) {
        // The bank: earth under the ground to the north, a thin lip elsewhere, then foam.
        const land = (dx: number, dy: number): boolean => { const x = X + dx, y = Y + dy, w = (noise(x / 6, y / 5, 81) - 0.5) * 0.2; return around(grid, tex, tx, ty, x, y, -1).some(([, k]) => k + w > 0.4); };
        let drop = 0;
        for (let k = 1; k <= 11 && drop === 0; k++) if (land(0, -k)) drop = k;
        const lip = drop > 0 ? drop : land(-2, 0) || land(2, 0) || land(0, 2) ? 9 : land(-3, 0) || land(3, 0) || land(0, 3) ? 11 : 0;
        if (lip === 0) continue;
        const c = lip > 10 ? p.ramp('water-2')[4]! : lip > 9 ? mix(p.ramp('earth')[0]!, line, 0.6) : p.ramp('earth')[Math.max(0, Math.min(3, Math.round(2.6 - lip * 0.22 + (hash(X >> 1, Y >> 2, 91) - 0.5) * 1.6)))]!;
        out.data.set([c[0], c[1], c[2], 255], (Y * out.width + X) * 4);
        continue;
      }
      shade += rim;
      // Walls and ledges shade the ground at their feet; a drop shows as a lit lip.
      const rise = (dx: number, dy: number): number => (grid.tileId(tx + dx, ty + dy) === '' ? 0 : grid.ground(tx + dx, ty + dy) - h);
      const fade = (d: number, r: number): number => (r > 0 ? Math.max(0, 1 - d / Math.min(12, 4 + r * 2)) * 0.26 : 0);
      shade -= Math.max(fade(j, rise(0, -1)), fade(i, rise(-1, 0)) * 0.9, fade(TILE_W - 1 - i, rise(1, 0)) * 0.7);
      if (rise(0, 1) < 0) shade += j > TILE_H - 3 ? 0.2 : 0;
      if (roof) {
        const v = (above + j / TILE_H) / (above + below + 1);
        shade += v < 0.4 ? -0.2 : v < 0.44 ? 0.32 : 0.12 - (v - 0.44) * 0.16;
      }
      let c = tex.get(id).at(X, Y, shade);
      const edge = (j === 0 && rise(0, -1) < 0) || (i === 0 && rise(-1, 0) < 0) || (i === TILE_W - 1 && rise(1, 0) < 0) || (j === TILE_H - 1 && rise(0, 1) < -1);
      if (edge && !water(tx, ty)) c = mix(c, line, 0.72);
      const o = (Y * out.width + X) * 4;
      out.data[o] = c[0]; out.data[o + 1] = c[1]; out.data[o + 2] = c[2]; out.data[o + 3] = 255;
    }
  }
  return out;
}

/** The faces of a map that look at the viewer: one strip for each place where the ground drops to the south. */
export interface Face { x: number; y: number; low: number; high: number; tile: string }
export function facesOf(grid: Grid): Face[] {
  const out: Face[] = [];
  for (let y = 0; y < grid.height; y++) for (let x = 0; x < grid.width; x++) {
    if (grid.tileId(x, y) === '') continue;
    const high = grid.ground(x, y) - (grid.tile(x, y).water ? 1 : 0);
    const south = grid.inside(x, y + 1) && grid.tileId(x, y + 1) !== '';
    const low = south ? grid.ground(x, y + 1) - (grid.tile(x, y + 1).water ? 1 : 0) : Math.min(high, 0) - 3;
    if (high > low) out.push({ x, y, low, high, tile: grid.tileId(x, y) });
  }
  return out;
}

export function bakeFace(grid: Grid, f: Face, tex: Textures, p: Palette): Image {
  const t = grid.tile(f.x, f.y), h = (f.high - f.low) * STEP_H, out = image(TILE_W, h), line = rgb(p.style.outline);
  // The part that is the ground's own rise is earth; the part that is the tile's is wall.
  const own = t.height * STEP_H, side = t.side || t.top, under = own > 0 ? '' : side;
  const same = (dx: number): boolean => grid.tileId(f.x + dx, f.y) !== '' && grid.ground(f.x + dx, f.y) >= f.high && !(grid.inside(f.x + dx, f.y + 1) && grid.ground(f.x + dx, f.y + 1) >= f.high);
  const house = tex.pattern(side) === 'plaster';
  for (let j = 0; j < h; j++) for (let i = 0; i < TILE_W; i++) {
    const X = f.x * TILE_W + i, up = h - 1 - j;
    let shade = -0.08 - (up < 5 ? (5 - up) * 0.035 : 0) + (j < 2 ? 0.12 : 0);
    if (house && j < 7) shade -= 0.3 - j * 0.03;
    let c = tex.get(under || (j < own ? side : 'earth')).at(X, j + f.y * 7, shade);
    if (house && own > 0) {
      // Timber framing: posts at the ends and a beam along the foot and the head.
      const post = (i < 4 && !same(-1)) || (i > TILE_W - 5 && !same(1)), beam = (up >= 24 && up < 28) || up < 4 || (j > 5 && j < 10);
      if (post || beam) c = p.ramp('wood-dark')[post && i % 28 < 2 ? 3 : beam && (up === 27 || up === 3) ? 3 : 2]!;
    }
    if ((i === 0 && !same(-1)) || (i === TILE_W - 1 && !same(1)) || up === 0) c = mix(c, line, 0.7);
    out.data.set([c[0], c[1], c[2], 255], (j * TILE_W + i) * 4);
  }
  return out;
}

/** A repeating patch of water, for the moving surface. */
export function bakeWater(tex: Textures, id: string): Image {
  const out = image(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = tex.get(id).at(x, y); out.data.set([c[0], c[1], c[2], 255], (y * W + x) * 4); }
  return out;
}
