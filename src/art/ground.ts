// The ground. Textures are patterns that repeat every four tiles; a map's whole top is baked into one picture, so grass
// can creep over a path's edge, walls can darken the floor beside them and no two tiles look the same.
// A tile's top is 32 by 24 pixels and a step of height is 12, which is the view's own slant: a texel is a pixel.

import { type Content } from 'display-engine/content';
import { type DataOf } from 'display-engine/core';
import { TextureKind } from '../sim/kinds.ts';
import { type Grid } from '../sim/map.ts';
import { bayer, blit, hash, image, mix, noise, Pix, rgb, type Image, type Palette, type RGB } from './pix.ts';

export const TILE_W = 32, TILE_H = 24, STEP_H = 12, REPEAT = 4;
const W = TILE_W * REPEAT, H = TILE_H * REPEAT;
export type Texture = Readonly<DataOf<typeof TextureKind.schema>>;

/** A texture's light and which of its two colours, at a pixel. `lum` is 0 to 1 over the five shades, and `half` is midway to the next one down. */
interface Dab { lum: number; second: boolean; half?: boolean }

const mod = (a: number, b: number): number => ((a % b) + b) % b;

/** Rough courses of blocks: distance to the joint, and a number for the block. */
function course(x: number, y: number, bw: number, bh: number): { edge: number; id: number; u: number; v: number } {
  const row = Math.floor(y / bh), X = mod(x + (row % 2) * (bw / 2), W), col = Math.floor(X / bw), u = X - col * bw, v = y - row * bh;
  return { edge: Math.min(u, v), id: hash(col, row, 3), u, v };
}

/** Small drawings strewn over a texture, one to a cell at most. `+` is a shade lighter than the ground, `-` darker, `=` two darker. */
type Motif = readonly string[];
const TUFTS: readonly Motif[] = [['.+..+.', '.-+.-.', '-.+-+.', '.-+--.', '..--..'], ['+...+..', '-+.+-.+', '.-+-.+-', '..-+--.', '...--..'], ['.+...', '-+.+.', '.-+-.', '..-..'], ['+..+', '-+-.', '.--.'], ['..+.', '+.-.', '-+-.', '.-..'], ['.-.', '-.-'], ['-..-', '.--.'], ['.+.', '-..']];
const PEBBLES: readonly Motif[] = [['++.', '+-=', '.=.'], ['.++.', '++--', '.==.'], ['+-'], ['.-', '-.'], ['--.'], ['+', '-']];
const CHIPS: readonly Motif[] = [['-', '.-', '.-'], ['--.', '..-'], ['-'], ['.--', '-..']];
const GLINTS: readonly Motif[] = [['..+++++..', '++.....+.'], ['.++++', '+....'], ['+++'], ['.+++.', '+...+'], ['----.', '...--']];

function strewn(x: number, y: number, set: readonly Motif[], cw: number, ch: number, share: number, seed: number): number {
  const cx = Math.floor(mod(x, W) / cw), cy = Math.floor(mod(y, H) / ch);
  if (hash(cx, cy, seed) > share) return 0;
  const m = set[Math.floor(hash(cx, cy, seed + 1) * set.length)]!, mw = Math.max(...m.map((r) => r.length));
  const u = mod(x, W) - cx * cw - Math.floor(hash(cx, cy, seed + 2) * Math.max(1, cw - mw)), v = mod(y, H) - cy * ch - Math.floor(hash(cx, cy, seed + 3) * Math.max(1, ch - m.length));
  const c = m[v]?.[u];
  return c === '+' ? 1 : c === '-' ? -1 : c === '=' ? -2 : 0;
}

/** The middle of each shade, darkest to lightest: large areas stay one clean colour, and only drawn marks leave it. */
const SHADE = [0.1, 0.3, 0.5, 0.7, 0.9] as const;
const shade = (n: number): number => SHADE[Math.max(0, Math.min(4, Math.round(n)))]!;

