// Things that stand on the ground: painted upright, with their foot at the bottom middle of the picture.

import { type DataOf } from 'display-engine/core';
import { type PropKind } from '../sim/kinds.ts';
import { hash, Pix, type Image, type Palette } from './pix.ts';

export type Prop = Readonly<DataOf<typeof PropKind.schema>>;

/** Room below the foot, for things that reach toward the viewer. */
export const PROP_BASE = 6;

const SIZES: Partial<Record<Prop['shape'], [number, number]>> = {
  tree: [68, 88], pine: [52, 92], deadtree: [60, 76], well: [44, 56], stocks: [44, 46], bell: [52, 72], statue: [40, 72], boat: [72, 42],
  stall: [68, 60], altar: [52, 44], bookcase: [36, 52], pillar: [32, 72], door: [36, 52], 'door-open': [36, 52], grate: [36, 48], hearth: [52, 56],
  lamp: [32, 60], bed: [36, 46], window: [32, 40],
};

export function propImage(prop: Prop, pal: Palette, seed = 0): Image {
  const [w, h] = SIZES[prop.shape] ?? [40, 44];
  const p = new Pix(w, h);
  draw(p, prop, w / 2, h - PROP_BASE, seed);
  return p.finish(pal);
}

function leaves(p: Pix, cx: number, cy: number, rx: number, ry: number, m: string, m2: string, seed: number): void {
  // Clumps, back to front, each lit as a ball, then leaves picked out of them.
  const clumps: [number, number, number][] = [];
  for (let i = 0; i < 15; i++) { const a = hash(i, seed, 1) * Math.PI * 2, d = Math.sqrt(hash(i, seed, 2)) * 0.72; clumps.push([cx + Math.cos(a) * d * rx, cy + Math.sin(a) * d * ry, 0.34 + hash(i, seed, 3) * 0.16]); }
  clumps.sort((a, b) => b[1] - a[1]);
  p.oval(cx, cy, rx * 0.9, ry * 0.9, m, -0.24);
  clumps.forEach(([x, y, r], i) => { p.layer = 3 + i; p.oval(x, y, rx * r * 1.15, ry * r * 1.15, i % 3 === 0 ? m2 : m, -0.02 - ((y - cy) / ry) * 0.13); });
  for (let i = 0; i < rx * ry * 0.5; i++) {
    const x = cx + (hash(i, seed, 5) * 2 - 1) * rx, y = cy + (hash(i, seed, 6) * 2 - 1) * ry;
    if (!p.filled(Math.round(x), Math.round(y)) || !p.filled(Math.round(x), Math.round(y + 2))) continue;
    const top = (y - cy) / ry + (x - cx) / rx * 0.6; p.dot(x, y, m, top < -0.1 ? 0.9 : 0.16); if (hash(i, seed, 7) > 0.5) p.dot(x + 1, y, m, top < -0.1 ? 0.75 : 0.12);
  }
}

function flame(p: Pix, x: number, y: number, k: number): void {
  p.oval(x, y - 3 * k, 2.6 * k, 4 * k, '!cloth-red', 0.1); p.oval(x, y - 2.4 * k, 1.9 * k, 3 * k, '!lamp', 0.15); p.oval(x, y - 1.4 * k, 1 * k, 1.6 * k, '!cloth-white', 0.4);
}

