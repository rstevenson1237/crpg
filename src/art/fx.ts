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
  const spray = (n: number, m: string, reach: number, size: number, rise = 0): void => {
    for (let i = 0; i < n; i++) { const a = hash(i, 1) * Math.PI * 2, d = reach * (0.3 + hash(i, 2) * 0.7) * k, r = size * (1 - k) * (0.5 + hash(i, 3)); if (r > 0.4) p.oval(c + Math.cos(a) * d, c + Math.sin(a) * d * 0.8 - rise * k * hash(i, 4), r, r, m, 0.2); }
  };
  switch (kind) {
    case 'slash': {
      if (f > 4) break;
      for (let i = 0; i <= 40; i++) { const t = i / 40; if (t > (f + 1.4) / 3 || t < (f - 1.6) / 3) continue; const a = -2.4 + t * 2.7, w = Math.sin(t * Math.PI) * 4.5; for (let j = 0; j < w; j++) p.dot(c + Math.cos(a) * (18 - j), c + Math.sin(a) * (16 - j), j < 1.5 ? '!cloth-white' : '!metal', 0.95 - j * 0.1); }
      break;
    }
    case 'fire':
      for (let i = 0; i < 14; i++) { const a = hash(i, 5) * 6.3, d = 4 + 13 * k * hash(i, 6), r = (7 - 6 * k) * (0.5 + hash(i, 7) * 0.7); if (r < 0.7) continue; const y = c + 6 + Math.sin(a) * d * 0.6 - k * 16 * hash(i, 8); p.oval(c + Math.cos(a) * d, y, r, r * 1.2, i % 3 ? '!cloth-red' : '!lamp', 0.12); if (r > 2.4) p.oval(c + Math.cos(a) * d, y + 1, r * 0.55, r * 0.7, '!lamp', 0.3); }
      break;
    case 'light': for (let i = 0; i < 9; i++) { const x = c - 16 + i * 4, h = 26 * Math.sin(Math.PI * Math.min(1, k * 1.1)) * (0.4 + hash(i, 9) * 0.6); p.line(x, c + 16, x, c + 16 - h, '!lamp', 0.7); } spray(10, '!cloth-white', 20, 2.4, 14); break;
    case 'water': for (let i = 0; i < 18; i++) { const a = (i / 18) * 6.3, d = 5 + 15 * k; p.oval(c + Math.cos(a) * d, c + 12 + Math.sin(a) * d * 0.45 - Math.sin(k * Math.PI) * 13 * hash(i, 2), 2.6 * (1 - k * 0.7), 3.2 * (1 - k * 0.7), i % 3 ? '!water-2' : '!cloth-white', 0.1); } break;
    case 'arrow': if (f < 5) { p.line(c - 7, c, c + 7, c, '!metal', 0.9, 2); p.line(c - 9, c - 2, c - 6, c, '!cloth-white', 0.9); } break;
    case 'shade': for (let i = 0; i < 16; i++) { const a = i * 0.9 + k * 3, d = 18 * (1 - k * 0.7); p.oval(c + Math.cos(a) * d, c + Math.sin(a) * d * 0.7, 3.4 * (1 - k * 0.6), 3.4 * (1 - k * 0.6), i % 2 ? '!cloth-violet' : '!ghost', 0.02); } break;
    case 'ward': for (let i = 0; i < 40; i++) { const a = (i / 40) * 6.3, d = 9 + 9 * k; if (i % 5 < 3 + (1 - k) * 2) p.dot(c + Math.cos(a) * d, c + Math.sin(a) * d * 1.05, '!cloth-blue', 0.95); p.dot(c + Math.cos(a) * d * 0.8, c + Math.sin(a) * d * 0.84, '!cloth-white', 0.8); } break;
    default: spray(16, '!cloth-gold', 22, 3.6); spray(8, '!cloth-white', 15, 3); if (f < 3) for (let i = 0; i < 8; i++) { const a = i * 0.785 + 0.3; p.line(c + Math.cos(a) * 5, c + Math.sin(a) * 5, c + Math.cos(a) * (10 + f * 4), c + Math.sin(a) * (8 + f * 4), '!cloth-white', 0.95, 2); }
  }
  return p;
}

/** Marks laid over a tile, 32 by 24: where one can go, what will be hit, and the cursor. */
export function markImage(kind: 'move' | 'range' | 'hit' | 'help' | 'cursor' | 'here', pal: Palette): Image {
  const w = 32, h = 24, out = image(w, h);
  const c = pal.color({ move: 'cloth-blue', range: 'cloth-red', hit: 'cloth-red', help: 'cloth-green', cursor: 'lamp', here: 'cloth-white' }[kind]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const e = Math.min(x, y, w - 1 - x, h - 1 - y);
    let a = 0, lift = 1;
    if (kind === 'cursor') { const corner = Math.min(x, w - 1 - x) < 9 && Math.min(y, h - 1 - y) < 7; a = corner && e < 2 ? 255 : 0; }
    else if (kind === 'here') a = e === 1 ? 200 : 0;
    else { a = e === 0 ? 0 : e === 1 ? 235 : kind === 'range' ? 62 : (x + y) % 4 < 2 ? 165 : 110; lift = e === 1 ? 1.5 : 1; }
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