function dab(t: Texture, x: number, y: number): Dab {
  const n = (s: number, seed: number): number => noise((x * s) / W, (y * s) / H, seed, s);
  const ragged = (hash(x >> 1, y, 5) - 0.5) * 0.13 + (n(32, 15) - 0.5) * 0.16;
  switch (t.pattern) {
    case 'grass': {
      // Two close greens in soft patches, thicker tufts where it is lush.
      const broad = n(4, 1) * 0.55 + n(8, 2) * 0.45 + ragged, lush = broad > 0.54;
      return { lum: shade(2 + strewn(x, y, TUFTS, 8, 6, lush ? 0.72 : 0.42, 9)), second: lush, half: !lush && broad < 0.4 };
    }
    case 'earth': case 'mud': {
      const broad = n(8, 4) * 0.6 + n(16, 6) * 0.4 + ragged;
      if (t.pattern === 'mud' && broad > 0.6) return { lum: shade(broad > 0.63 ? 1 + Math.max(0, strewn(x, y, GLINTS, 16, 6, 0.4, 66)) * 2 : 0), second: true };
      return { lum: shade((broad > 0.56 ? 3 : 2) + strewn(x, y, PEBBLES, 8, 6, 0.24, 12)), second: false, half: broad > 0.56 || broad < 0.36 };
    }
    case 'sand': return { lum: shade((Math.sin((y + n(4, 8) * 14) * 0.75) > 0.86 && n(8, 9) > 0.45 ? 3 : 2) + strewn(x, y, PEBBLES, 16, 12, 0.2, 13)), second: false };
    case 'cobble': {
      // Round stones: the nearest of a jittered lattice.
      let best = 99, next = 99, id = 0, hy = 0, hx = 0;
      const gw = W / 12, gh = H / 12, gx = Math.floor(x / gw), gy = Math.floor(y / gh);
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const cx = mod(gx + i, 12), cy = mod(gy + j, 12);
        const px = (gx + i + 0.5 + (hash(cx, cy, 21) - 0.5) * 0.5 + (cy % 2) * 0.5) * gw, py = (gy + j + 0.5 + (hash(cx, cy, 22) - 0.5) * 0.44) * gh;
        const d = ((x - px) / gw) ** 2 + ((y - py) / gh) ** 2;
        if (d < best) { next = best; best = d; id = hash(cx, cy, 23); hy = (y - py) / gh; hx = (x - px) / gw; } else if (d < next) next = d;
      }
      if (next - best < 0.17 || best > 0.3) return { lum: shade(1), second: t.accent !== '' };
      const lit = -hy * 1.1 - hx * 0.6;
      return { lum: shade(2 + (lit > 0.36 ? 1 : lit < -0.36 ? -1 : 0) + (id > 0.88 && lit > 0.05 ? 1 : 0)), second: t.accent !== '' && id < 0.12, half: id > 0.12 && id < 0.4 };
    }
    case 'brick': case 'ashlar': case 'flag': {
      const [bw, bh] = t.pattern === 'brick' ? [16, 6] : t.pattern === 'ashlar' ? [32, 12] : [32, 24];
      const b = t.pattern === 'flag' ? { u: mod(x, 32), v: mod(y, 24), edge: Math.min(mod(x, 32), mod(y, 24)), id: hash(Math.floor(x / 32), Math.floor(y / 24), 31) } : course(x, y, bw!, bh!);
      if (b.edge < 1) return { lum: shade(t.pattern === 'flag' ? 1 : 0), second: false };
      const big = t.pattern !== 'brick', corner = big && (b.u < 2 || b.u > bw! - 2) && (b.v < 2 || b.v > bh! - 2);
      const lit = corner ? -1 : b.v === 1 ? 1 : b.v === bh! - 1 && big ? -1 : b.u === 1 && big ? 1 : 0;
      return { lum: shade(2 + lit + (lit === 0 ? strewn(x, y, CHIPS, 16, 8, big ? 0.16 : 0.07, 14) : 0)), second: t.accent !== '' && b.id > (big ? 0.88 : 0.95), half: lit === 0 && b.id < 0.4 };
    }
    case 'cracked': {
      // Veins where two slow noises cross their middles, with a lit edge below each.
      const vein = (dy: number): boolean => { const m = (s: number, k: number): number => noise((x * s) / W, ((y + dy) * s) / H, k, s); return Math.abs(m(8, 81) - 0.5) < 0.035 || Math.abs(m(12, 82) - 0.5) < 0.03; };
      if (vein(0)) return { lum: shade(0), second: false };
      return { lum: shade(2 + (vein(-1) ? 1 : strewn(x, y, CHIPS, 8, 6, 0.4, 83))), second: n(8, 84) > 0.66, half: n(8, 85) < 0.45 };
    }
    case 'planks': case 'timber': {
      const across = t.pattern === 'planks', a = across ? y : x, b = across ? x : y, size = 8, row = Math.floor(a / size), v = a - row * size, long = across ? 64 : 48;
      const at = b + Math.floor(hash(row, 41) * 64), end = mod(at, long), id = hash(row, Math.floor(mod(at, across ? W : H) / long), 42);
      if (v < 1 || end < 1) return { lum: shade(v < 1 ? 0 : 1), second: false };
      const grain = noise(b / 11, row * 9 + Math.floor(v / 2) * 3.1, 43, 1 << 20) > 0.76 && v % 2 === 1;
      const nail = (end === 2 || end === long - 2) && (v === 2 || v === 6);
      return { lum: shade(2 + (nail ? -2 : v === 1 ? 1 : grain ? -1 : 0)), second: false, half: id > 0.6 };
    }
    case 'shingle': {
      const row = Math.floor(y / 6), X = mod(x + (row % 2) * 4, W), u = X % 8, v = y - row * 6, id = hash(Math.floor(X / 8), row, 51);
      // Each tile hangs over the row below it, with rounded lower corners.
      if (v === 5 || (v === 4 && (u === 0 || u === 7)) || (u === 0 && v > 0)) return { lum: shade(v === 5 ? 0 : 1), second: false };
      return { lum: shade(2 + (v === 0 ? -1 : v === 4 || (v === 3 && u < 3) ? 1 : 0) + (id > 0.9 ? 1 : 0)), second: t.accent !== '' && id > 0.985, half: id < 0.3 };
    }
    case 'water': {
      const glint = strewn(x, y, GLINTS, 16, 8, 0.34, 61), deep = n(4, 62) * 0.6 + n(8, 63) * 0.4 + ragged * 0.4;
      return { lum: shade(glint > 0 ? 2 : 2 + glint), second: glint > 0, half: glint === 0 && deep > 0.52 };
    }
    case 'plaster': return { lum: shade((n(8, 72) * 0.6 + n(16, 73) * 0.4 + ragged > 0.56 ? 3 : 2) + strewn(x, y, CHIPS, 16, 12, 0.1, 71)), second: false, half: true };
    case 'carpet': { const e = mod(x, 32) - 16, f = mod(y, 24) - 12, d = Math.abs(e) / 16 + Math.abs(f) / 12; return { lum: shade(d < 0.12 ? 3 : d > 0.96 ? 1 : 2), second: d < 0.2 || Math.abs(d - 0.62) < 0.05 }; }
    default: return { lum: 0.5, second: false };
  }
}

