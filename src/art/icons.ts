// Small pictures for menus, and the frame round every panel. Painted from the style like everything else.

import { type DataOf } from 'display-engine/core';
import { type ItemKind } from '../sim/kinds.ts';
import { image, mix, Pix, rgb, type Image, type Palette } from './pix.ts';

export const ICON = 20;
export type IconShape = Readonly<DataOf<typeof ItemKind.schema>>['icon'];

/** The picture for an item that names none: from what it is. */
export function iconOf(item: Readonly<DataOf<typeof ItemKind.schema>>): IconShape {
  if (item.icon !== 'auto') return item.icon;
  if (item.kind === 'weapon') return (['sword', 'staff', 'dagger', 'mace', 'spear', 'bow', 'hammer'] as const).find((x) => x === item.type) ?? 'sword';
  if (item.kind === 'armour') return item.type === 'heavy' ? 'mail' : 'coat';
  return item.kind === 'charm' ? 'ring' : item.kind === 'key' ? 'key' : 'potion';
}

export function iconImage(shape: IconShape, color: string, pal: Palette): Image {
  const p = new Pix(ICON, ICON), c = (d: string): string => color || d;
  const shaft = (x0: number, y0: number, x1: number, y1: number, m = 'wood', w = 2): void => { p.line(x0, y0, x1, y1, m, 0.5, w); };
  switch (shape) {
    case 'sword': for (let i = 0; i < 11; i++) { p.dot(7 + i, 12 - i, c('metal'), 0.95); p.dot(8 + i, 12 - i, c('metal'), 0.5); p.dot(7 + i, 11 - i, c('metal'), 0.75); } p.layer = 2; p.line(4, 10, 9, 15, 'gold', 0.6, 2); shaft(2, 17, 5, 14, 'leather'); break;
    case 'dagger': for (let i = 0; i < 7; i++) { p.dot(9 + i, 10 - i, c('metal'), 0.95); p.dot(10 + i, 10 - i, c('metal'), 0.5); } p.layer = 2; p.line(6, 9, 10, 13, 'gold', 0.6, 2); shaft(4, 15, 7, 12, 'leather'); break;
    case 'staff': shaft(4, 17, 13, 7); p.layer = 2; p.oval(14, 5, 3.4, 3.4, c('lamp'), 0.1); p.dot(13, 4, 'cloth-white', 1); break;
    case 'spear': shaft(3, 17, 13, 7); p.layer = 2; for (let i = 0; i < 5; i++) p.line(12 + i, 7 - i, 12 + i + (i < 3 ? 1 : 0), 7 - i + (i < 3 ? 1 : 0), c('metal'), 0.9, 2); break;
    case 'mace': shaft(4, 17, 12, 8); p.layer = 2; p.oval(13, 6, 4.4, 4.4, c('metal'), 0); for (const [x, y] of [[13, 1], [18, 6], [9, 3], [16, 10], [17, 2]] as const) p.dot(x, y, c('metal'), 0.9); break;
    case 'hammer': shaft(4, 17, 11, 9); p.layer = 2; for (let i = 0; i < 9; i++) p.line(7 + i, 2 + i, 10 + i * 0.95, i - 1 + 0.5, c('metal'), 0.7 - i * 0.04, 2); break;
    case 'bow': for (let i = -9; i <= 9; i++) { const u = i / 9, x = 5 + (1 - u * u) * 7; p.dot(x + u * 2, 10 + i * 0.9, c('wood'), 0.7); p.dot(x + 1 + u * 2, 10 + i * 0.9, c('wood'), 0.35); } p.line(4, 2, 7, 18, 'cloth-white', 0.8); break;
    case 'shield': p.tube(10, 3, 10, 7, 7, c('metal')); p.tube(10, 11, 18, 7, 0.6, c('metal'), -0.06); p.line(10, 4, 10, 15, 'gold', 0.8, 2); p.line(4, 8, 16, 8, 'gold', 0.7, 2); break;
    case 'mail': p.tube(10, 5, 17, 5.6, 5, c('metal')); p.layer = 2; for (const k of [-1, 1]) p.oval(10 + k * 6, 6, 3, 3, c('metal'), 0.06); p.layer = 3; p.oval(10, 4, 3, 1.6, 'cloth-black', -0.2); for (let i = 0; i < 9; i++) p.dot(6 + (i * 4) % 9, 9 + (i % 4) * 2, c('metal'), 0.15); break;
    case 'coat': p.tube(10, 4, 18, 4.6, 6.4, c('leather')); p.layer = 2; for (const k of [-1, 1]) p.tube(10 + k * 5.4, 5, 13, 1.8, 1.6, c('leather'), 0, k * 2); p.layer = 3; p.line(10, 5, 10, 17, 'cloth-black', 0.2); for (const y of [8, 11, 14]) p.dot(11, y, 'gold', 0.9); break;
    case 'ring': p.oval(10, 12, 6, 6, c('gold'), 0.05, (x, y) => (x - 10) ** 2 + (y - 12) ** 2 > 12); p.layer = 2; p.oval(10, 5, 3, 3, 'cloth-blue', 0.2); p.dot(9, 4, 'cloth-white', 1); break;
    case 'charm': p.line(4, 2, 10, 9, 'leather', 0.5); p.line(16, 2, 10, 9, 'leather', 0.4); p.layer = 2; p.oval(10, 13, 4.6, 4.6, c('gold'), 0.05); p.dot(9, 12, 'cloth-white', 1); break;
    case 'bell': p.tube(10, 3, 5, 2, 3, c('bell')); p.tube(10, 5, 14, 4, 7.4, c('bell'), 0.04); p.tube(10, 15, 16, 8.4, 8.4, c('bell'), 0.16); p.layer = 2; p.oval(10, 18, 1.6, 1.4, 'metal', 0); break;
    case 'potion': p.rect(8, 2, 5, 2, 'wood', 0.6); p.rect(9, 4, 3, 4, 'cloth-white', 0.8); p.layer = 2; p.oval(10, 13, 5.6, 5.2, c('cloth-red'), 0.06); p.line(6, 10, 14, 10, 'cloth-white', 0.75); p.oval(8, 12, 1.2, 1.8, 'cloth-white', 0.4); break;
    case 'bowl': p.tube(10, 10, 17, 8, 4, c('wood'), 0.04); p.layer = 2; p.oval(10, 10, 8, 2.6, 'gold', 0.1); for (const x of [6, 10, 14]) p.line(x, 6, x + 1, 3, 'cloth-white', 0.6); break;
    case 'stone': p.oval(10, 11, 7, 5.6, c('stone'), 0.04); p.line(7, 10, 10, 13, 'lamp', 0.8); p.line(10, 13, 13, 9, 'lamp', 0.8); break;
    case 'gem': p.tube(10, 3, 9, 3, 6, c('cloth-blue'), 0.1); p.tube(10, 10, 17, 6, 0.6, c('cloth-blue'), -0.04); p.line(8, 4, 8, 13, 'cloth-white', 0.9); break;
    case 'key': p.oval(6, 6, 4, 4, c('gold'), 0.05, (x, y) => (x - 6) ** 2 + (y - 6) ** 2 > 3); shaft(8, 9, 16, 17, c('gold')); p.rect(13, 17, 2, 2, c('gold'), 0.5); p.rect(16, 14, 2, 2, c('gold'), 0.7); break;
    case 'scroll': p.rect(5, 4, 10, 12, c('cloth-white'), 0.75); for (const y of [7, 9, 11, 13]) p.line(7, y, 12 + (y % 4 ? 0 : 1), y, 'leather', 0.4); p.layer = 2; p.tube(10, 2, 4, 6.4, 6.4, c('cloth-white'), 0.05); p.tube(10, 16, 18, 6.4, 6.4, c('cloth-white'), -0.08); break;
    case 'book': p.rect(4, 3, 13, 14, c('cloth-red'), 0.55); p.rect(4, 3, 3, 14, c('cloth-red'), 0.25); p.line(5, 17, 16, 17, 'cloth-white', 0.8); p.layer = 2; p.oval(11, 9, 2.6, 2.6, 'gold', 0.2); break;
    case 'boot': p.tube(8, 3, 12, 3, 3, c('leather')); p.tube(11, 12, 16, 5, 6.4, c('leather'), 0); p.line(5, 17, 17, 17, 'cloth-black', 0.1); p.line(5, 6, 11, 6, 'gold', 0.5); break;
    case 'speech': p.oval(10, 9, 8, 6, c('cloth-white'), 0.12); p.line(6, 14, 4, 18, c('cloth-white'), 0.7, 3); p.layer = 2; for (const x of [6, 10, 14]) p.oval(x, 9, 1, 1, 'cloth-black', 0); break;
    case 'bag': p.oval(10, 12, 7, 6, c('leather'), 0.05); p.tube(10, 3, 6, 4, 2.4, c('leather'), 0.05); p.layer = 2; p.line(7, 7, 13, 7, 'gold', 0.7, 2); break;
    case 'glass': p.rect(4, 2, 12, 2, 'gold', 0.6); p.rect(4, 16, 12, 2, 'gold', 0.4); p.tube(10, 4, 9, 5, 1, 'cloth-white', 0.1); p.tube(10, 10, 15, 1, 5, 'cloth-white', 0); p.tube(10, 13, 15, 2.4, 4, 'lamp', 0.1); break;
    default:
  }
  return p.finish(pal);
}

