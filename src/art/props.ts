// Things that stand on the ground: painted upright, with their foot at the bottom middle of the picture.

import { type DataOf } from 'display-engine/core';
import { type PropKind } from '../sim/kinds.ts';
import { hash, noise, Pix, type Image, type Palette } from './pix.ts';

export type Prop = Readonly<DataOf<typeof PropKind.schema>>;

/** Room below the foot, for things that reach toward the viewer. */
export const PROP_BASE = 6;

const SIZES: Partial<Record<Prop['shape'], [number, number]>> = {
  tree: [72, 92], pine: [52, 96], deadtree: [68, 84], bush: [44, 40], well: [48, 60], stocks: [44, 46], bell: [56, 76], statue: [40, 76], plinth: [40, 30], anvil: [44, 62], boat: [76, 46],
  stall: [72, 66], altar: [52, 50], bookcase: [38, 56], pillar: [34, 76], door: [40, 56], 'door-open': [40, 56], grate: [40, 52], hearth: [56, 60],
  lamp: [32, 64], bed: [38, 50], window: [36, 42], table: [44, 44], counter: [40, 46],
  peak: [100, 90], grove: [48, 48], hamlet: [108, 78], citadel: [116, 112], shrine: [48, 62], bonfire: [96, 92], nest: [64, 48], hoard: [84, 50], throne: [64, 92], banner: [36, 76], chains: [44, 30], goose: [34, 36],
};

export function propImage(prop: Prop, pal: Palette, seed = 0): Image {
  const [w, h] = SIZES[prop.shape] ?? [40, 44];
  const p = new Pix(w, h);
  draw(p, prop, w / 2, h - PROP_BASE, seed);
  return p.finish(pal);
}

/** A mass of leaves: clumps from back to front, each lit as a ball with a ragged edge and small leaves picked out. */
function leaves(p: Pix, cx: number, cy: number, rx: number, ry: number, m: string, m2: string, seed: number, size: number): void {
  const clumps: [number, number, number][] = [], rings = [[1, 0], [0.74, Math.max(7, Math.round((rx + ry) / 6))], [0.34, 5]] as const;
  for (const [d, n] of rings) for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + hash(i, seed, d * 100) * 0.7, k = d + (hash(i, seed, d * 100 + 1) - 0.5) * 0.12;
    clumps.push([cx + Math.cos(a) * k * rx, cy + Math.sin(a) * k * ry, size * (0.88 + hash(i, seed, d * 100 + 2) * 0.3)]);
  }
  p.layer = 2; p.oval(cx, cy + 1, rx * 0.86, ry * 0.86, m, -0.34);
  // The ones low down are in front, as on a round crown seen from a little above.
  clumps.sort((a, b) => a[1] - b[1]);
  clumps.forEach(([x, y, r], i) => {
    const u = (x - cx) / rx, v = (y - cy) / ry, bias = -0.05 - u * 0.12 - v * 0.2, mat = hash(i, seed, 8) > 0.6 && v < 0.35 ? m2 : m;
    p.layer = 3 + i;
    // The edge is a row of leaf tips.
    p.oval(x, y, r * 1.12, r, mat, bias, (X, Y) => { const a = Math.atan2(Y - y, X - x), d = Math.hypot((X - x) / (r * 1.12), (Y - y) / r); return d < 0.8 + 0.2 * Math.abs(Math.sin(a * 4.5 + i * 1.7)); });
    for (let k = 0; k < r * 1.7; k++) {
      const a = hash(k, i, seed + 9) * Math.PI * 2, d = Math.sqrt(hash(k, i, seed + 10)) * 0.8, X = Math.round(x + Math.cos(a) * d * r * 1.1), Y = Math.round(y + Math.sin(a) * d * r), lit = Math.cos(a) * -0.5 + Math.sin(a) * -0.8 > 0.1;
      if (!p.filled(X, Y) || !p.filled(X + 1, Y + 1)) continue;
      // A leaf: two bright pixels over a dark one, or only its shadow on the far side.
      if (lit) { p.tint(X, Y, 1); p.tint(X + 1, Y, 1); p.tint(X + 1, Y + 1, -1); } else { p.tint(X, Y, -1); p.tint(X + 1, Y + 1, -1); }
    }
  });
}

/** A fir: tiers of drooping boughs, each a skirt of needles over the shadow of the one above. */
function fir(p: Pix, cx: number, f: number, m: string, m2: string, seed: number): void {
  const tiers = 7, top = f - 86, low = f - 9;
  for (let i = tiers - 1; i >= 0; i--) {
    const k = (i + 1) / tiers, half = 4 + 17.5 * k ** 0.85, y1 = top + 9 + (low - top - 9) * k, y0 = y1 - 15 - 5 * k;
    p.layer = 3 + (tiers - i);
    for (let x = -Math.ceil(half); x <= half; x++) {
      const u = x / half, needle = [0, 2, 3, 1][(x + 40 + i * 2) % 4]!, bottom = y1 - Math.abs(u) ** 1.7 * -1.5 - needle + (hash(x, i, seed) > 0.8 ? 1 : 0) - Math.abs(u) * 2, start = y0 + Math.abs(u) ** 0.8 * (y1 - y0 - 3);
      for (let y = Math.round(start); y <= bottom; y++) {
        const v = (y - start) / Math.max(1, bottom - start), strand = (x + Math.round((y - y0) * u * 0.6) + 60) % 4;
        p.dot(cx + x, y, hash(x >> 1, i, seed + 4) > 0.72 ? m2 : m, 0.44 - u * 0.2 + v * 0.16 + (strand === 0 ? -0.18 : strand === 1 ? 0.08 : 0) - (v < 0.2 && i > 0 ? 0.2 : 0));
      }
    }
  }
  p.layer = 14; p.line(cx, top - 3, cx, top + 3, m, 0.7);
}

/** A mountain: a lit side and a dark one either side of a crooked ridge, creases running down from it, and snow on top. */
function peak(p: Pix, cx: number, base: number, half: number, height: number, m: string, snow: string, seed: number): void {
  const top = Math.round(base - height);
  for (let y = top; y <= base; y++) {
    const t = (y - top) / height, wide = 1 + half * t ** 0.92;
    const left = cx - wide - (noise(y / 5, seed, 71) - 0.5) * 6 * Math.min(1, t * 3), right = cx + wide + (noise(y / 5, seed, 72) - 0.5) * 6 * Math.min(1, t * 3);
    const ridge = cx + (noise(y / 9, seed, 73) - 0.5) * 15 * Math.min(1, t * 2) + t * 4;
    for (let x = Math.ceil(left); x <= right; x++) {
      const lit = x < ridge, q = Math.abs(x - ridge) / Math.max(1, lit ? ridge - left : right - ridge);
      // Creases fan out from the ridge, so they lean more the further out they are.
      const crease = noise((x - cx) / (2 + t * 5) + (lit ? 40 : 60), y / 26, seed + 74), ledge = noise(x / 6, (y + (lit ? x : -x) * 0.5) / 4, seed + 75);
      let lum = (lit ? 0.68 : 0.34) - q * 0.1 + (crease - 0.5) * 0.5 + (ledge > 0.66 ? 0.12 : 0) - t * 0.06;
      const cover = 0.3 + (noise(x / 3.2, seed, 76) - 0.5) * 0.3 - q * 0.06, white = t < cover;
      if (white) lum = (lit ? 0.94 : 0.52) - (t > cover - 0.05 ? 0.2 : 0) + (crease > 0.62 ? -0.16 : 0);
      else lum = Math.max(0.12, Math.min(0.88, lum));
      p.dot(x, y, white ? snow : m, lum);
    }
  }
}

/** A small fir, a few tiers high, for a wood seen from far off. */
function sapling(p: Pix, cx: number, f: number, h: number, m: string): void {
  p.rect(Math.round(cx) - 1, f - 3, 2, 4, 'wood-dark', 0.4);
  for (let y = 0; y <= h - 4; y++) {
    const tier = 6, k = y / (h - 4), half = 0.6 + (y % tier) * 0.55 + k * (h * 0.2);
    for (let x = Math.ceil(-half); x <= half; x++) p.dot(cx + x, f - h + y, m, 0.62 - (x / (half + 1)) * 0.24 - (y % tier === 0 && y > 0 ? 0.26 : 0) + (y % tier > 3 && x < 0 ? 0.12 : 0));
  }
}