/** The five shades of each of a texture's colours, and its pattern worked out once. */
export class Texel {
  readonly #lum = new Float32Array(W * H);
  readonly #second = new Uint8Array(W * H);
  readonly #half = new Uint8Array(W * H);
  readonly #a: RGB[];
  readonly #b: RGB[];
  readonly #image: Image | undefined;
  /** `picture`, from an image file, takes the pattern's place. It repeats every four tiles whatever its size. */
  constructor(t: Texture, p: Palette, picture?: Image) {
    this.#image = picture;
    this.#a = p.ramp(t.color); this.#b = t.accent === '' ? this.#a : p.ramp(t.accent);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const d = dab(t, x, y); this.#lum[y * W + x] = d.lum; this.#second[y * W + x] = d.second ? 1 : 0; this.#half[y * W + x] = d.half ? 1 : 0; }
  }
  at(x: number, y: number, light = 0): RGB {
    if (this.#image !== undefined) {
      const m = this.#image, o = (Math.floor((mod(y, H) / H) * m.height) * m.width + Math.floor((mod(x, W) / W) * m.width)) * 4, k = 1 + light * 1.6;
      return [Math.min(255, m.data[o]! * k), Math.min(255, m.data[o + 1]! * k), Math.min(255, m.data[o + 2]! * k)];
    }
    const i = mod(y, H) * W + mod(x, W);
    // Only a change of light is dithered, never the drawing itself.
    const s = Math.max(0, Math.min(4, Math.floor((this.#lum[i]! + light) * 5 + (light === 0 ? 0 : bayer(x, y) * 0.7))));
    const ramp = this.#second[i] ? this.#b : this.#a;
    return this.#half[i] && s > 0 ? mix(ramp[s]!, ramp[s - 1]!, 0.42) : ramp[s]!;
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
  color(id: string): string { return this.#content.get(TextureKind, id).color; }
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

/** How far a soft edge strays from its line: broad bends, and blades or stones that stick out. */
const wobble = (X: number, Y: number): number => (noise(X / 9, Y / 7, 81) - 0.5) * 0.3 + (noise(X / 2.2, Y / 2.6, 82) - 0.5) * 0.16;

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
        const wob = wobble(X, Y), found = around(grid, tex, tx, ty, X, Y, soft);
        for (const [top, k] of found) {
          const over = k + wob - (here.water ? 0.4 : 0.5);
          if (over > 0) { id = top; rim = here.water ? 0 : over < 0.045 ? -0.2 : over < 0.09 ? 0.2 : 0; } else if (!here.water && over > -0.07) rim = -0.2;
        }
      }
      if (here.water && id === here.top) {
        // The bank: earth under the ground to the north, a thin lip elsewhere, then foam.
        const land = (dx: number, dy: number): boolean => { const x = X + dx, y = Y + dy, w = wobble(x, y); return around(grid, tex, tx, ty, x, y, -1).some(([, k]) => k + w > 0.4); };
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
        const deep = (above + below + 1) * TILE_H, at = above * TILE_H + j, ridge = Math.round(deep * 0.4), same = (dx: number): boolean => grid.tileId(tx + dx, ty) === grid.tileId(tx, ty);
        const side = Math.min(same(-1) ? 99 : i, same(1) ? 99 : TILE_W - 1 - i);
        // Boards run up both ends, and a row of caps runs along the ridge.
        if (side > 0 && side < 5) { const c = p.ramp('wood')[side === 1 ? 3 : side === 4 ? 0 : at % 8 === 0 ? 1 : 2]!; out.data.set([...(at < ridge ? mix(c, line, 0.3) : c), 255], (Y * out.width + X) * 4); continue; }
        if (Math.abs(at - ridge) <= 3) { const k = at - ridge + 3, c = p.ramp(tex.color(here.top))[X % 10 === 0 || k === 6 ? 0 : k < 2 ? 4 : k < 4 ? 3 : 2]!; out.data.set([...c, 255], (Y * out.width + X) * 4); continue; }
        shade += at < ridge ? -0.2 : side < 7 || at < ridge + 7 ? -0.2 : 0;
      }
      let c = tex.get(id).at(X, Y, shade);
      const edge = (j === 0 && rise(0, -1) < 0) || (i === 0 && rise(-1, 0) < 0) || (i === TILE_W - 1 && rise(1, 0) < 0) || (j === TILE_H - 1 && rise(0, 1) < -1);
      if (edge && !water(tx, ty)) c = mix(c, line, 0.72);
      const o = (Y * out.width + X) * 4;
      out.data[o] = c[0]; out.data[o + 1] = c[1]; out.data[o + 2] = c[2]; out.data[o + 3] = 255;
    }
  }
  for (const [x, y] of chimneys(grid, tex)) blit(out, chimney(p), x, y);
  return out;
}

/** Where chimneys stand: one on each roof wide enough, off its middle, just below the ridge. */
function chimneys(grid: Grid, tex: Textures): [number, number][] {
  const out: [number, number][] = [];
  for (let y = 0; y < grid.height; y++) for (let x = 0; x < grid.width; x++) {
    const id = grid.tileId(x, y), same = (X: number, Y: number): boolean => grid.tileId(X, Y) === id;
    if (id === '' || tex.pattern(grid.tile(x, y).top) !== 'shingle' || tex.pattern(grid.tile(x, y).side) === 'ashlar' || same(x - 1, y) || same(x, y - 1)) continue;
    let w = 1, h = 1;
    while (same(x + w, y)) w++;
    while (same(x, y + h)) h++;
    if (w > 3 && h > 1) out.push([Math.round((x + (hash(x, y, 101) > 0.5 ? w - 1.6 : 0.8)) * TILE_W), Math.round((y + h * 0.4) * TILE_H) - 17]);
  }
  return out;
}

function chimney(p: Palette): Image {
  const c = new Pix(22, 30);
  c.rect(3, 9, 14, 17, 'stone', 0.5);
  for (let y = 9; y < 26; y += 4) { c.tintLine(3, y + 3, 16, y + 3, -1); for (let x = 5 + ((y >> 2) % 2) * 3; x < 17; x += 6) c.tintLine(x, y, x, y + 2, -1); }
  c.tintLine(3, 9, 3, 25, 1); for (let x = 14; x < 17; x++) c.tintLine(x, 9, x, 25, -1);
  c.layer = 2; c.rect(2, 4, 16, 5, 'stone', 0.7); c.rect(2, 8, 16, 1, 'stone', 0.3); c.rect(5, 5, 10, 2, 'cloth-black', 0.1);
  return c.finish(p);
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
  const plaster = tex.pattern(side) === 'plaster', roofed = tex.pattern(t.top) === 'shingle';
  // Which tile of its wall this is, so that posts and braces fall evenly.
  let left = 0, right = 0;
  while (left < 99 && same(-left - 1)) left++;
  while (right < 99 && same(right + 1)) right++;
  for (let j = 0; j < h; j++) for (let i = 0; i < TILE_W; i++) {
    const X = f.x * TILE_W + i, up = h - 1 - j, foot = up - (h - own);
    let light = roofed ? 0 : j < 2 ? 0.2 : 0;
    if (up < 3) light -= 0.2;
    if (roofed) light -= j < 9 ? 0.36 : j < 13 ? 0.2 : 0;
    let c = tex.get(under || (j < own || grid.record.indoor ? side : 'earth')).at(X, j + f.y * 7, light);
    if (plaster && own > 0 && foot >= 0) {
      const wood = p.ramp('wood-dark'), from = left * TILE_W + i, to = right * TILE_W + TILE_W - 1 - i, wide = from + to + 1;
      // A footing of stone, then timber framing: posts, a rail, and a brace at each end.
      if (foot < 9) c = foot === 8 ? p.ramp('stone')[3]! : tex.get('ashlar').at(X + 9, 8 - foot + (foot > 4 ? 0 : 12), foot < 2 ? -0.2 : 0);
      else {
        const every = wide / Math.max(1, Math.round(wide / 64)), post = Math.min(from, to, Math.abs(mod(from + every / 2, every) - every / 2)), rail = foot - 30, k = (foot - 9) * 0.9;
        const brace = foot < 30 && wide > 90 ? Math.min(Math.abs(from - 6 - k), Math.abs(to - 6 - k)) : 99;
        if (from < 5 || to < 5 || post < 2.5) c = wood[from === 0 || from === 1 || post === 2 ? 3 : to < 2 ? 1 : 2]!;
        else if (rail >= 0 && rail < 5) c = wood[rail === 4 ? 4 : rail === 0 ? 1 : 3]!;
        else if (brace < 2.2) c = wood[2]!;
        else if ((rail < 0 && rail > -3) || post < 3.5 || from < 6) c = tex.get(side).at(X, j, -0.2);
        if (j < 9) c = mix(c, line, 0.45);
      }
    }
    // The eaves: the last row of tiles hangs over the wall.
    if (roofed && j < 5) { const u = X % 8; c = j === 4 ? (u > 0 && u < 7 ? mix(p.ramp(tex.color(t.top))[0]!, line, 0.4) : c) : p.ramp(tex.color(t.top))[u === 0 ? 0 : j === 0 ? 3 : j === 3 ? 1 : 2]!; }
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