function draw(p: Pix, t: Prop, cx: number, f: number, seed: number): void {
  const c = t.color, a = t.accent;
  const box = (x: number, y: number, w: number, h: number, m: string, top = 5): void => {
    p.rect(x, y, w, h, m, 0.42); p.rect(x, y - top, w, top, m, 0.7); p.line(x, y, x + w - 1, y, m, 0.95); p.line(x + w - 1, y, x + w - 1, y + h - 1, m, 0.16); p.line(x, y + h - 1, x + w - 1, y + h - 1, m, 0.14);
  };
  const wood = c || 'wood', stone = c || 'stone';
  switch (t.shape) {
    case 'tree':
      p.tube(cx, f - 26, f, 3.4, 5.4, a || 'wood-dark', 0); for (const k of [-1, 1]) p.line(cx + k * 3, f - 1, cx + k * 8, f + 1, a || 'wood-dark', 0.36, 2);
      for (let i = 0; i < 8; i++) p.dot(cx - 2 + (i % 4), f - 3 - i * 3, a || 'wood-dark', 0.12);
      leaves(p, cx, f - 50, 31, 28, c || 'foliage', 'foliage-2', seed + 3); break;
    case 'pine':
      p.tube(cx, f - 10, f, 3, 4, a || 'wood-dark');
      // Rows of leafy scales on a tall drop, each lit from the upper left.
      for (let i = 0; i < 11; i++) {
        const y = f - 14 - i * 6.2, half = 19.5 * Math.sin(Math.min(1, (i + 2.2) / 4.4) * Math.PI / 2) * Math.sqrt(1 - (i / 11.4) ** 2), n = Math.max(1, Math.round(half / 3.4));
        for (let j = 0; j <= n; j++) {
          const x = n === 0 ? 0 : -half + (2 * half * j) / n + (i % 2 ? 1.2 : -1.2) * (1 - i / 11), u = x / 20;
          p.layer = 2 + (10 - i); p.oval(cx + x, y - (hash(i, j, seed) > 0.5 ? 1 : 0), 4, 5, hash(j, i, seed + 2) > 0.78 ? 'foliage-2' : c || 'foliage', -0.05 - u * 0.24 + (i - 5) * 0.012);
        }
      }
      break;
    case 'deadtree':
      p.tube(cx, f - 38, f, 3, 5.6, c || 'wood-dark', 0, 2);
      for (const [x0, y0, x1, y1] of [[0, 34, -18, 54], [-10, 46, -24, 48], [1, 38, 16, 60], [10, 52, 25, 56], [0, 38, -3, 66], [-15, 52, -17, 63], [14, 58, 12, 68]] as const) p.line(cx + x0, f - y0, cx + x1, f - y1, c || 'wood-dark', 0.5, y0 < 40 ? 3 : 2);
      break;
    case 'bush': leaves(p, cx, f - 10, 15, 11, c || 'foliage', 'foliage-2', seed); break;
    case 'reeds':
      for (let i = 0; i < 17; i++) { const x = cx - 14 + i * 1.75, h = 15 + hash(i, seed) * 20, b = (hash(i, seed, 2) - 0.5) * 9; p.layer = 1 + (i % 3); p.line(x, f - (i % 3), x + b, f - h, i % 3 ? c || 'reed' : 'foliage-2', 0.34 + (i % 3) * 0.18); if (i % 4 === 1) p.oval(x + b, f - h - 2, 1.5, 3.4, 'wood-dark', 0.08); }
      break;
    case 'flowers':
      for (let i = 0; i < 11; i++) { const x = cx - 13 + hash(i, seed) * 26, y = f - hash(i, seed, 1) * 12; p.line(x, y, x, y - 4, 'foliage', 0.4); p.oval(x, y - 5, 1.6, 1.5, i % 3 ? c || 'flower' : 'cloth-white', 0.3); p.dot(x, y - 5, 'gold', 0.8); }
      break;
    case 'lamp':
      p.tube(cx, f - 40, f, 1.2, 1.6, 'metal', -0.22); p.oval(cx, f, 4, 2, 'metal', -0.1); p.rect(cx - 4, f - 50, 9, 11, c || 'gold', 0.2); p.rect(cx - 3, f - 49, 7, 9, '!lamp', 0.75); p.rect(cx - 1, f - 48, 3, 7, '!cloth-white', 0.9); p.tube(cx, f - 54, f - 51, 1, 5.6, 'metal', -0.1); break;
    case 'brazier': for (const k of [-1, 0, 1]) p.line(cx + k * 3, f - 13, cx + k * 7, f, 'metal', 0.3, 2); p.tube(cx, f - 18, f - 12, 8, 5, 'metal', -0.05); flame(p, cx, f - 17, 2.3); break;
    case 'campfire': for (const [x0, x1] of [[-9, 8], [9, -8], [-3, 3]] as const) p.line(cx + x0, f, cx + x1, f - 6, 'wood', 0.4, 3); for (let i = 0; i < 9; i++) p.oval(cx - 12 + i * 3, f + 1 + (i % 2), 2, 1.6, 'stone', 0); flame(p, cx, f - 3, 2.7); break;
    case 'candles': for (const [x, h] of [[-8, 8], [-2, 14], [4, 6], [9, 10]] as const) { p.tube(cx + x, f - h, f, 1.5, 2, 'cloth-white', -0.08); flame(p, cx + x, f - h, 0.8); } break;
    case 'barrel':
      p.tube(cx, f - 21, f - 11, 8, 10, wood); p.tube(cx, f - 11, f, 10, 8, wood, -0.05); p.oval(cx, f - 21, 8, 3, wood, 0.18); for (const y of [17, 5]) p.tube(cx, f - y, f - y + 1, 9.6, 9.6, 'metal', -0.12); for (let x = -7; x <= 7; x += 4) p.line(cx + x, f - 19, cx + x, f - 1, wood, 0.2); break;
    case 'crate': box(cx - 11, f - 17, 23, 18, wood, 7); p.line(cx - 10, f - 16, cx + 10, f - 1, wood, 0.72, 2); p.rect(cx - 11, f - 17, 3, 18, wood, 0.6); p.rect(cx + 9, f - 17, 3, 18, wood, 0.3); break;
    case 'sign': p.tube(cx, f - 24, f, 1.6, 1.8, 'wood-dark'); p.layer = 2; box(cx - 13, f - 28, 26, 13, wood, 2); for (let i = 0; i < 3; i++) p.line(cx - 9, f - 25 + i * 4, cx + 7 - i * 3, f - 25 + i * 4, wood, 0.08); break;
    case 'grave': p.oval(cx, f + 1, 11, 3, 'earth', -0.12); p.layer = 2; p.tube(cx, f - 16, f, 8, 8, stone); p.oval(cx, f - 16, 8, 7, stone, 0.02, (_x, y) => y <= f - 16); if (a !== 'blank') for (let i = 0; i < 3; i++) p.line(cx - 4, f - 15 + i * 4, cx + 3 - (i % 2) * 2, f - 15 + i * 4, stone, 0.12); p.dot(cx + 6, f - 2, 'foliage', 0.7); p.dot(cx - 7, f - 4, 'foliage', 0.6); break;
    case 'well': p.tube(cx, f - 13, f, 17, 17, stone); for (let i = 0; i < 12; i++) p.line(cx - 15 + (i % 6) * 5.4 + (i > 5 ? 2.6 : 0), f - 11 + (i > 5 ? 6 : 0), cx - 15 + (i % 6) * 5.4 + (i > 5 ? 2.6 : 0), f - 6 + (i > 5 ? 5 : 0), stone, 0.1); p.oval(cx, f - 14, 17, 5, stone, 0.2); p.oval(cx, f - 14, 13, 3.4, 'water', -0.3); p.layer = 2; for (const k of [-1, 1]) p.tube(cx + k * 15, f - 38, f - 13, 1.4, 1.4, 'wood-dark'); p.layer = 3; p.tube(cx, f - 48, f - 37, 8, 20, a || 'roof'); p.line(cx, f - 37, cx, f - 24, 'wood', 0.6); p.tube(cx, f - 25, f - 20, 3, 2.4, 'wood'); break;
    case 'stocks': for (const k of [-1, 1]) p.tube(cx + k * 15, f - 27, f, 2, 2, 'wood-dark'); p.layer = 2; p.rect(cx - 19, f - 26, 38, 11, wood, 0.5); p.line(cx - 19, f - 26, cx + 18, f - 26, wood, 0.9); p.line(cx - 19, f - 21, cx + 18, f - 21, wood, 0.08); for (const [x, r] of [[0, 4], [-11, 2], [11, 2]] as const) p.oval(cx + x, f - 21, r, r * 0.9, 'cloth-black', -0.3); break;
    case 'bell': for (const k of [-1, 1]) p.tube(cx + k * 21, f - 58, f, 2.4, 3, 'wood-dark'); p.rect(cx - 24, f - 62, 48, 5, 'wood-dark', 0.5); p.layer = 2; p.tube(cx, f - 57, f - 52, 2, 3, 'metal'); p.tube(cx, f - 52, f - 32, 8, 11, c || 'bell', 0.04); p.tube(cx, f - 32, f - 24, 11, 16.5, c || 'bell'); p.tube(cx, f - 24, f - 22, 17, 17, c || 'bell', 0.14); p.line(cx - 9, f - 44, cx + 9, f - 44, c || 'bell', 0.14); p.oval(cx, f - 20, 3, 3, 'metal', -0.1); break;
    case 'chest': case 'chest-open': {
      const open = t.shape === 'chest-open';
      if (open) { p.rect(cx - 12, f - 25, 24, 10, wood, 0.28); p.rect(cx - 12, f - 25, 24, 2, 'gold', 0.5); }
      p.layer = 2; p.rect(cx - 12, f - 12, 24, 13, wood, 0.42); p.line(cx + 11, f - 12, cx + 11, f, wood, 0.16);
      if (open) p.rect(cx - 11, f - 15, 22, 4, 'cloth-black', 0.05); else { p.tube(cx, f - 20, f - 12, 10.6, 12, wood, 0.12); p.line(cx - 12, f - 12, cx + 11, f - 12, wood, 0.08); }
      for (const x of [-12, -1, 10]) p.rect(cx + x, open ? f - 12 : f - 19 + (x === -1 ? -1 : 0), 2, open ? 13 : 20, 'gold', 0.5);
      p.rect(cx - 2, f - 13, 4, 5, 'gold', 0.8); p.dot(cx, f - 11, 'cloth-black', 0); break;
    }
    case 'lever': case 'lever-down': { const s = t.shape === 'lever' ? -1 : 1; p.oval(cx, f - 2, 10, 5, stone, 0.02); p.layer = 2; p.line(cx, f - 4, cx + s * 9, f - 19, 'metal', 0.6, 2); p.oval(cx + s * 9, f - 20, 3, 3, c || 'cloth-red', 0.1); break; }
    case 'door': case 'door-open': {
      const open = t.shape === 'door-open';
      p.rect(cx - 14, f - 38, 28, 40, 'wood-dark', 0.3); p.oval(cx, f - 36, 14, 6, 'wood-dark', 0); p.layer = 2;
      if (open) { p.rect(cx - 11, f - 35, 22, 36, 'cloth-black', 0.02); p.oval(cx, f - 34, 11, 4, 'cloth-black', -0.4); }
      else { p.oval(cx, f - 34, 11, 4, wood, 0); for (let x = 0; x < 22; x++) p.line(cx - 11 + x, f - 34, cx - 11 + x, f + 1, wood, x % 6 === 0 ? 0.12 : 0.5 - x * 0.008); for (const y of [30, 8]) p.line(cx - 11, f - y, cx + 8, f - y, 'metal', 0.4, 2); p.oval(cx + 6, f - 17, 2, 2, 'gold', 0.1); }
      break;
    }
    case 'grate': p.rect(cx - 16, f - 40, 32, 42, stone, 0.2); p.layer = 2; p.rect(cx - 13, f - 37, 26, 38, 'cloth-black', 0.04); for (let x = -11; x <= 11; x += 5) p.tube(cx + x, f - 37, f + 1, 1, 1, c && c !== stone ? c : 'metal', -0.08); for (const y of [28, 13]) p.rect(cx - 13, f - y, 26, 2, 'metal', 0.4); break;
    case 'window': p.rect(cx - 10, f - 30, 20, 22, 'wood-dark', 0.4); p.rect(cx - 8, f - 28, 16, 18, '!lamp', 0.62); p.rect(cx - 7, f - 27, 5, 7, '!cloth-white', 0.75); p.line(cx, f - 28, cx, f - 11, 'wood-dark', 0.4, 2); p.line(cx - 8, f - 19, cx + 7, f - 19, 'wood-dark', 0.4); break;
    case 'statue': box(cx - 13, f - 11, 26, 12, stone, 5); p.layer = 2; p.tube(cx, f - 42, f - 14, 6, 9, stone); p.layer = 3; for (const k of [-1, 1]) p.line(cx + k * 6, f - 40, cx + k * 3, f - 30, stone, k < 0 ? 0.6 : 0.3, 3); p.oval(cx, f - 48, 6, 7, stone, 0.03); p.layer = 4; p.oval(cx, f - 50, 8, 8.4, stone, 0.03, (x, y) => ((x - cx) / 5) ** 2 + ((y - f + 47) / 6) ** 2 > 1); break;
    case 'pillar': p.rect(cx - 12, f - 5, 24, 6, stone, 0.44); p.tube(cx, f - 58, f - 5, 8.4, 9, stone); for (const x of [-5, 0, 5]) p.line(cx + x, f - 56, cx + x, f - 6, stone, 0.24); p.layer = 2; p.rect(cx - 12, f - 63, 24, 6, stone, 0.56); p.line(cx - 12, f - 63, cx + 11, f - 63, stone, 0.95); break;
    case 'rubble': for (let i = 0; i < 11; i++) { p.layer = 1 + i; const r = 3 + hash(i, seed) * 4; p.oval(cx - 13 + hash(i, seed, 1) * 26, f - 11 + i * 1.1, r * 1.2, r, stone, (hash(i, seed, 2) - 0.5) * 0.14); } break;
    case 'boat': p.oval(cx, f - 12, 33, 8, wood, -0.26, (_x, y) => y > f - 20); p.layer = 2; for (let x = -33; x <= 33; x++) { const s = Math.sqrt(1 - (x / 34) ** 2), y0 = f - 13 - Math.abs(x) * 0.12; for (let y = 0; y < 14 * s + 2; y++) p.dot(cx + x, y0 + y, wood, y < 2 ? 0.86 : y % 5 === 0 ? 0.12 : 0.44 - x * 0.004); } p.line(cx - 12, f - 21, cx + 22, f - 13, 'wood', 0.8, 2); break;
    case 'altar': box(cx - 21, f - 20, 42, 21, stone, 8); p.layer = 2; p.rect(cx - 8, f - 28, 16, 24, c && c !== stone ? c : 'cloth-red', 0.5); p.line(cx - 8, f - 5, cx + 7, f - 5, 'gold', 0.7, 2); break;
    case 'bed': box(cx - 13, f - 24, 27, 25, 'wood', 0); p.rect(cx - 13, f - 34, 27, 11, 'wood', 0.6); p.layer = 2; p.rect(cx - 11, f - 27, 23, 26, c || 'cloth-blue', 0.52); p.rect(cx - 11, f - 17, 23, 2, c || 'cloth-blue', 0.86); p.layer = 3; p.oval(cx, f - 27, 9, 4, 'cloth-white', 0.05); break;
    case 'table': box(cx - 15, f - 13, 31, 5, wood, 8); p.layer = 0; for (const x of [-14, 12]) p.rect(cx + x, f - 8, 3, 9, wood, 0.26); p.layer = 2; p.oval(cx - 6, f - 18, 4, 2, 'cloth-white', 0.1); p.tube(cx + 6, f - 23, f - 17, 2, 2.4, 'metal'); break;
    case 'counter': box(cx - 16, f - 17, 32, 18, wood, 8); for (let x = -12; x < 16; x += 8) p.line(cx + x, f - 14, cx + x, f - 2, wood, 0.18); break;
    case 'pew': p.rect(cx - 16, f - 16, 32, 9, wood, 0.5); p.line(cx - 16, f - 16, cx + 15, f - 16, wood, 0.9); p.layer = 2; box(cx - 16, f - 6, 32, 5, wood, 4); break;
    case 'bookcase': p.rect(cx - 15, f - 43, 30, 44, 'wood-dark', 0.36); for (let s = 0; s < 4; s++) { p.rect(cx - 13, f - 41 + s * 10, 26, 8, 'cloth-black', 0.1); for (let i = 0; i < 9; i++) { const h = 5 + Math.floor(hash(i, s + seed) * 3); p.rect(cx - 13 + i * 3, f - 33 + s * 10 - h, 2, h, ['cloth-red', 'cloth-green', 'leather', 'cloth-blue', 'cloth-gold'][Math.floor(hash(i, s, 4) * 5)]!, 0.55); } } break;
    case 'hearth': p.rect(cx - 22, f - 44, 44, 45, stone, 0.42); for (let i = 0; i < 15; i++) p.rect(cx - 21 + (i % 5) * 9, f - 42 + Math.floor(i / 5) * 7, 7, 5, stone, 0.5 + hash(i, 3) * 0.16); p.layer = 2; p.rect(cx - 13, f - 24, 26, 25, 'cloth-black', 0.04); p.rect(cx - 25, f - 30, 50, 5, 'wood', 0.6); p.layer = 3; p.line(cx - 8, f - 1, cx + 8, f - 3, 'wood', 0.4, 3); flame(p, cx, f - 4, 2.5); break;
    case 'stall': for (const k of [-1, 1]) p.tube(cx + k * 29, f - 42, f, 1.6, 1.6, 'wood-dark'); p.layer = 2; box(cx - 29, f - 16, 58, 17, 'wood', 7); p.layer = 3; for (let i = 0; i < 11; i++) p.oval(cx - 24 + i * 5, f - 20 + (i % 2) * 2, 3, 2.6, ['cloth-red', 'foliage-2', 'gold', 'shell'][i % 4]!, 0.1); p.layer = 4; for (let x = -33; x <= 33; x++) { const s = Math.floor((x + 33) / 9) % 2; for (let y = 0; y < 13 + ((x + 33) % 9 > 1 && (x + 33) % 9 < 7 ? 2 : 0); y++) p.dot(cx + x, f - 52 + y, s ? c || 'cloth-red' : 'cloth-white', 0.72 - y * 0.028); } break;
    case 'fence': for (const x of [-12, 0, 12]) p.tube(cx + x, f - 18, f, 1.7, 1.7, wood); for (const y of [14, 7]) p.rect(cx - 16, f - y, 32, 3, wood, 0.56); break;
    case 'mark': for (let i = 0; i < 26; i++) { const g = (i / 26) * Math.PI * 2; p.dot(cx + Math.cos(g) * 11, f - 6 + Math.sin(g) * 5, `!${c || 'ghost'}`, 0.7); } break;
    default:
  }
}