/** A house no taller than a person's knee, for a town on the map. `x` is its left edge. */
function cottage(p: Pix, x: number, f: number, w: number, h: number, wall: string, roof: string, layer: number): void {
  const high = Math.round(h * 0.95);
  p.layer = layer; p.rect(x, f - h, w, h, wall, 0.7); p.rect(x + w - 3, f - h, 3, h, wall, 0.5); p.rect(x, f - 2, w, 2, 'stone-dark', 0.5);
  for (const i of [0, w - 1]) p.rect(x + i, f - h, 1, h, 'wood-dark', 0.5);
  const door = x + Math.floor(w / 2) - 2; p.rect(door, f - 7, 4, 7, 'wood-dark', 0.3); p.rect(door, f - 7, 3, 1, 'wood', 0.7);
  for (const i of [3, w - 6]) p.rect(x + i, f - h + 3, 3, 3, '!lamp', 0.72);
  p.layer = layer + 1; p.rect(x + w - 7, f - h - high - 2, 3, 7, 'stone', 0.5);
  p.poly([[x + 3, f - h - high], [x + w - 4, f - h - high], [x + w + 1, f - h + 1], [x - 2, f - h + 1]], roof, (X, Y) => { const r = f - h + 1 - Y; return r % 3 === 0 ? 0.3 : (X + (r > 3 ? 2 : 0)) % 5 === 0 ? 0.45 : X < x + w * 0.6 ? 0.68 : 0.5; });
  p.tintLine(x + 3, f - h - high, x + w - 4, f - h - high, 1.4);
}

function trunk(p: Pix, cx: number, y0: number, f: number, top: number, bottom: number, m: string): void {
  p.layer = 1;
  for (const k of [-1, 1]) p.curve([cx + k * 2, f - 7], [cx + k * 4, f - 2], [cx + k * 9, f + 1], 2.2, 0.8, m, k < 0 ? 0 : -0.12);
  p.tube(cx, y0, f + 1, top, bottom, m);
  for (let i = 0; i < 9; i++) { const x = cx - bottom + 1 + hash(i, 3, 7) * bottom * 2, y = y0 + 4 + hash(i, 4, 7) * (f - y0 - 8); p.tintLine(x, y, x + (i % 2 ? 0.6 : -0.6), y + 4, -1); }
  p.tintLine(cx - top + 1, y0, cx - bottom + 2, f - 3, 1);
}

function flame(p: Pix, x: number, y: number, k: number): void {
  // Tongues, not a ball: a wide one, one leaning each way, and a pale heart.
  p.curve([x - 1.6 * k, y], [x - 3 * k, y - 4 * k], [x - 1.4 * k, y - 6.4 * k], 1.9 * k, 0.3, '!cloth-red', 0.05);
  p.curve([x + 1.4 * k, y], [x + 3 * k, y - 2.6 * k], [x + 2 * k, y - 5.2 * k], 1.8 * k, 0.3, '!cloth-red', 0.05);
  p.curve([x, y], [x - 0.6 * k, y - 5 * k], [x + 0.8 * k, y - 8.4 * k], 2.4 * k, 0.4, '!lamp', 0.05);
  p.curve([x, y + 0.3 * k], [x + 0.4 * k, y - 3 * k], [x - 0.2 * k, y - 5 * k], 1.5 * k, 0.3, '!lamp', 0.4);
  p.oval(x, y - 0.8 * k, 0.9 * k, 1.5 * k, '!cloth-white', 0.4);
}