/** The border of a panel, for nine-slice stretching: FRAME pixels to a corner, its middle left clear. */
export const FRAME = 7;
export function frameImage(pal: Palette): Image {
  const n = FRAME * 2 + 4, out = image(n, n), s = pal.style, r = pal.ramp(`#${s.panelEdge.toString(16).padStart(6, '0')}`), line = rgb(s.outline);
  const put = (x: number, y: number, c: readonly number[]): void => { out.data.set([c[0]!, c[1]!, c[2]!, 255], (y * n + x) * 4); };
  // One corner, drawn once and turned: a knot of metal where two bars meet.
  const corner = ['.ooooo.', 'oHHMMoo', 'oHoMDMM', 'oMMoMDD', 'oMDMoo.', 'ooMDo..', '.oMD...'];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const X = Math.min(x, n - 1 - x), Y = Math.min(y, n - 1 - y), low = Y < X ? y > n / 2 : x > n / 2;
    if (X < FRAME && Y < FRAME) {
      const c = corner[Y]![X]!;
      if (c === 'o') put(x, y, mix(line, r[0]!, 0.3)); else if (c !== '.') put(x, y, r[Math.max(0, (c === 'H' ? 4 : c === 'M' ? 3 : 1) - (low ? 1 : 0))]!);
    } else {
      const d = Math.min(X, Y);
      if (d === 1) put(x, y, mix(line, r[0]!, 0.3)); else if (d === 2) put(x, y, r[low ? 2 : 4]!); else if (d === 3) put(x, y, r[low ? 0 : 1]!); else if (d === 4) put(x, y, mix(rgb(s.panel), line, 0.55));
    }
  }
  return out;
}
