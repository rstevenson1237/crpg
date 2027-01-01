// Battle effects and the marks on the grid: short strips of frames, painted like everything else.

import { blit, hash, image, Pix, type Image, type Palette } from './pix.ts';

export const FX = 48, FX_FRAMES = 6;
export const FX_KINDS = ['slash', 'fire', 'light', 'water', 'arrow', 'shade', 'ward', 'smash'] as const;

export function fxStrip(kind: string, pal: Palette): Image {
  const out = image(FX * FX_FRAMES, FX);
  for (let f = 0; f < FX_FRAMES; f++) blit(out, paint(kind, f).finish(pal, false), f * FX, 0);
  return out;
}

function paint(kind: string, f: number): Pix {
  const p = new Pix(FX, FX), c = FX / 2, k = f / (FX_FRAMES - 1);
  /** A ring lying on the ground, seen at the view's slant. */
  const ring = (rx: number, y: number, thick: number, m: string, lum: number, gaps = 0): void => { for (let i = 0; i < 90; i++) { const a = (i / 90) * Math.PI * 2; if (gaps > 0 && i % 9 < gaps) continue; for (let t = 0; t < thick; t++) p.dot(c + Math.cos(a) * (rx - t), y + Math.sin(a) * (rx - t) * 0.45, m, lum - t * 0.16); } };
  const star = (x: number, y: number, r: number, m = '!cloth-white'): void => { for (let i = -r; i <= r; i++) { p.dot(x + i, y, m, 0.95); p.dot(x, y + i, m, 0.95); } if (r > 1) p.rect(Math.round(x) - 1, Math.round(y) - 1, 3, 3, m, 0.95); };
  switch (kind) {
    case 'slash': {
      // One crescent that sweeps down and thins out behind, then sparks where it landed.
      const head = [0.42, 0.86, 1, 1, 1, 1][f]!, tail = [0, 0.1, 0.36, 0.62, 0.86, 1][f]!;
      for (let i = 0; i <= 120; i++) { const t = i / 120; if (t > head || t < tail) continue; const a = -2.7 + t * 3.1, w = Math.sin(((t - tail) / Math.max(0.01, head - tail)) ** 0.7 * Math.PI) * [5, 9, 8, 5, 2, 0][f]!; for (let j = 0; j < w; j += 0.6) p.dot(c + Math.cos(a) * (21 - j), c + Math.sin(a) * (18 - j), j < w * 0.4 ? '!cloth-white' : j < w * 0.75 ? '!water-2' : '!cloth-blue', 0.95 - j * 0.04); }
      if (f > 0 && f < 5) for (let i = 0; i < 7; i++) { const a = 0.1 + i * 0.36 - 0.8, d = 6 + f * 3 + hash(i, 11) * 5; p.line(c + 11 + Math.cos(a) * d * 0.5, c + 6 + Math.sin(a) * d * 0.5, c + 11 + Math.cos(a) * d, c + 6 + Math.sin(a) * d, i % 2 ? '!lamp' : '!cloth-white', 0.9); }
      break;
    }
    case 'fire': {
      if (f < 5) ring(8 + f * 3, c + 14, 2, f < 3 ? '!lamp' : '!cloth-red', 0.7, f);
      const h = [10, 24, 32, 28, 18, 7][f]!, lift = [0, 0, 0, 3, 9, 16][f]!, body = [1, 1, 1, 0.8, 0.5, 0.25][f]!;
      for (const [m, w, k2, bias] of [['!cloth-red', 6, 1, 0], ['!lamp', 4.4, 0.78, 0.04], ['!gold', 2.8, 0.55, 0.14], ['!cloth-white', 1.5, 0.32, 0.3]] as const) for (let i = 0; i < 5; i++) { const x = c + (i - 2) * 5.4 * (m === '!cloth-red' ? 1 : 0.8), tall = h * k2 * (1 - Math.abs(i - 2) * 0.2) * (0.8 + hash(i, f, 7) * 0.4), sway = (hash(i, f, 8) - 0.5) * 9, y = c + 15 - lift; if (w * body > 0.7) p.curve([x, y], [x - sway, y - tall * 0.5], [x + sway * 0.6, y - tall], w * body, 0.4, m, bias); }
      for (let i = 0; i < 12; i++) { const x = c + (hash(i, 9) - 0.5) * 34, y = c + 12 - k * 34 * hash(i, 10) - 4; if (f > 0) { p.dot(x, y, i % 2 ? '!lamp' : '!gold', 0.8); if (i % 3 === 0) p.dot(x, y + 1, '!cloth-red', 0.6); } }
      break;
    }
    case 'light': {
      // A shaft from above that opens, and motes that rise in it.
      const w = [2, 7, 12, 10, 5, 1][f]!;
      for (let y = 2; y < c + 16; y++) for (let x = -w; x <= w; x++) { const u = Math.abs(x) / (w + 0.5); if (u > 0.7 && (x + y + f) % 2 === 0) continue; if (u > 0.4 && f > 3 && (x + y) % 2 === 0) continue; p.dot(c + x, y, u < 0.35 ? '!cloth-white' : '!gold', u < 0.35 ? 0.95 : u < 0.7 ? 0.9 : 0.6); }
      ring(6 + f * 3, c + 16, 2, '!gold', 0.9, f > 3 ? 4 : 0); for (let i = 0; i < 7; i++) { const x = c + (hash(i, 12) - 0.5) * 38, y = c + 16 - ((hash(i, 13) + k) % 1) * 34; star(x, y, i % 3 === 0 && f > 0 && f < 5 ? 2 : 1, i % 2 ? '!cloth-white' : '!gold'); }
      break;
    }
    case 'water': {
      const h = [6, 17, 24, 19, 9, 0][f]!; ring(8 + f * 2.6, c + 15, 2, '!water-2', 0.7, f > 3 ? 3 : 0); if (f > 1) ring(3 + f * 2.2, c + 15, 1, '!cloth-white', 0.9, 4);
      for (let i = 0; i < 7; i++) { const u = (i - 3) / 3, x = c + u * (5 + f * 1.5), tall = h * (1 - Math.abs(u) * 0.45) * (0.8 + hash(i, 14) * 0.35); if (tall < 3) continue; p.curve([x, c + 15], [x + u * 2, c + 15 - tall * 0.8], [x + u * (5 + f * 1.4), c + 15 - tall], 2.8, 0.8, '!water', 0.18); p.curve([x, c + 14], [x + u * 2, c + 14 - tall * 0.7], [x + u * (4 + f), c + 15 - tall], 1.4, 0.5, '!water-2', 0.24); p.dot(x + u * (5 + f * 1.4), c + 14 - tall, '!cloth-white', 0.95); }
      for (let i = 0; i < 14; i++) { const u = (hash(i, 15) - 0.5) * 2, t = Math.min(1, k * 1.15), y = c + 14 - Math.sin(t * Math.PI) * (12 + hash(i, 16) * 18); if (f > 0 && f < 5) { p.dot(c + u * (6 + t * 17), y, '!water-2', 0.8); p.dot(c + u * (6 + t * 17), y + 1, i % 2 ? '!cloth-white' : '!water-2', 0.7); } }
      break;
    }
    case 'arrow': if (f < 5) { p.line(c - 10, c, c + 6, c, '!wood', 0.7); for (let i = 0; i < 4; i++) p.line(c + 6 + i, c - 2 + Math.ceil(i / 1.5), c + 6 + i, c + 2 - Math.ceil(i / 1.5), '!metal', 0.95); for (const s of [-1, 1]) { p.line(c - 12, c + s * 3, c - 8, c, '!cloth-white', 0.9); p.line(c - 10, c + s * 3, c - 6, c, '!cloth-red', 0.6); } for (let i = 0; i < 3; i++) p.line(c - 22 + i * 2, c - 4 + i * 4, c - 15 + i, c - 4 + i * 4, '!cloth-white', 0.7); } break;
    case 'shade': {
      // Smoke drawn inward to a point, which closes like an eye.
      const pull = [1, 0.84, 0.62, 0.42, 0.22, 0.08][f]!;
      for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2 + k * 2.4, r = 21 * pull; p.curve([c + Math.cos(a) * r, c + Math.sin(a) * r * 0.8], [c + Math.cos(a + 0.9) * r * 0.8, c + Math.sin(a + 0.9) * r * 0.66], [c + Math.cos(a + 1.9) * r * 0.3, c + Math.sin(a + 1.9) * r * 0.26], 0.6, 3.6 * (0.4 + pull * 0.6), i % 2 ? '!cloth-violet' : '!cloth-black', 0.02); if (f < 5) p.dot(c + Math.cos(a) * r, c + Math.sin(a) * r * 0.8, '!ghost', 0.9); }
      const open = [0, 2, 5, 7, 4, 0][f]!; if (open > 0) { p.oval(c, c, 9, open, '!cloth-black', -0.3); p.oval(c, c, 4, Math.min(4, open * 0.8), '!ghost', 0.16); p.oval(c, c, 1, Math.min(3, open * 0.6), '!cloth-black', -0.4); } else if (f === 5) star(c, c, 3, '!ghost');
      break;
    }
    case 'ward': {
      // A shield of light: it draws itself, holds, and goes out from the edges.
      const r = [9, 14, 17, 18, 19, 20][f]!, fine = f > 3;
      for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const w = y < 1 ? r * 0.82 : r * 0.82 * Math.sqrt(Math.max(0, 1 - ((y - 1) / r) ** 2)), top = -r * 0.8 + Math.abs(x) * -0.12; if (Math.abs(x) > w || y < top) continue; const edge = Math.abs(x) > w - 2 || y < top + 2 || (y > 1 && Math.abs(x) > w - 3); if (fine && (x + y) % 2 === 0) continue; if (f === 5 && y % 2 === 0) continue; if (edge) p.dot(c + x, c + y, '!cloth-white', 0.9); else if (Math.abs(x) < 1.5 || (y > -5 && y < -2)) p.dot(c + x, c + y, '!water-2', 0.8); else if ((x + y * 2 + 60) % 3 === 0) p.dot(c + x, c + y, '!cloth-blue', 0.8); }
      if (f > 0 && f < 5) for (const [x, y] of [[-15, -12], [14, -8], [-12, 10], [13, 12]] as const) star(c + x, c + y, f % 2 ? 2 : 1); break;
    }
    default: {
      // A blow: a jagged burst, a ring of dust, and chips thrown clear.
      const r = [9, 17, 20, 13, 6, 0][f]!; if (f > 0) ring(8 + f * 3, c + 12, 2, f < 4 ? '!cloth-white' : '!sand', 0.7, f);
      if (r > 0) for (const [m, scale] of [['!cloth-red', 1], ['!gold', 0.78], ['!cloth-white', 0.5]] as const) { const pts: [number, number][] = []; for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2 + f * 0.13, d = r * scale * (i % 2 ? 0.42 : 0.8 + hash(i, f, 17) * 0.35); pts.push([c + Math.cos(a) * d, c + Math.sin(a) * d * 0.9]); } p.poly(pts, m, 0.75); }
      if (f > 0) for (let i = 0; i < 9; i++) { const a = hash(i, 18) * Math.PI * 2, d = 8 + k * 16 * (0.6 + hash(i, 19) * 0.5), y = c + Math.sin(a) * d * 0.8 + k * k * 10; p.rect(Math.round(c + Math.cos(a) * d), Math.round(y), i % 3 ? 2 : 3, 2, i % 2 ? '!sand' : '!stone', i % 2 ? 0.7 : 0.5); }
    }
  }
  return p;
}