function draw(p: Pix, t: Prop, cx: number, f: number, seed: number): void {
  const c = t.color, a = t.accent, wood = c || 'wood', stone = c || 'stone';
  /** A block seen from the front and above: its lid is lit, its front is even, its right edge is in shade. */
  const box = (x: number, y: number, w: number, h: number, m: string, top = 5, front = 0.5): void => {
    p.rect(x, y, w, h, m, front); if (top > 0) p.rect(x, y - top, w, top, m, 0.7);
    p.tintLine(x, y, x + w - 1, y, 1); p.tintLine(x, y + 1, x, y + h - 1, 1); p.tintLine(x + w - 1, y + 1, x + w - 1, y + h - 1, -1); p.tintLine(x + 1, y + h - 1, x + w - 1, y + h - 1, -1);
    if (top > 2) p.tintLine(x, y - top, x + w - 1, y - top, 1);
  };
  /** Boards in a front, with a seam between each and a little grain. */
  const boards = (x: number, y: number, w: number, h: number, every: number, upright = true): void => {
    if (upright) for (let i = every; i < w; i += every) p.tintLine(x + i, y, x + i, y + h - 1, -2); else for (let i = every; i < h; i += every) p.tintLine(x, y + i, x + w - 1, y + i, -2);
    for (let i = 0; i < (w * h) / 60; i++) { const X = x + 1 + Math.floor(hash(i, w, 31) * (w - 4)), Y = y + 1 + Math.floor(hash(i, h, 32) * (h - 4)); p.tintLine(X, Y, X + (upright ? 0 : 3), Y + (upright ? 3 : 0), -1); }
  };
  /** Courses of stone in a front. */
  const blocks = (x: number, y: number, w: number, h: number, bw: number, bh: number): void => {
    for (let r = 0; r * bh < h; r++) {
      const Y = y + r * bh; p.tintLine(x, Y, x + w - 1, Y, -2);
      for (let i = (r % 2) * (bw / 2); i < w; i += bw) { if (i > 0) p.tintLine(x + i, Y + 1, x + i, Math.min(y + h, Y + bh) - 1, -2); if (Y + 1 < y + h) p.tintLine(x + i + 1, Y + 1, Math.min(x + w - 1, x + i + bw - 1), Y + 1, 1); }
    }
  };
  const post = (x: number, y0: number, y1: number, r: number, m = 'wood-dark'): void => { p.tube(x, y0, y1, r, r, m, 0.04); };
  switch (t.shape) {
    case 'tree':
      trunk(p, cx, f - 32, f, 3.4, 4.8, a || 'wood-dark');
      for (const k of [-1, 1]) p.curve([cx, f - 24], [cx + k * 4, f - 32], [cx + k * 12, f - 38], 2, 1, a || 'wood-dark', -0.1);
      leaves(p, cx, f - 54, 29, 25, c || 'foliage', 'foliage-2', seed + 3, 10); break;
    case 'pine': trunk(p, cx, f - 16, f, 3, 3.6, a || 'wood-dark'); fir(p, cx, f, c || 'foliage', 'foliage-2', seed); break;
    case 'deadtree': {
      const m = c || 'wood-dark', bough = (q: readonly number[], r: number): void => { p.curve([cx + q[0]!, f - q[1]!], [cx + q[2]!, f - q[3]!], [cx + q[4]!, f - q[5]!], r, 0.6, m, q[4]! > 0 ? -0.04 : 0.05); };
      for (const q of [[1, 36, 8, 46, 22, 50], [14, 47, 20, 54, 20, 64], [22, 50, 27, 50, 30, 46]]) bough(q, 1.8);
      for (const q of [[-1, 34, -10, 40, -20, 54], [-12, 44, -22, 44, -29, 50], [-17, 50, -14, 60, -18, 68]]) bough(q, 1.8);
      trunk(p, cx, f - 36, f, 3.4, 5, m); bough([0, 30, 1, 50, -4, 73], 3.2); bough([-1, 56, 5, 62, 6, 72], 1.4);
      p.oval(cx + 1, f - 22, 1.8, 2.8, 'cloth-black', -0.2);
      for (const [x, y] of [[-19, 52], [21, 49], [-26, 46]] as const) for (let i = 0; i < 6; i++) p.dot(cx + x + (i % 2), f - y + i, 'reed', 0.3 + (i % 3) * 0.12);
      break;
    }
    case 'bush':
      leaves(p, cx, f - 11, 15, 10, c || 'foliage', 'foliage-2', seed + 1, 7);
      if (seed % 2 === 1) for (let i = 0; i < 6; i++) { const x = Math.round(cx - 11 + hash(i, seed, 41) * 22), y = Math.round(f - 18 + hash(i, seed, 42) * 14); if (p.filled(x, y)) { p.dot(x, y, 'cloth-red', 0.9); p.dot(x + 1, y, 'cloth-red', 0.5); } }
      break;
    case 'reeds':
      for (let i = 0; i < 20; i++) {
        const x = cx - 14 + hash(i, seed, 1) * 28, h = 14 + hash(i, seed) * 18, b = (hash(i, seed, 2) - 0.5) * 12, base = f - hash(i, seed, 3) * 6;
        p.layer = 1 + i;
        p.curve([x, base], [x + b * 0.2, base - h * 0.6], [x + b, base - h], 0.8, 0.5, i % 3 ? c || 'reed' : 'foliage-2', (i % 3) * 0.06 - 0.08);
        if (i % 4 === 1) { p.tube(x + b, base - h - 4, base - h + 2, 1.5, 1.5, 'wood-dark', 0.12); p.dot(x + b, base - h - 5, 'reed', 0.7); }
      }
      break;
    case 'flowers':
      for (let i = 0; i < 10; i++) {
        const x = Math.round(cx - 12 + hash(i, seed) * 24), y = Math.round(f - 10 + i * 1.1), m = i % 4 === 0 ? 'cloth-white' : i % 4 === 2 && c === '' ? 'cloth-gold' : c || 'flower';
        p.layer = 1 + i; p.line(x, y, x, y - 3, 'foliage-2', 0.5); p.dot(x - 1, y - 1, 'foliage-2', 0.7); p.dot(x + 1, y - 2, 'foliage', 0.5);
        for (const [dx, dy, l] of [[0, -1, 0.9], [-1, 0, 0.9], [1, 0, 0.6], [0, 1, 0.5]] as const) p.dot(x + dx, y - 5 + dy, m, l);
        p.dot(x, y - 5, m === 'cloth-gold' ? 'leather' : 'gold', 0.8);
      }
      break;
    case 'lamp':
      p.oval(cx, f, 5, 2.4, 'metal', -0.24); p.layer = 2; p.tube(cx, f - 6, f - 1, 1.8, 3, 'metal', -0.3); p.tube(cx, f - 42, f - 6, 1.1, 1.1, 'metal', -0.26); p.tube(cx, f - 24, f - 23, 2, 2, 'metal', -0.1); p.tube(cx, f - 42, f - 40, 3.4, 1.4, 'metal', -0.16);
      p.layer = 3; p.poly([[cx - 5, f - 53], [cx + 5, f - 53], [cx + 3, f - 42], [cx - 3, f - 42]], 'metal', 0.3); p.poly([[cx - 3.6, f - 52], [cx + 3.6, f - 52], [cx + 2, f - 43], [cx - 2, f - 43]], '!lamp', 0.75);
      p.oval(cx, f - 47, 1.4, 3, '!cloth-white', 0.3); p.line(cx - 4, f - 48, cx - 3, f - 48, 'metal', 0.4); p.layer = 4; p.poly([[cx, f - 58], [cx + 6, f - 53], [cx - 6, f - 53]], c || 'metal', (x) => (x < cx ? 0.7 : 0.3)); p.rect(cx, f - 60, 1, 2, 'metal', 0.7);
      break;
    case 'brazier':
      for (const k of [-1, 1, 0]) p.curve([cx + k * 5, f - 13], [cx + k * 4, f - 6], [cx + k * 8, f], 1.2, 1, 'metal', -0.26); p.layer = 2;
      p.tube(cx, f - 17, f - 11, 9, 5, 'metal', -0.14); p.oval(cx, f - 17, 9, 2.6, 'metal', 0.12); p.oval(cx, f - 17, 7.4, 1.8, 'cloth-black', -0.2); for (let i = 0; i < 5; i++) p.dot(cx - 5 + i * 2.4, f - 17, '!lamp', 0.5); p.layer = 3; flame(p, cx, f - 17, 2.1); break;
    case 'campfire':
      for (let i = 0; i < 12; i++) { const g = (i / 12) * Math.PI * 2; if (Math.sin(g) < 0) p.oval(cx + Math.cos(g) * 13, f - 3 + Math.sin(g) * 4, 2.6, 2.2, 'stone', 0); }
      p.layer = 2; p.oval(cx, f - 2, 10, 3, 'cloth-black', -0.2); for (const [x0, x1] of [[-9, 7], [9, -7]] as const) { p.layer++; p.limb(cx + x0, f, cx + x1, f - 7, 2, 1.8, 'wood-dark', 0.06); p.oval(cx + x0, f, 1.6, 1.8, 'wood', 0.2); }
      p.layer = 5; flame(p, cx, f - 3, 2.5); for (let i = 0; i < 12; i++) { const g = (i / 12) * Math.PI * 2; if (Math.sin(g) >= 0) { p.layer = 6 + i; p.oval(cx + Math.cos(g) * 13, f - 1 + Math.sin(g) * 4, 2.8, 2.4, 'stone', 0.02); } }
      break;
    case 'bonfire':
      // A fire that a whole village sits round: a ring of stones, logs as long as a man, and a flame higher than the roofs.
      for (let i = 0; i < 20; i++) { const g = (i / 20) * Math.PI * 2; p.layer = Math.sin(g) < 0 ? 1 : 40 + i; p.oval(cx + Math.cos(g) * 38, f - 10 + Math.sin(g) * 11, 5, 4, 'stone', hash(i, 3, 9) * 0.1 - 0.05); }
      p.layer = 2; p.oval(cx, f - 9, 32, 9, 'cloth-black', -0.2); p.oval(cx, f - 9, 24, 6, '!lamp', -0.3);
      for (const [x0, x1, y] of [[-28, 12, 30], [28, -12, 30], [-18, 4, 38], [18, -4, 38], [-4, 2, 40]] as const) { p.layer++; p.limb(cx + x0, f - 6, cx + x1, f - y, 3.6, 3, 'wood-dark', 0.06); p.oval(cx + x0, f - 6, 3, 3.2, 'wood', 0.2); }
      p.layer = 12; flame(p, cx - 11, f - 14, 5); p.layer = 13; flame(p, cx + 12, f - 13, 5); p.layer = 14; flame(p, cx, f - 12, 8); for (const [x, y] of [[-20, 50], [14, 62], [-8, 74], [22, 44], [5, 80]] as const) p.dot(cx + x, f - y, '!lamp', 0.8); break;
    case 'nest': {
      // Scorched boughs, woven by something with no hands. With an accent there is an egg in it.
      for (let i = 0; i < 26; i++) { const g = (i / 26) * Math.PI * 2 + hash(i, seed) * 0.2, x = Math.cos(g) * 22, y = Math.sin(g) * 7; p.layer = Math.sin(g) < 0 ? 1 + (i % 3) : 30 + i; p.limb(cx + x - Math.sin(g) * 9, f - 9 + y + Math.cos(g) * 3 - hash(i, seed, 2) * 4, cx + x + Math.sin(g) * 9, f - 9 + y - Math.cos(g) * 3 - hash(i, seed, 3) * 5, 2, 1.2, i % 4 ? 'wood-dark' : 'wood', 0); }
      p.layer = 5; p.oval(cx, f - 9, 20, 6, 'cloth-black', -0.1);
      if (a !== '') { p.layer = 8; p.oval(cx, f - 20, 10, 14, a, 0.05); for (let i = 0; i < 16; i++) { const x = -7 + ((i * 5) % 15), y = 9 + ((i * 7) % 22); if (((x / 9) ** 2 + ((y - 20) / 13) ** 2) < 1) { p.tint(cx + x, f - y, -1); p.tint(cx + x + 1, f - y, -1); } } p.oval(cx - 3, f - 27, 2.4, 3, `!${t.light === '' ? 'lamp' : t.light}`, 0.1); } break;
    }
    case 'throne':
      // Too tall for anybody, with a spike for every kingdom, and a cushion that nobody has sat back on.
      box(cx - 22, f - 10, 44, 11, stone, 6); p.layer = 2; for (const [x, h] of [[-15, 62], [-9, 72], [-3, 80], [3, 80], [9, 72], [15, 62]] as const) { p.poly([[cx + x - 4, f - 10], [cx + x - 4, f - h + 9], [cx + x, f - h], [cx + x + 4, f - h + 9], [cx + x + 4, f - 10]], stone, (X) => (X < cx + x - 1 ? 0.72 : X > cx + x + 2 ? 0.28 : 0.5)); }
      p.layer = 3; p.rect(cx - 11, f - 56, 22, 32, a || 'cloth-black', 0.35); for (let x = -9; x < 11; x += 5) for (let y = 30; y < 54; y += 6) p.dot(cx + x + ((y / 6) % 2) * 2, f - y, 'gold', 0.6); p.oval(cx, f - 64, 4, 4, '!ghost', 0.15);
      p.layer = 4; box(cx - 14, f - 24, 28, 13, stone, 6); p.rect(cx - 11, f - 29, 22, 5, a || 'cloth-black', 0.55); p.layer = 5; for (const x of [-19, 13]) { box(cx + x, f - 34, 6, 25, stone, 2); p.oval(cx + x + 3, f - 36, 4, 3.4, stone, 0.14); } break;
    case 'banner':
      // Hung from a bar on the wall, and torn along the bottom.
      p.limb(cx - 15, f - 66, cx + 15, f - 66, 1.6, 1.6, 'metal', 0.05); p.layer = 2;
      for (let x = -12; x <= 12; x++) { const low = 14 + Math.round(hash(x >> 1, seed, 70) * 12); for (let y = 65; y > low; y--) p.dot(cx + x, f - y, t.color || 'cloth-black', 0.42 + Math.sin(x * 0.55) * 0.16 + (y - 40) / 220); }
      p.layer = 3; p.tube(cx, f - 46, f - 42, 6, 6, a || 'gold', 0); for (const x of [-5, 0, 5]) p.poly([[cx + x - 2, f - 46], [cx + x, f - 53], [cx + x + 2, f - 46]], a || 'gold', 0.6); break;
    case 'chains':
      // Two rings in the floor, and a length of chain between, every other link seen edge on.
      for (const x of [-15, 15]) { p.layer = 1; p.oval(cx + x, f - 2, 6, 3, stone, 0); p.layer = 2; p.oval(cx + x, f - 8, 4.4, 5, 'metal', 0.05, (X, Y) => ((X - cx - x) / 2.4) ** 2 + ((Y - f + 8) / 3) ** 2 > 1); }
      for (let i = 0; i < 13; i++) { const x = -12 + i * 2, y = f - 5 - Math.round(Math.abs(Math.sin(i * 0.9)) * 7); p.layer = 3 + i; if (i % 2) p.oval(cx + x, y, 2.6, 1.8, 'metal', 0.12); else p.line(cx + x - 1, y, cx + x + 1, y, 'metal', 0.35, 2); } break;
    case 'goose':
      p.oval(cx, f, 9, 2.4, 'cloth-black', -0.3); for (const x of [-2, 2]) p.line(cx + x, f - 5, cx + x, f, a || stone, 0.5); p.layer = 2; p.oval(cx + 1, f - 10, 9.5, 6, t.color || stone, 0.1); p.poly([[cx + 8, f - 13], [cx + 15, f - 16], [cx + 9, f - 8]], t.color || stone, 0.45);
      p.layer = 3; p.curve([cx - 6, f - 11], [cx - 12, f - 17], [cx - 7, f - 25], 3, 2, t.color || stone, 0.12); p.layer = 4; p.oval(cx - 7, f - 26, 3.6, 3, t.color || stone, 0.16); p.poly([[cx - 10, f - 27], [cx - 15, f - 25], [cx - 10, f - 24]], a || stone, 0.6); p.dot(cx - 8, f - 27, 'cloth-black', 0); p.layer = 5; p.oval(cx + 2, f - 11, 6, 3.4, t.color || stone, -0.06); break;
    case 'hoard':
      for (let x = -38; x <= 38; x++) { const top = 26 * Math.cos((x / 38) * 1.5) ** 0.8 * (0.85 + noise(x / 7, 3, 61) * 0.3) || 0; for (let y = 0; y < top; y++) { const h = hash(x >> 1, y >> 1, 62); p.dot(cx + x, f - y, h > 0.96 ? 'cloth-red' : h > 0.93 ? 'cloth-blue' : 'gold', 0.3 + (y / 30) * 0.35 + (hash(x >> 1, y, 63) > 0.6 ? 0.2 : 0) - (x / 38) * 0.12); } }
      p.layer = 2; p.limb(cx - 14, f - 18, cx - 24, f - 34, 1.4, 1, 'metal', 0.1); p.line(cx - 22, f - 25, cx - 14, f - 29, 'gold', 0.7, 2); p.layer = 3; p.oval(cx + 15, f - 20, 6, 4.6, 'metal', 0.05); p.oval(cx + 15, f - 22, 4.4, 2, 'cloth-black', -0.1); p.layer = 4; p.tube(cx - 2, f - 34, f - 26, 4.6, 2.4, 'gold', 0.1); p.tube(cx - 2, f - 26, f - 22, 1, 3, 'gold', 0); break;
    case 'candles': [[-9, 9], [-3, 15], [3, 7], [8, 11]].forEach(([x, h], i) => { p.layer = 1 + i; p.oval(cx + x!, f, 3.4, 1.4, 'cloth-white', -0.16); p.tube(cx + x!, f - h!, f - 1, 1.6, 2, 'cloth-white', -0.05); p.tint(cx + x! + 1, f - h! + 2, 1); p.line(cx + x!, f - h! - 1, cx + x!, f - h!, 'cloth-black', 0.2); flame(p, cx + x!, f - h! - 1, 0.75); }); break;
    case 'barrel':
      for (let y = -23; y <= 0; y++) { const half = 8 + Math.sin(((y + 23) / 23) * Math.PI) * 2.2; p.tube(cx, f + y, f + y, half, half, wood, 0.02); }
      for (let x = -8; x <= 8; x += 4) p.tintLine(cx + x * 0.86, f - 20, cx + x, f - 12, -1); for (let x = -8; x <= 8; x += 4) p.tintLine(cx + x, f - 11, cx + x * 0.86, f - 1, -1);
      for (const y of [18, 5]) p.tube(cx, f - y, f - y + 1, 9.6, 9.6, 'metal', -0.14); p.layer = 2; p.oval(cx, f - 23, 8, 3, wood, 0.1); p.oval(cx, f - 23, 6.4, 2, wood, -0.12); p.tintLine(cx - 1, f - 24, cx - 1, f - 22, -1); break;
    case 'crate':
      box(cx - 12, f - 17, 24, 18, wood, 7); boards(cx - 9, f - 14, 18, 12, 4, false); for (let i = 1; i < 6; i++) p.tint(cx - 8 + i * 3, f - 21, -1);
      p.layer = 2; for (let i = 0; i < 18; i++) p.rect(cx - 9 + i, Math.round(f - 14 + i * 0.66), 2, 2, wood, 0.7); p.layer = 3; box(cx - 12, f - 17, 3, 18, wood, 0); box(cx + 9, f - 17, 3, 18, wood, 0); box(cx - 12, f - 17, 24, 3, wood, 0, 0.6); box(cx - 12, f - 2, 24, 3, wood, 0);
      for (const x of [-11, 10]) for (const y of [16, 1]) p.dot(cx + x, f - y, 'metal', 0.7); break;
    case 'sign': post(cx, f - 30, f, 1.7); p.layer = 2; box(cx - 14, f - 28, 28, 13, wood, 0, 0.55); boards(cx - 14, f - 28, 28, 13, 6, false); p.erase(cx - 14, f - 28); p.erase(cx + 13, f - 16); p.erase(cx + 13, f - 28); for (let i = 0; i < 3; i++) for (let x = 0; x < 17 - i * 4; x++) if (hash(x, i, 5) > 0.24) p.dot(cx - 9 + x, f - 25 + i * 3, 'wood-dark', 0.1); for (const x of [-12, 11]) p.dot(cx + x, f - 22, 'metal', 0.9); break;
    case 'grave':
      p.oval(cx, f + 1, 12, 3.4, 'earth', -0.1); p.layer = 2; p.rect(cx - 8, f - 16, 16, 17, stone, 0.5); p.poly([[cx - 8, f - 16], [cx - 6, f - 21], [cx - 2, f - 23], [cx + 2, f - 23], [cx + 5, f - 21], [cx + 7, f - 16]], stone, 0.5);
      p.tintLine(cx - 8, f - 16, cx - 8, f, 1); p.tintLine(cx - 8, f - 16, cx - 6, f - 21, 1); p.tintLine(cx - 6, f - 21, cx - 2, f - 23, 1); for (const x of [6, 7]) p.tintLine(cx + x, f - 17, cx + x, f, -1);
      if (a !== 'blank') { p.tintLine(cx - 1, f - 20, cx - 1, f - 13, -2); p.tintLine(cx - 4, f - 18, cx + 2, f - 18, -2); for (let i = 0; i < 2; i++) p.tintLine(cx - 5, f - 10 + i * 3, cx + 3 - i * 2, f - 10 + i * 3, -2); }
      else p.tintLine(cx + 3, f - 22, cx, f - 14, -1);
      p.layer = 3; for (let i = 0; i < 9; i++) { const x = cx - 10 + i * 2.4; p.line(x, f + 1, x + (i % 2 ? 1 : -1), f - 2 - (i % 3), 'foliage-2', 0.3 + (i % 3) * 0.2); } break;
    case 'well':
      for (const k of [-1, 1]) post(cx + k * 16, f - 42, f - 10, 1.6); p.layer = 2; p.oval(cx, f - 2, 18, 5, stone, -0.08); p.rect(cx - 18, f - 14, 36, 12, stone, 0.5); for (let x = 9; x < 18; x++) p.tintLine(cx + x, f - 14, cx + x, f + 2, x > 14 ? -2 : -1);
      for (let r = 0; r < 3; r++) for (let x = -18; x < 18; x++) { const Y = Math.round(f - 9 + r * 5 + Math.sqrt(1 - (x / 18.5) ** 2) * 3 - 3); p.tint(cx + x, Y - 1, -2); if ((x + 18 + r * 4) % 8 === 0) p.tintLine(cx + x, Y - 5, cx + x, Y - 2, -2); else if ((x + 18 + r * 4) % 8 < 5) p.tint(cx + x, Y, 1); }
      p.layer = 3; p.oval(cx, f - 15, 18, 5, stone, 0.12); p.oval(cx, f - 15, 14, 3.4, 'cloth-black', -0.3); p.oval(cx, f - 14, 12, 2.2, 'water', -0.1); p.line(cx - 6, f - 14, cx - 2, f - 14, 'water-2', 0.7);
      p.layer = 4; p.line(cx, f - 36, cx, f - 25, 'reed', 0.6); p.tube(cx, f - 24, f - 18, 3.4, 2.6, 'wood'); p.tube(cx, f - 22, f - 22, 3, 3, 'metal', 0); p.rect(cx - 16, f - 37, 33, 2, 'wood', 0.5);
      p.layer = 5; for (let y = 0; y < 14; y++) { const half = 9 + y * 0.95; for (let x = Math.ceil(-half); x <= half; x++) p.dot(cx + x, f - 53 + y, a || 'roof', y % 4 === 3 || (x + 40 + (y >> 2) * 3) % 6 === 0 ? 0.3 : y < 2 ? 0.9 : x < 4 ? 0.7 : 0.5); } break;
    case 'stocks': for (const k of [-1, 1]) post(cx + k * 15, f - 30, f, 2.2); p.layer = 2; box(cx - 19, f - 27, 38, 13, wood, 0); p.tintLine(cx - 19, f - 21, cx + 18, f - 21, -2); p.tintLine(cx - 18, f - 20, cx + 17, f - 20, 1); for (const [x, r] of [[0, 4], [-11, 2.2], [11, 2.2]] as const) { p.oval(cx + x, f - 21, r + 1, r + 0.8, 'metal', -0.12); p.oval(cx + x, f - 21, r, r * 0.9, 'cloth-black', -0.4); } p.rect(cx + 15, f - 23, 3, 4, 'metal', 0.7); break;
    case 'bell':
      for (const k of [-1, 1]) { post(cx + k * 22, f - 60, f, 2.6); p.limb(cx + k * 21, f - 44, cx + k * 11, f - 58, 1.4, 1.4, 'wood-dark', 0.04); } p.layer = 2; box(cx - 26, f - 65, 52, 6, 'wood-dark', 0, 0.6);
      p.layer = 3; p.tube(cx, f - 60, f - 55, 2, 3.4, 'metal', -0.1); for (let y = 0; y <= 32; y++) { const k = y / 32, half = 5 + 5 * Math.sqrt(k) + (k > 0.7 ? ((k - 0.7) / 0.3) ** 1.6 * 7 : 0); p.tube(cx, f - 55 + y, f - 55 + y, half, half, c || 'bell', 0.05 - (k > 0.9 ? -0.1 : 0)); }
      for (const y of [8, 11, 25]) p.tintLine(cx - 9 - (y > 20 ? 1 : 0), f - 55 + y, cx + 9 + (y > 20 ? 1 : 0), f - 55 + y, -1.4); for (let i = 0; i < 5; i++) p.tint(cx - 6 + i * 3, f - 42, -1.4); p.tintLine(cx - 5, f - 48, cx - 6, f - 34, 1.4); p.layer = 2; p.oval(cx, f - 20, 3, 3.4, 'metal', -0.14); break;
    case 'chest': case 'chest-open': {
      const open = t.shape === 'chest-open';
      if (open) { p.rect(cx - 13, f - 27, 26, 12, wood, 0.3); boards(cx - 13, f - 27, 26, 12, 4, false); p.rect(cx - 13, f - 28, 26, 2, 'gold', 0.6); for (const x of [-13, 11]) p.rect(cx + x, f - 27, 2, 12, 'gold', 0.4); }
      p.layer = 2; box(cx - 13, f - 12, 26, 13, wood, 0); boards(cx - 13, f - 11, 26, 12, 4, false);
      if (open) { p.rect(cx - 11, f - 16, 22, 5, 'cloth-black', 0.05); for (let i = 0; i < 7; i++) p.dot(cx - 9 + i * 3, f - 13 - (i % 2), 'gold', 0.9); }
      else { p.layer = 3; for (let y = 0; y < 9; y++) { const half = 11 + Math.sqrt(y / 9) * 2; p.rect(Math.round(cx - half), f - 21 + y, Math.round(half * 2), 1, wood, y < 2 ? 0.9 : y < 5 ? 0.7 : 0.5); } p.tintLine(cx - 12, f - 17, cx + 11, f - 17, -1); p.tintLine(cx - 13, f - 13, cx + 12, f - 13, -2); }
      p.layer = 4; for (const x of [-13, -8, 6, 11]) { p.rect(cx + x, open ? f - 12 : f - 20, 2, open ? 13 : 21, 'gold', 0.5); p.tintLine(cx + x, open ? f - 12 : f - 20, cx + x, f, 1); } p.rect(cx - 3, f - 14, 6, 6, 'gold', 0.7); p.tintLine(cx - 3, f - 9, cx + 2, f - 9, -2); p.rect(cx - 1, f - 12, 2, 3, 'cloth-black', 0.1); break;
    }
    case 'lever': case 'lever-down': { const s = t.shape === 'lever' ? -1 : 1; box(cx - 9, f - 5, 18, 6, stone, 4); p.layer = 2; p.rect(cx - 5, f - 8, 10, 2, 'cloth-black', 0.1); p.layer = 3; p.limb(cx, f - 7, cx + s * 9, f - 21, 1.4, 1.2, 'metal', 0); p.oval(cx + s * 9.6, f - 22, 3, 3, c || 'cloth-red', 0.06); break; }
    case 'door': case 'door-open': {
      const open = t.shape === 'door-open', arch = (half: number, top: number, m: string, l: number | ((x: number, y: number) => number)): void => { for (let y = f - top; y <= f + 1; y++) for (let x = Math.ceil(-half); x <= half; x++) { const v = f - top + half * 0.62 - y; if (v > 0 && (x / half) ** 2 + (v / (half * 0.62)) ** 2 > 1) continue; p.dot(cx + x, y, m, typeof l === 'number' ? l : l(cx + x, y)); } };
      // A frame of dressed stone, then the leaf, or the dark beyond it.
      arch(16, 45, stone, (x, y) => ((y - f + 60) % 7 === 0 ? 0.1 : (x + y) % 40 < 0 ? 0.3 : x < cx ? 0.7 : 0.5)); p.layer = 2;
      if (open) { arch(11.5, 40, 'cloth-black', 0.04); p.layer = 3; p.poly([[cx - 11, f - 34], [cx - 7, f - 32], [cx - 7, f + 1], [cx - 11, f + 1]], 'wood', (x) => (x < cx - 10 ? 0.7 : 0.3)); p.rect(cx - 6, f - 1, 17, 3, stone, 0.3); }
      else { arch(11.5, 40, wood, (x) => ((x - cx + 12) % 6 === 0 ? 0.1 : (x - cx + 12) % 6 === 1 ? 0.7 : 0.5)); for (const y of [31, 9]) { p.rect(cx - 11, f - y, 16, 2, 'metal', 0.3); p.tintLine(cx - 11, f - y, cx + 4, f - y, 1); p.dot(cx + 5, f - y, 'metal', 0.3); for (const x of [-9, -3, 3]) p.dot(cx + x, f - y, 'metal', 0.95); } p.oval(cx + 7, f - 17, 1.8, 2.2, 'gold', 0.1); p.dot(cx + 7, f - 17, 'cloth-black', 0.1); }
      p.layer = 4; p.poly([[cx - 2.4, f - 48], [cx + 2.4, f - 48], [cx + 1.6, f - 40], [cx - 1.6, f - 40]], stone, 0.8); break;
    }
    case 'grate': box(cx - 17, f - 42, 34, 44, stone, 0, 0.4); blocks(cx - 17, f - 42, 34, 44, 12, 7); p.layer = 2; p.rect(cx - 13, f - 37, 26, 39, 'cloth-black', 0.04); for (let x = -10; x <= 10; x += 5) { p.tube(cx + x, f - 37, f + 1, 1, 1, c && c !== stone ? c : 'metal', -0.16); p.dot(cx + x, f + 1, 'metal', 0.9); } for (const y of [28, 13]) { p.rect(cx - 13, f - y, 26, 2, 'metal', 0.3); for (let x = -10; x <= 10; x += 5) p.dot(cx + x, f - y, 'metal', 0.95); } break;
    case 'window':
      p.rect(cx - 11, f - 32, 22, 26, 'wood-dark', 0.5); p.tintLine(cx - 11, f - 32, cx + 10, f - 32, 2); p.rect(cx - 8, f - 29, 16, 18, '!lamp', 0.62);
      // Small panes in lead, brightest where the lamp stands.
      for (let y = 0; y < 18; y++) for (let x = 0; x < 16; x++) { const g = Math.hypot(x - 6, y - 11); p.dot(cx - 8 + x, f - 29 + y, g < 4.4 ? '!cloth-white' : '!lamp', g < 4.4 ? 0.7 : g < 8 ? 0.72 : 0.5); }
      for (const y of [6, 12]) p.line(cx - 8, f - 29 + y, cx + 7, f - 29 + y, 'wood-dark', 0.3); p.line(cx - 4, f - 29, cx - 4, f - 12, 'wood-dark', 0.3); p.line(cx + 3, f - 29, cx + 3, f - 12, 'wood-dark', 0.3); p.line(cx, f - 29, cx, f - 12, 'wood-dark', 0.5);
      p.layer = 2; p.rect(cx - 13, f - 10, 26, 5, 'wood', 0.5); p.tintLine(cx - 13, f - 10, cx + 12, f - 10, 1); for (let i = 0; i < 9; i++) { p.oval(cx - 11 + i * 2.8, f - 11 - (i % 2), 1.6, 1.6, i % 3 === 1 ? 'flower' : 'foliage-2', 0.1); } break;
    case 'statue':
      box(cx - 14, f - 11, 28, 12, stone, 5); p.tintLine(cx - 9, f - 6, cx + 8, f - 6, -2); p.layer = 2; box(cx - 11, f - 18, 22, 5, stone, 3);
      // A robed ringer, hands folded on a bell rope.
      p.layer = 3; p.tube(cx, f - 46, f - 19, 5.4, 9, stone, 0); for (const [x0, x1] of [[-3, -6], [1, 1], [4, 6]] as const) p.tintLine(cx + x0, f - 38, cx + x1, f - 19, -1.4); p.layer = 4; p.curve([cx - 6, f - 44], [cx - 8, f - 36], [cx, f - 33], 2.4, 1.8, stone, 0.06); p.curve([cx + 6, f - 44], [cx + 8, f - 36], [cx + 1, f - 33], 2.4, 1.8, stone, -0.1); p.layer = 5; p.line(cx, f - 34, cx, f - 22, stone, 0.9);
      p.layer = 6; p.oval(cx, f - 52, 4.6, 5.6, stone, -0.06); p.layer = 7; p.oval(cx, f - 53, 6.8, 7.6, stone, 0.04, (x, y) => ((x - cx) / 4) ** 2 + ((y - f + 50) / 5.4) ** 2 > 1); p.curve([cx - 6, f - 48], [cx, f - 42], [cx + 6, f - 48], 1.6, 1.6, stone, 0); for (let i = 0; i < 7; i++) p.dot(cx - 8 + ((i * 7) % 16), f - 18 - ((i * 5) % 22), 'foliage-2', 0.4); break;
    case 'anvil':
      // An anvil on its block. With an accent, a sword stands in it, and shines.
      p.tube(cx, f - 12, f, 9, 10, 'wood-dark', 0); p.tintLine(cx - 8, f - 8, cx + 8, f - 8, -1); p.layer = 2; box(cx - 8, f - 17, 16, 5, stone, 0); p.layer = 3; box(cx - 15, f - 25, 28, 8, stone, 0, 0.6); p.poly([[cx + 13, f - 25], [cx + 21, f - 24], [cx + 13, f - 18]], stone, 0.5);
      if (a !== '') {
        p.layer = 4; p.rect(cx - 2, f - 47, 4, 23, '!cloth-white', 0.9); p.line(cx + 1, f - 47, cx + 1, f - 25, `!${a}`, 0.7);
        p.layer = 5; p.rect(cx - 7, f - 50, 14, 3, a, 0.7); p.rect(cx - 1, f - 57, 3, 7, 'leather', 0.5); p.oval(cx + 0.5, f - 58, 2.4, 2.4, a, 0.2);
      } break;
    case 'plinth':
      // What a statue stands on, with nothing standing on it.
      box(cx - 14, f - 11, 28, 12, stone, 5); p.tintLine(cx - 9, f - 6, cx + 8, f - 6, -2); p.layer = 2; box(cx - 11, f - 18, 22, 5, stone, 3);
      for (const x of [-7, -2, 5]) p.dot(cx + x, f - 19 + (Math.abs(x) % 3), 'foliage-2', 0.4); break;
    case 'pillar':
      p.tube(cx, f - 60, f - 6, 8, 9, stone, 0.02); for (const x of [-6, -2, 2, 6]) p.tintLine(cx + x, f - 57, cx + x * 1.1, f - 8, -1); for (const x of [-5, -1]) p.tintLine(cx + x, f - 57, cx + x * 1.1, f - 8, 0.8);
      p.layer = 2; p.tube(cx, f - 9, f - 6, 10, 11, stone, 0.05); box(cx - 13, f - 5, 26, 6, stone, 0); p.tube(cx, f - 62, f - 58, 11, 8.6, stone, 0.04); p.layer = 3; box(cx - 13, f - 69, 26, 6, stone, 0, 0.6); p.tintLine(cx + 4, f - 40, cx + 1, f - 35, -2); p.tintLine(cx + 1, f - 35, cx + 3, f - 31, -2); break;
    case 'rubble': for (let i = 0; i < 12; i++) { p.layer = 1 + i; const r = 3 + hash(i, seed) * 3.6, x = Math.round(cx - 13 + hash(i, seed, 1) * 26), y = Math.round(f - 12 + i * 1.1); p.poly([[x - r, y - r * 0.3], [x - r * 0.4, y - r], [x + r * 0.7, y - r * 0.8], [x + r * 1.1, y], [x + r * 0.6, y + r * 0.6], [x - r * 0.8, y + r * 0.5]], stone, (X, Y) => (Y < y - r * 0.35 ? 0.72 : X > x + r * 0.5 ? 0.3 : 0.5)); } break;
    case 'boat': {
      const rim = (x: number): number => f - 16 - (Math.abs(x) / 34) ** 2.2 * 8;
      for (let x = -34; x <= 34; x++) { const s = Math.sqrt(1 - (x / 35) ** 2); for (let y = rim(x) - 5 * s; y <= rim(x) + 2; y++) p.dot(cx + x, y, wood, 0.1 + (y < rim(x) - 5 * s + 1.5 ? 0.6 : 0.2)); }
      p.layer = 2; for (const x of [-14, 2, 17]) { p.rect(cx + x, f - 21, 4, 6, wood, 0.7); p.tintLine(cx + x + 3, f - 21, cx + x + 3, f - 16, -2); }
      p.layer = 3; for (let x = -34; x <= 34; x++) { const s = Math.sqrt(1 - (x / 35) ** 2), deep = 15 * s ** 0.8 + 2; for (let y = 0; y < deep; y++) p.dot(cx + x, rim(x) + y + 1, wood, y < 2 ? 0.9 : y % 5 === 1 ? 0.12 : x > 18 ? 0.3 : 0.5); }
      p.layer = 4; p.limb(cx - 20, f - 27, cx + 24, f - 14, 0.9, 0.9, 'wood', 0.1); p.oval(cx - 23, f - 28, 5, 2.2, 'wood', 0.08); p.curve([cx + 28, f - 18], [cx + 33, f - 10], [cx + 27, f - 6], 0.8, 0.8, 'reed', 0.1); break;
    }
    case 'altar':
      box(cx - 22, f - 21, 44, 22, stone, 9); blocks(cx - 20, f - 17, 40, 17, 13, 8); p.layer = 2; box(cx - 24, f - 23, 48, 4, stone, 9, 0.6); p.layer = 3; p.rect(cx - 9, f - 32, 18, 28, c && c !== stone ? c : 'cloth-red', 0.5); p.tintLine(cx - 9, f - 32, cx - 9, f - 5, 1); p.tintLine(cx + 8, f - 32, cx + 8, f - 5, -1); for (let y = 23; y > 19; y--) p.tintLine(cx - 9, f - y, cx + 8, f - y, y > 21 ? 1 : 0); p.rect(cx - 9, f - 6, 18, 2, 'gold', 0.7); for (let x = -9; x < 9; x += 2) p.dot(cx + x, f - 4, 'gold', 0.5); for (const [x, y] of [[0, 17], [0, 16], [0, 15], [0, 14], [0, 13], [-1, 15], [-2, 15], [1, 15], [2, 15]] as const) p.dot(cx + x, f - y, 'gold', 0.8);
      p.layer = 4; for (const k of [-1, 1]) { p.tube(cx + k * 16, f - 36, f - 27, 1.4, 1.4, 'cloth-white', 0); p.tube(cx + k * 16, f - 27, f - 26, 2.6, 2.6, 'gold', 0); flame(p, cx + k * 16, f - 37, 0.6); } break;
    case 'bed':
      p.layer = 1; box(cx - 15, f - 40, 30, 14, 'wood', 0, 0.55); boards(cx - 13, f - 37, 26, 10, 5); p.layer = 2; box(cx - 14, f - 28, 28, 28, 'cloth-white', 0, 0.6); p.layer = 3; p.oval(cx, f - 27, 10, 4.4, 'cloth-white', 0.06); p.tintLine(cx - 4, f - 27, cx + 1, f - 26, -1);
      p.layer = 4; p.rect(cx - 14, f - 20, 28, 20, c || 'cloth-blue', 0.5); p.rect(cx - 14, f - 21, 28, 4, c || 'cloth-blue', 0.75); p.tintLine(cx - 14, f - 17, cx + 13, f - 17, -1); for (const x of [-8, 1, 8]) p.tintLine(cx + x, f - 14, cx + x + 1, f - 3, -1); for (let x = 10; x < 14; x++) p.tintLine(cx + x, f - 16, cx + x, f - 1, -1); p.layer = 5; box(cx - 15, f - 4, 30, 5, 'wood', 0); break;
    case 'table':
      for (const x of [-15, 12]) box(cx + x, f - 11, 4, 12, wood, 0, 0.3); p.layer = 2; box(cx - 18, f - 15, 36, 4, wood, 11); boards(cx - 17, f - 25, 34, 9, 4, false); p.layer = 3; p.oval(cx - 7, f - 20, 5, 2.6, 'cloth-white', 0); p.oval(cx - 7, f - 20, 3, 1.5, 'leather', 0.16); p.layer = 4; p.tube(cx + 6, f - 26, f - 19, 2.4, 2.6, 'metal', -0.04); p.tube(cx + 6, f - 27, f - 27, 2.4, 2.4, 'cloth-white', 0.2); p.dot(cx + 9, f - 24, 'metal', 0.4); p.dot(cx + 9, f - 23, 'metal', 0.4); p.layer = 5; p.oval(cx + 13, f - 19, 2.2, 1.8, 'cloth-gold', 0.06); break;
    case 'counter': box(cx - 16, f - 18, 32, 19, wood, 0, 0.45); boards(cx - 16, f - 14, 32, 14, 8); p.rect(cx - 16, f - 3, 32, 4, wood, 0.3); p.layer = 2; box(cx - 16, f - 20, 32, 4, wood, 10, 0.62); p.tintLine(cx - 10, f - 26, cx + 2, f - 26, -1); p.tintLine(cx - 1, f - 23, cx + 11, f - 23, -1); break;
    case 'pew': for (const x of [-16, 13]) box(cx + x, f - 20, 3, 21, wood, 0, 0.3); p.layer = 2; box(cx - 15, f - 19, 30, 11, wood, 2, 0.5); boards(cx - 13, f - 17, 26, 8, 6); p.layer = 3; box(cx - 16, f - 6, 32, 4, wood, 4); break;
    case 'bookcase':
      box(cx - 16, f - 46, 32, 47, 'wood-dark', 0, 0.45); p.layer = 2; box(cx - 18, f - 49, 36, 4, 'wood-dark', 0, 0.65); p.layer = 3;
      for (let s = 0; s < 4; s++) {
        const y = f - 34 + s * 11; p.rect(cx - 13, y - 9, 26, 9, 'cloth-black', 0.08); p.rect(cx - 13, y, 26, 2, 'wood', 0.5); p.tintLine(cx - 13, y, cx + 12, y, 1);
        for (let x = -13, i = 0; x < 12; i++) { const w = hash(i, s, 6) > 0.6 ? 3 : 2, h = 5 + Math.floor(hash(i, s + seed) * 4), m = ['cloth-red', 'cloth-green', 'leather', 'cloth-blue', 'cloth-gold', 'cloth-violet'][Math.floor(hash(i, s, 4) * 6)]!; if (hash(i, s, 8) > 0.12 && x + w <= 13) { p.rect(cx + x, y - h, w, h, m, 0.5); p.tintLine(cx + x, y - h, cx + x, y - 1, 1); p.dot(cx + x + (w >> 1), y - h + 2, 'gold', 0.7); } x += w; }
      }
      break;
    case 'hearth':
      box(cx - 23, f - 47, 46, 48, stone, 0, 0.5); blocks(cx - 23, f - 47, 46, 48, 12, 7); p.layer = 2; for (let y = -26; y <= 1; y++) for (let x = -13; x <= 13; x++) { const v = -26 + 8 - y; if (v > 0 && (x / 13) ** 2 + (v / 8) ** 2 > 1) continue; p.dot(cx + x, f + y, 'cloth-black', y > -8 && Math.abs(x) < 10 ? 0.3 : 0.06); }
      p.layer = 3; box(cx - 26, f - 34, 52, 5, 'wood', 0, 0.6); for (const x of [-18, 15]) { p.tube(cx + x, f - 40, f - 35, 1.4, 1.6, 'cloth-white', 0); p.dot(cx + x, f - 41, '!lamp', 0.8); } p.tube(cx, f - 41, f - 35, 2, 3.4, 'cloth-blue', 0.04);
      p.layer = 4; p.limb(cx - 9, f - 1, cx + 8, f - 4, 2, 2, 'wood-dark', 0.06); p.layer = 5; p.limb(cx + 9, f - 1, cx - 7, f - 5, 2, 2, 'wood-dark', 0.06); p.layer = 6; flame(p, cx - 1, f - 5, 2.3); p.layer = 7; box(cx - 16, f - 1, 32, 4, stone, 0); break;
    case 'stall': {
      const cloth = c || 'cloth-red';
      for (const k of [-1, 1]) post(cx + k * 29, f - 46, f, 1.7); p.layer = 2; box(cx - 30, f - 14, 60, 15, 'wood', 8); boards(cx - 30, f - 13, 60, 13, 10); p.layer = 3;
      [['cloth-red', 0], ['foliage-2', 1], ['gold', 2]].forEach(([m, k]) => { const x = cx - 27 + (k as number) * 18; box(x, f - 20, 16, 7, 'wood-dark', 0, 0.5); for (let i = 0; i < 10; i++) { p.layer++; p.oval(x + 2 + (i % 5) * 3, f - 21 - (i > 4 ? -1.4 : 1), 2, 1.9, m as string, 0.06); } });
      p.layer = 40; for (let x = -34; x <= 34; x++) { const n = Math.floor((x + 34) / 9.9), u = (x + 34) % 9.9, m = n % 2 ? cloth : 'cloth-white', hang = u > 1 && u < 9 ? (u > 2.4 && u < 7.6 ? 4 : 3) : 1, lean = Math.abs(x) > 31 ? 3 : 0; for (let y = lean; y < 15 + hang; y++) p.dot(cx + x, f - 58 + y, m, y >= 14 ? (y === 14 ? 0.9 : 0.4) : y < 3 ? 0.9 : y > 11 ? 0.5 : 0.7); }
      break;
    }
    case 'fence': for (const y of [14, 7]) { p.rect(cx - 20, f - y, 40, 3, wood, 0.5); p.tintLine(cx - 20, f - y, cx + 19, f - y, 1); p.tintLine(cx - 20, f - y + 2, cx + 19, f - y + 2, -1); } p.layer = 2; for (const x of [-11, 0, 11]) { p.rect(cx + x - 2, f - 18, 4, 19, wood, 0.5); p.rect(cx + x - 1, f - 20, 2, 2, wood, 0.7); p.tintLine(cx + x - 2, f - 18, cx + x - 2, f, 1); p.tintLine(cx + x + 1, f - 18, cx + x + 1, f, -1); p.dot(cx + x, f - 13, 'metal', 0.3); p.dot(cx + x, f - 6, 'metal', 0.3); } break;
    case 'peak': {
      // One in four is a great mountain and one a lesser; the crags between let each be seen.
      const snow = a || 'cloth-white';
      if (seed === 0) { p.layer = 1; peak(p, cx - 24, f - 3, 25, 46, stone, snow, 11); p.layer = 2; peak(p, cx + 27, f - 2, 22, 38, stone, snow, 14); p.layer = 3; peak(p, cx + 1, f, 42, 80, stone, snow, 1); }
      else if (seed === 2) { p.layer = 1; peak(p, cx + 18, f - 2, 24, 34, stone, snow, 13); p.layer = 3; peak(p, cx - 6, f, 32, 56, stone, snow, 3); }
      else { p.layer = 1; peak(p, cx + (seed === 1 ? 12 : -13), f - 2, 17, 21, stone, stone, seed + 11); p.layer = 3; peak(p, cx + (seed === 1 ? -7 : 8), f, 21, 29, stone, stone, seed + 1); }
      // Fallen rock and a few firs at the foot, so that it grows out of the ground.
      const reach = [40, 24, 32, 24][seed]!;
      for (let i = 0; i < 8; i++) { const x = Math.round(cx - reach + hash(i, seed, 77) * reach * 2), y = f + 1 + Math.round(hash(i, seed, 78) * 3), r = 1.6 + hash(i, seed, 79) * 2; p.layer = 4 + i; p.oval(x, y - r * 0.5, r * 1.3, r, stone, -0.02); }
      for (let i = 0; i < 3; i++) { p.layer = 14 + i; sapling(p, Math.round(cx - reach + 4 + ((i * 23 + seed * 11) % (reach * 2 - 8))), f + 1 + (i % 2) * 2, 11 + ((i + seed) % 3) * 2, 'foliage'); } break;
    }
    case 'grove': {
      const firs = [[-13, -9, 19], [3, -10, 21], [-5, -5, 22], [13, -6, 20], [-15, 1, 23], [8, 1, 25], [-3, 3, 20]] as const;
      firs.forEach(([x, y, h], i) => { p.layer = 1 + i; sapling(p, cx + x + Math.round((hash(i, seed, 80) - 0.5) * 5), f + y, h + Math.round((hash(i, seed, 81) - 0.5) * 7), hash(i, seed, 82) > 0.62 ? a || 'foliage-2' : c || 'foliage'); }); break;
    }
    case 'hamlet': {
      const roof = a || 'roof', wall = c || 'plaster';
      p.layer = 1; for (let x = -50; x <= 50; x++) for (let y = -30; y <= 5; y++) if ((x / 50) ** 2 + ((y + 12) / 17) ** 2 < 1 - (noise(x / 4, y / 4, 83) - 0.3) * 0.3) p.dot(cx + x, f + y, 'sand', 0.5 - (hash(x >> 1, y, 84) > 0.86 ? 0.2 : 0));
      // The chapel stands behind, and its spire marks the place from far off.
      p.layer = 2; p.rect(cx - 5, f - 52, 11, 32, 'stone', 0.7); p.rect(cx + 3, f - 52, 3, 32, 'stone', 0.4); blocks(cx - 5, f - 50, 11, 28, 6, 5); p.rect(cx - 1, f - 48, 3, 6, 'cloth-black', 0.1); p.rect(cx, f - 46, 1, 3, 'gold', 0.8);
      p.layer = 3; p.poly([[cx, f - 69], [cx + 8, f - 51], [cx - 7, f - 51]], 'roof-2', (x, y) => ((y - f + 90) % 4 === 0 ? 0.3 : x < cx ? 0.7 : 0.45)); p.rect(cx, f - 71, 1, 4, 'gold', 0.8);
      cottage(p, cx - 36, f - 22, 20, 11, wall, 'roof-2', 4); cottage(p, cx + 15, f - 23, 21, 11, wall, roof, 4); cottage(p, cx - 24, f - 12, 20, 12, wall, roof, 7); cottage(p, cx + 27, f - 8, 20, 11, wall, 'roof-2', 7); cottage(p, cx - 47, f - 7, 21, 12, wall, roof, 10); cottage(p, cx + 9, f - 5, 21, 12, wall, roof, 10);
      p.layer = 14; p.oval(cx - 2, f - 6, 5, 2.6, 'stone', 0.1); p.oval(cx - 2, f - 7, 3.2, 1.4, 'water', 0); for (const x of [-46, 44]) { p.layer = 15; sapling(p, cx + x, f - 1, 17, 'foliage'); p.layer = 16; sapling(p, cx + x * 0.9, f + 3, 14, 'foliage-2'); }
      for (let x = -46; x <= 46; x += 5) if (Math.abs(x) > 9) { p.layer = 17; p.rect(cx + x, f - 1, 2, 6, 'wood', 0.6); if (Math.abs(x + 5) > 9 && x < 44) p.rect(cx + x + 2, f + 1, 3, 1, 'wood', 0.7); } break;
    }
    case 'citadel': {
      const roof = a || 'roof-2';
      const tower = (x: number, foot: number, r: number, h: number, layer: number, flag: boolean): void => {
        p.layer = layer; p.tube(x, foot - h, foot, r, r + 1, stone, 0.06); for (let y = 5; y < h; y += 5) for (let i = -r + ((y / 5) % 2) * 3; i < r; i += 6) p.tintLine(x + i, foot - h + y, x + i + 3, foot - h + y, -1); p.rect(x - 1, foot - h + 9, 2, 5, 'cloth-black', 0.1);
        p.layer = layer + 1; p.tube(x, foot - h - 4, foot - h, r + 2, r + 1, stone, 0.12); p.layer = layer + 2; const tip = foot - h - 4 - Math.round(r * 2.3);
        p.poly([[x, tip], [x + r + 3, foot - h - 3], [x - r - 3, foot - h - 3]], roof, (X, Y) => ((Y - tip) % 4 === 3 ? 0.3 : X < x - r * 0.2 ? 0.75 : X < x + r * 0.5 ? 0.55 : 0.35)); if (flag) { p.rect(x, tip - 8, 1, 9, 'wood-dark', 0.5); p.poly([[x + 1, tip - 8], [x + 9, tip - 6], [x + 1, tip - 3]], 'cloth-red', 0.65); }
      };
      const wall = (x0: number, x1: number, foot: number, h: number, layer: number): void => {
        p.layer = layer; p.rect(x0, foot - h, x1 - x0 + 1, h, stone, 0.55); blocks(x0, foot - h + 2, x1 - x0 + 1, h - 2, 8, 5); for (let x = x0; x <= x1; x += 6) { p.rect(x, foot - h - 4, Math.min(4, x1 - x + 1), 4, stone, 0.7); p.tintLine(x, foot - h - 4, Math.min(x1, x + 3), foot - h - 4, 1); }
      };
      wall(cx - 42, cx + 42, f - 24, 20, 1); tower(cx - 40, f - 20, 6, 32, 2, false); tower(cx + 40, f - 20, 6, 32, 2, false);
      // The keep, over the roofs of the town.
      p.layer = 6; p.rect(cx - 15, f - 72, 31, 46, stone, 0.6); p.rect(cx + 8, f - 72, 8, 46, stone, 0.38); blocks(cx - 15, f - 70, 31, 42, 8, 6); for (let x = -16; x <= 14; x += 6) p.rect(cx + x, f - 77, 4, 6, stone, 0.72); for (const x of [-9, -1, 7]) { p.rect(cx + x, f - 62, 3, 6, '!lamp', 0.72); p.rect(cx + x, f - 49, 3, 5, 'cloth-black', 0.1); }
      tower(cx + 1, f - 72, 6, 12, 8, true); cottage(p, cx - 34, f - 18, 18, 10, 'plaster', 'roof', 11); cottage(p, cx + 17, f - 18, 18, 10, 'plaster', 'roof', 11); cottage(p, cx - 16, f - 14, 17, 10, 'plaster', 'roof', 13); cottage(p, cx + 3, f - 15, 16, 10, 'plaster', 'roof', 13);
      wall(cx - 48, cx + 48, f + 1, 17, 16); tower(cx - 48, f + 3, 6, 28, 17, true); tower(cx + 48, f + 3, 6, 28, 17, true); tower(cx - 14, f + 3, 5, 26, 20, false); tower(cx + 14, f + 3, 5, 26, 20, false);
      p.layer = 24; p.rect(cx - 8, f - 19, 17, 21, stone, 0.68); p.layer = 25; for (let y = -14; y <= 2; y++) for (let x = -6; x <= 6; x++) if (y > -8 || (x / 6) ** 2 + ((y + 8) / 6) ** 2 <= 1) p.dot(cx + x, f + y, y < -6 || Math.abs(x) % 3 !== 0 ? 'wood-dark' : 'wood', y < -11 ? 0.1 : 0.5);
      for (const x of [-29, 28]) { p.layer = 26; p.rect(cx + x - 2, f - 13, 5, 10, 'cloth-red', 0.55); p.dot(cx + x, f - 3, 'cloth-red', 0.5); p.rect(cx + x, f - 11, 1, 5, 'gold', 0.8); } break;
    }
    case 'shrine':
      for (const [w, y] of [[20, 0], [16, -4]] as const) { p.layer = 1 - y / 4; box(cx - w, f + y - 2, w * 2, 4, stone, 2, 0.5); }
      p.layer = 3; p.rect(cx - 11, f - 32, 22, 27, stone, 0.35); p.layer = 4; p.rect(cx - 6, f - 27, 12, 21, 'cloth-black', 0.1); p.oval(cx - 0.5, f - 14, 5, 7, '!lamp', 0.05); p.rect(cx - 1, f - 15, 2, 7, 'cloth-white', 0.85); p.dot(cx - 1, f - 17, '!cloth-white', 0.95); p.dot(cx, f - 17, '!cloth-white', 0.95);
      p.layer = 5; for (const k of [-1, 1]) { p.tube(cx + k * 12, f - 33, f - 6, 2.4, 2.8, stone, 0.1); p.rect(cx + k * 12 - 4, f - 35, 8, 3, stone, 0.75); }
      p.layer = 6; p.poly([[cx, f - 52], [cx + 20, f - 35], [cx - 20, f - 35]], a || 'roof-2', (x, y) => ((y - f + 60) % 4 === 0 ? 0.3 : x < cx ? 0.7 : 0.45)); p.tintLine(cx - 19, f - 35, cx + 19, f - 35, -1); p.rect(cx - 1, f - 55, 2, 5, 'gold', 0.75); p.oval(cx - 0.5, f - 41, 2.4, 2.4, 'gold', 0.1);
      for (let i = 0; i < 6; i++) { p.layer = 7 + i; p.oval(cx - 17 + ((i * 13) % 35), f + 2 - (i % 2), 1.8, 1.5, i % 2 ? 'flower' : 'foliage-2', 0.1); } break;
    case 'mark': for (let i = 0; i < 40; i++) { const g = (i / 40) * Math.PI * 2; if (i % 5 < 3) p.dot(cx + Math.cos(g) * 12, f - 6 + Math.sin(g) * 6, `!${c || 'ghost'}`, 0.8); if (i % 10 === 0) for (let k = 0; k < 5; k++) p.dot(cx + Math.cos(g) * 9, f - 6 + Math.sin(g) * 4 - k * 2, `!${c || 'ghost'}`, 0.9 - k * 0.14); } break;
    default:
  }
}