/** A foe's poise, as a row of pips 5 wide. Gold all round when there is none left and the foe is open. */
export function pipsImage(left: number, most: number): Image {
  const out = image(most * 6 + 1, 6);
  for (let i = 0; i < most; i++) for (let y = 0; y < 6; y++) for (let x = 0; x < 7; x++) {
    const edge = x === 0 || x === 6 || y === 0 || y === 5, c = edge ? [10, 10, 18] : left === 0 ? [255, 190, 60] : i < left ? [214, 226, 240] : [64, 64, 84];
    if (left === 0 && !edge && x > 1 && x < 5 && y > 1 && y < 4) out.data.set([60, 36, 10, 255], (y * out.width + i * 6 + x) * 4);
    else out.data.set([...c, 255], (y * out.width + i * 6 + x) * 4);
  }
  return out;
}

/** Marks laid over a tile, 32 by 24: where one can go, what will be hit, and the cursor. */
export function markImage(kind: 'move' | 'range' | 'hit' | 'help' | 'cursor' | 'here' | 'cast' | 'held' | 'danger' | 'hold' | 'soon', pal: Palette): Image {
  const w = 32, h = 24, out = image(w, h);
  const c = pal.color({ move: 'cloth-blue', range: 'cloth-red', hit: 'cloth-red', help: 'cloth-green', cursor: 'lamp', here: 'cloth-white', cast: 'bell', held: 'lamp', danger: 'cloth-red', hold: 'cloth-white', soon: 'lamp' }[kind]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const e = Math.min(x, y, w - 1 - x, h - 1 - y);
    let a = 0, lift = 1;
    if (kind === 'cursor') { const corner = Math.min(x, w - 1 - x) < 9 && Math.min(y, h - 1 - y) < 7; a = corner && e < 2 ? 255 : 0; }
    // A broken edge and a cross, which show over any other mark.
    else if (kind === 'soon') a = (e < 2 && (x + y) % 8 < 5) || (e > 3 && Math.min(Math.abs(x * 0.75 - y), Math.abs((w - 1 - x) * 0.75 - y)) < 1.3) ? 235 : 0;
    else if (kind === 'here') a = e === 1 ? 200 : 0;
    else { a = e === 0 ? 0 : e === 1 ? 235 : kind === 'range' || kind === 'cast' || kind === 'danger' || kind === 'hold' ? 62 : (x + y) % 4 < 2 ? 165 : 110; lift = e === 1 ? 1.5 : 1; }
    out.data.set([Math.min(255, c[0] * lift), Math.min(255, c[1] * lift), Math.min(255, c[2] * lift), a], (y * w + x) * 4);
  }
  return out;
}

/** A soft round shadow, and a round glow, in steps. */
export function roundImage(size: number, height: number, steps: number): Image {
  const out = image(size, height);
  for (let y = 0; y < height; y++) for (let x = 0; x < size; x++) {
    const d = Math.hypot((x + 0.5) / size - 0.5, (y + 0.5) / height - 0.5) * 2;
    const a = Math.max(0, Math.ceil((1 - d) * steps) / steps);
    out.data.set([255, 255, 255, Math.round(a * a * 255)], (y * size + x) * 4);
  }
  return out;
}

export function arrowImage(pal: Palette): Image {
  const p = new Pix(13, 10);
  for (let y = 0; y < 6; y++) for (let x = y; x < 11 - y; x++) p.dot(1 + x, 2 + y, 'lamp', 0.85 - y * 0.1);
  return p.finish(pal);
}
