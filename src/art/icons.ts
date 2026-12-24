// Small pictures for menus, and the frame round every panel. Painted from the style like everything else.

import { type DataOf } from 'display-engine/core';
import { type AbilityKind, type ItemKind } from '../sim/kinds.ts';
import { flat, image, mix, Pix, rgb, type Image, type Palette } from './pix.ts';

export const ICON = 24;
export type IconShape = Readonly<DataOf<typeof ItemKind.schema>>['icon'];

/** The picture for an item that names none: from what it is. */
export function iconOf(item: Readonly<DataOf<typeof ItemKind.schema>>): IconShape {
  if (item.icon !== 'auto') return item.icon;
  if (item.kind === 'weapon') return (['sword', 'staff', 'dagger', 'mace', 'spear', 'bow', 'hammer'] as const).find((x) => x === item.type) ?? 'sword';
  if (item.kind === 'armour') return item.type === 'heavy' ? 'mail' : 'coat';
  return item.kind === 'charm' ? 'ring' : item.kind === 'key' ? 'key' : 'potion';
}

/** The picture for a skill that names none: a strike shows the weapon in hand, and the rest what they do. */
export function skillIconOf(skill: Readonly<DataOf<typeof AbilityKind.schema>>, held: IconShape): IconShape {
  if (skill.icon !== 'auto') return skill.icon;
  if (skill.kind === 'strike') return held;
  if (skill.kind === 'mend') return 'heart';
  if (skill.kind === 'spell') return skill.fx === 'fire' ? 'flame' : 'gem';
  return skill.fx === 'light' ? 'lantern' : 'shield';
}

export function iconImage(shape: IconShape, color: string, pal: Palette): Image {
  const p = new Pix(ICON, ICON), c = (d: string): string => color || d, white = 'cloth-white', dark = 'cloth-black';
  /**
   * Things held by one end lie from the lower left to the upper right. `n` runs along them, 0 in the middle and 10 at the
   * upper right corner; `s` runs across, below zero on the lit side.
   */
  const slant = (from: number, to: number, half: number | ((n: number) => number), m: string, lum: (s: number, n: number) => number): void => {
    for (let y = 0; y < ICON; y++) for (let x = 0; x < ICON; x++) {
      const n = (x - y) / 2, s = x + y - (ICON - 1);
      if (n >= from && n <= to && Math.abs(s) <= (typeof half === 'number' ? half : half(n))) p.dot(x, y, m, flat(lum(s, n)));
    }
  };
  const at = (n: number): [number, number] => [11.5 + n, 11.5 - n];
  const shaft = (from: number, to: number, m = 'wood', half = 1): void => slant(from, to, half, m, (s) => (s < 0 ? 0.75 : s === 0 ? 0.55 : 0.3));
  const grip = (from: number, to: number): void => { p.layer = 1; slant(from, to, 1, 'leather', (s, n) => (Math.floor(n * 1.01 + 40) % 2 === 0 ? 0.35 : 0.7) - s * 0.1); };
  const bright = (x: number, y: number, m = white): void => p.dot(x, y, m, 0.98);
  const row = (y: number, x0: number, x1: number, m: string, lum: (u: number) => number): void => { for (let x = x0; x <= x1; x++) p.dot(x, y, m, flat(lum(x1 === x0 ? 0 : ((x - x0) / (x1 - x0)) * 2 - 1))); };
  switch (shape) {
    case 'sword':
      grip(-8.5, -5); p.layer = 2; p.oval(...at(-9.2), 1.9, 1.9, 'gold', 0.1);
      slant(-4, 10.5, (n) => Math.min(2, (10.6 - n) * 1.4), c('metal'), (s, n) => (s < -1 ? 0.75 : s < 0 ? 0.95 : s === 0 && n < 6 ? 0.3 : s < 2 ? 0.6 : 0.4));
      p.layer = 3; slant(-5, -3.5, 9, 'gold', (s, n) => (n > -4.3 ? 0.9 : 0.5) - (s > 3 ? 0.2 : 0)); break;
    case 'dagger':
      grip(-7.5, -3.5); p.layer = 2; p.oval(...at(-8), 1.8, 1.8, 'metal', 0.05);
      slant(-2.5, 8, (n) => Math.min(3, (8.2 - n) * 0.9), c('metal'), (s, n) => (s < 0 ? (s < -1 ? 0.75 : 0.95) : s === 0 && n < 4 ? 0.3 : 0.5));
      p.layer = 3; slant(-3.5, -2, 6, 'gold', (s, n) => (n > -2.8 ? 0.9 : 0.5) - (s > 2 ? 0.2 : 0)); break;
    case 'staff':
      shaft(-10, 3.5); p.tint(5, 17, -1); p.tint(9, 13, -1);
      p.layer = 2; p.curve([13, 10], [11, 4], [15, 2], 1.4, 0.9, 'wood', 0.08); p.curve([13, 10], [20, 12], [21, 8], 1.4, 0.9, 'wood', -0.08);
      p.layer = 3; p.oval(17, 6, 3.4, 3.4, c('lamp'), 0.12); bright(16, 5); bright(15, 5); p.layer = 4; slant(-1, 0.5, 2, 'gold', (s) => 0.7 - s * 0.1); break;
    case 'spear':
      shaft(-10.5, 4); p.layer = 2; slant(2.5, 10.5, (n) => Math.min(4, (n - 1.4) * 1.8, (10.6 - n) * 1), c('metal'), (s) => (s < -1 ? 0.75 : s < 0 ? 0.95 : s === 0 ? 0.65 : 0.4));
      p.layer = 3; slant(1, 2.5, 2, 'cloth-red', (s) => 0.6 - s * 0.12); p.curve([12, 11], [14, 14], [13, 17], 1, 0.6, 'cloth-red', -0.05); break;
    case 'mace':
      shaft(-6, 3); grip(-10, -6); p.layer = 2;
      // Flanges: ridges side by side, the middle ones longest.
      slant(1.5, 9, (n) => 9 * Math.sqrt(Math.max(0, 1 - ((n - 5.2) / 4.1) ** 2)), c('metal'), (s) => { const k = (((s + 12) % 5) + 5) % 5; return (k === 0 ? 0.15 : k < 2 ? 0.9 : k < 4 ? 0.65 : 0.45) - s * 0.012; });
      p.layer = 3; slant(0.5, 1.5, 3, 'gold', (s) => 0.7 - s * 0.08); p.oval(...at(9.4), 1.4, 1.4, 'gold', 0.12); break;
    case 'hammer':
      shaft(-10, 2); grip(-10, -6.5); p.layer = 2;
      slant(1.5, 6, 9, c('metal'), (s, n) => (n > 5 ? 0.9 : n > 2.5 ? 0.6 : 0.35) - (s > 4 ? 0.15 : 0) + (Math.abs(s) > 7 ? 0.1 : 0)); p.layer = 3; slant(1, 6.5, 2, 'metal', (s, n) => (n > 5.5 ? 0.75 : 0.45) - s * 0.06); slant(3, 4.5, 0, 'gold', () => 0.8); break;
    case 'bow':
      p.line(3, 4, 19, 20, white, 0.85); p.layer = 3; slant(-9, 8, 0, 'wood', () => 0.7); slant(8, 10.5, (n) => (10.6 - n) * 1.4, 'metal', (s) => (s < 0 ? 0.95 : 0.5)); slant(-10.5, -7.5, 2, 'cloth-red', (s) => (s < 0 ? 0.8 : 0.45));
      p.layer = 2; p.curve([3, 4], [10, 1], [15, 8], 1, 1.7, c('wood'), 0.08); p.curve([15, 8], [22, 13], [19, 20], 1.7, 1, c('wood'), 0); p.layer = 4; p.curve([13, 6], [15, 8], [17, 10], 1.9, 1.9, 'leather', 0.02); break;
    case 'shield': {
      const half = (y: number): number => (y < 11 ? 8.6 : 8.6 * Math.sqrt(Math.max(0, 1 - ((y - 11) / 11) ** 2)));
      for (let y = 2; y <= 21; y++) for (let x = 2; x <= 21; x++) { const u = x - 11.5; if (Math.abs(u) <= half(y)) p.dot(x, y, 'metal', flat(u < 0 && y < 12 ? 0.9 : u < 0 ? 0.65 : 0.4)); }
      p.layer = 2; for (let y = 4; y <= 18; y++) for (let x = 3; x <= 20; x++) { const u = x - 11.5; if (Math.abs(u) <= half(y + 1.5) - 2) p.dot(x, y, c('cloth-blue'), flat((u < 0 ? 0.65 : 0.45) + (y < 6 ? 0.2 : 0))); }
      p.layer = 3; p.rect(11, 5, 2, 12, 'gold', 0.7); p.rect(7, 8, 10, 2, 'gold', 0.7); p.line(11, 5, 11, 16, 'gold', 0.95); break;
    }
    case 'mail': {
      for (const k of [-1, 1]) { p.layer = 1; p.curve([11.5 + k * 5, 6], [11.5 + k * 9, 7], [11.5 + k * 8.6, 12], 3, 2.4, c('metal'), k < 0 ? 0.04 : -0.1); }
      p.layer = 2; for (let y = 3; y <= 21; y++) { const half = y < 6 ? 5.5 + (y - 3) * 0.6 : y < 13 ? 6.6 - (y - 6) * 0.15 : 5.6 + (y - 13) * 0.24; for (let x = 0; x < ICON; x++) { const u = (x - 11.5) / half; if (Math.abs(u) <= 1 && !(y === 21 && x % 3 === 0)) p.dot(x, y, c('metal'), 0.66 - u * 0.2 + ((x + y * 2) % 4 < 2 ? 0.1 : -0.12)); } }
      p.layer = 3; p.oval(11.5, 3, 3.6, 2.2, dark, -0.25); p.curve([8, 3], [11.5, 8], [15, 3], 0.8, 0.8, 'gold', 0.1); p.rect(6, 13, 12, 2, 'leather', 0.5); p.rect(10, 13, 3, 2, 'gold', 0.8); break;
    }
    case 'coat': {
      const m = c('leather');
      for (const k of [-1, 1]) { p.layer = 1; p.curve([11.5 + k * 5, 6], [11.5 + k * 8.6, 9], [11.5 + k * 8.4, 16], 2.6, 2, m, k < 0 ? 0.04 : -0.1); p.layer = 2; p.rect(k < 0 ? 1 : 18, 15, 4, 2, 'gold', k < 0 ? 0.7 : 0.5); }
      p.layer = 3; for (let y = 4; y <= 21; y++) row(y, Math.round(6.5 - Math.max(0, y - 13) * 0.3), Math.round(16.5 + Math.max(0, y - 13) * 0.3), m, (u) => 0.62 - u * 0.2);
      p.poly([[9, 3], [14.5, 3], [12, 10], [11, 10]], white, 0.75); p.layer = 4; p.poly([[6.5, 3], [9, 2], [12, 10], [8, 9]], m, 0.85); p.poly([[17, 3], [14.5, 2], [12, 10], [15.5, 9]], m, 0.45);
      p.tintLine(12, 11, 12, 21, -2.4); for (const y of [12, 15, 18]) p.dot(10, y, 'gold', 0.95); p.tintLine(7, 16, 9, 16, -1.4); p.tintLine(14, 16, 16, 16, -1.4); break;
    }
    case 'ring':
      p.oval(11.5, 14, 7.4, 7.4, c('gold'), 0.08, (x, y) => (x - 11.5) ** 2 + (y - 14) ** 2 > 21); for (let i = 0; i < 5; i++) p.tint(7 + i, 18 + (i > 0 && i < 4 ? 1 : 0), 1.4);
      p.layer = 2; p.poly([[8, 8], [15, 8], [14, 10], [9, 10]], c('gold'), 0.5); p.layer = 3; p.poly([[9, 1], [14, 1], [17, 4], [11.5, 9], [6, 4]], 'cloth-blue', (x, y) => flat(y < 3 ? 0.9 : x < 10 ? 0.7 : x < 14 ? 0.55 : 0.3)); bright(9, 2); bright(10, 2); break;
    case 'charm':
      p.curve([11, 10], [1, 6], [6, 1], 0.8, 0.8, 'leather', 0.1); p.curve([12, 10], [22, 6], [17, 1], 0.8, 0.8, 'leather', -0.06); p.layer = 2; p.rect(10, 7, 4, 3, c('gold'), 0.7);
      p.layer = 3; p.oval(11.5, 15.5, 6.4, 6.4, c('gold'), 0.05); p.layer = 4; p.oval(11.5, 15.5, 3.6, 3.6, 'cloth-red', 0.06); bright(10, 14); p.tint(13, 17, 1); break;
    case 'bell':
      p.oval(11.5, 3.4, 2.8, 2.8, c('bell'), 0.05, (x, y) => (x - 11.5) ** 2 + (y - 3.4) ** 2 > 2.4); p.layer = 2; p.oval(11.5, 20.6, 2, 1.8, 'metal', 0.05);
      p.layer = 3; for (let y = 5; y <= 19; y++) { const t = (y - 5) / 14, half = 3 + 3.2 * Math.sqrt(Math.min(1, t * 2.4)) + Math.max(0, t - 0.6) ** 2 * 22; for (let x = 1; x < 23; x++) { const u = (x - 11.5) / half; if (Math.abs(u) <= 1) p.dot(x, y, c('bell'), 0.58 - u * 0.28 + (Math.abs(u + 0.45) < 0.16 ? 0.25 : 0) - (t > 0.55 && t < 0.62 ? 0.3 : 0) - (y === 8 ? 0.2 : 0) + (y === 18 ? 0.15 : 0)); } } break;
    case 'potion':
      p.rect(9, 1, 6, 3, 'wood', 0.6); p.tintLine(9, 1, 14, 1, 1); p.layer = 2; p.rect(9, 4, 6, 2, '#b4d0d8', 0.9); p.tube(11.5, 6, 9, 2, 2.4, '#b4d0d8', 0.15);
      p.layer = 3; p.oval(11.5, 15, 7.4, 7, '#b4d0d8', 0.06); p.oval(11.5, 15.4, 6.2, 5.8, c('cloth-red'), 0.08, (_x, y) => y > 12); for (let x = 6; x <= 17; x++) p.tint(x, 13, 1.4);
      p.rect(7, 11, 1, 5, white, 0.95); bright(8, 10); p.dot(13, 17, white, 0.8); p.dot(15, 15, white, 0.7); p.dot(12, 19, c('cloth-red'), 0.9); break;
    case 'bowl':
      for (const [x, k] of [[7, 0], [12, -2], [16, 0]] as const) p.curve([x, 8 + k], [x + 3, 6 + k], [x, 3 + k], 0.6, 0.5, white, 0.2);
      p.layer = 2; for (let y = 12; y <= 20; y++) { const half = 9.6 * Math.sqrt(1 - ((y - 12) / 9.4) ** 2); for (let x = 1; x < 23; x++) { const u = (x - 11.5) / half; if (Math.abs(u) <= 1) p.dot(x, y, c('wood'), 0.6 - u * 0.25 - (y - 12) * 0.025); } } p.rect(8, 20, 8, 2, c('wood'), 0.3); p.tintLine(4, 15, 18, 15, -1);
      p.layer = 3; p.oval(11.5, 12, 9.8, 2.8, c('wood'), 0.2); p.layer = 4; p.oval(11.5, 12, 7.8, 1.9, 'cloth-gold', 0.06); p.dot(9, 12, 'cloth-green', 0.7); p.dot(13, 11, 'cloth-green', 0.7); p.rect(14, 12, 2, 1, 'cloth-red', 0.7); break;
    case 'stone':
      p.oval(11.5, 13, 9.6, 7.8, c('stone'), 0.05); p.tintLine(4, 10, 6, 8, 1.2); for (const [x, y] of [[5, 15], [17, 17], [18, 11], [8, 19], [15, 19]] as const) p.tint(x, y, -1.4);
      for (const [a, b, d, e] of [[11, 8, 11, 18], [12, 8, 16, 11], [16, 12, 12, 14]] as const) p.line(a, b, d, e, 'lamp', 0.95); p.tintLine(12, 15, 12, 18, -1.4); break;
    case 'gem':
      p.poly([[7, 2], [16, 2], [21.5, 8], [11.5, 22], [1.5, 8]], c('cloth-blue'), (x, y) => flat(y < 8 ? (x + y < 11 ? 0.75 : x - y < 9 ? 0.95 : 0.55) : x < 7 + (y - 8) * 0.32 ? 0.65 : x < 16 - (y - 8) * 0.32 ? 0.5 : 0.2)); p.tintLine(2, 8, 21, 8, 1); bright(8, 4); bright(9, 4); bright(8, 5); break;
    case 'key': {
      p.oval(6.5, 6.5, 5.4, 5.4, c('gold'), 0.08, (x, y) => (x - 6.5) ** 2 + (y - 6.5) ** 2 > 8); for (let i = 0; i <= 10; i++) { p.dot(10 + i, 10 + i, c('gold'), 0.9); p.dot(11 + i, 10 + i, c('gold'), 0.7); p.dot(10 + i, 11 + i, c('gold'), 0.4); }
      p.poly([[16, 18], [18, 20], [15, 22], [13, 20]], c('gold'), 0.5); p.poly([[12, 14], [14, 16], [12, 18], [10, 16]], c('gold'), 0.6); p.layer = 2; p.poly([[10, 8], [13, 11], [11, 13], [8, 10]], c('gold'), 0.8); break;
    }
    case 'scroll':
      p.rect(5, 5, 14, 14, c(white), 0.7); p.rect(16, 5, 3, 14, c(white), 0.5); for (const [y, w] of [[8, 9], [10, 7], [12, 9], [14, 5]] as const) p.tintLine(7, y, 7 + w, y, -2.2);
      p.layer = 2; for (const [y, b] of [[3, 0.1], [20, -0.05]] as const) { p.limb(4, y, 19, y, 1.9, 1.9, c(white), b); for (const x of [2, 21]) p.oval(x, y, 1.3, 2, 'wood', b); } p.layer = 3; p.oval(15, 15.5, 2.6, 2.6, 'cloth-red', 0.08); p.tint(15, 15, -1); break;
    case 'page':
      // A leaf torn out of a book: its left edge is ragged.
      for (let y = 2; y <= 21; y++) row(y, 4 + [0, 1, 0, 2, 1, 1, 0][y % 7]!, 19 - Math.max(0, 5 - y), c(white), (u) => 0.75 - (u > 0.7 ? 0.2 : 0) - (y > 19 ? 0.2 : 0)); p.layer = 2; p.poly([[16, 2], [16, 6], [20, 6]], c(white), 0.4);
      p.layer = 1; for (const [y, w] of [[6, 6], [9, 10], [11, 9], [13, 10], [15, 8], [17, 5]] as const) p.tintLine(7, y, 7 + w, y, -2.2); p.line(7, 13, 17, 12, 'cloth-red', 0.5); break;
    case 'book':
      p.poly([[5, 19], [19, 19], [20, 22], [6, 22]], white, (_x, y) => (y % 2 ? 0.9 : 0.5)); p.layer = 2; p.rect(4, 2, 16, 17, c('cloth-red'), 0.55); p.rect(4, 2, 3, 19, c('cloth-red'), 0.3); p.tintLine(8, 2, 19, 2, 1); for (const y of [5, 16]) p.line(4, y, 6, y, 'gold', 0.7);
      p.layer = 3; for (const [x, y] of [[18, 2], [18, 17]] as const) p.rect(x, y, 2, 2, 'gold', 0.8); p.oval(13, 10, 3.6, 3.6, 'gold', 0.1); p.oval(13, 10, 1.6, 1.6, c('cloth-red'), 0); break;
    case 'boot':
      p.poly([[7, 5], [14, 5], [14, 13], [20, 15], [21.5, 19], [6, 19]], c('leather'), (x, y) => flat(0.72 - (x - 7) * 0.03 - (y > 16 ? 0.12 : 0))); p.oval(17, 16.5, 4.4, 3, c('leather'), 0.08); p.tintLine(8, 7, 8, 17, 1); p.tintLine(12, 13, 15, 14, -1.4);
      p.layer = 2; p.rect(5, 19, 17, 2, dark, 0.35); p.rect(5, 21, 5, 1, dark, 0.25); p.layer = 3; p.rect(6, 2, 9, 4, c('leather'), 0.85); p.tintLine(6, 5, 14, 5, -1.4); p.layer = 4; p.rect(6, 11, 8, 2, 'wood-dark', 0.4); p.rect(10, 11, 2, 2, 'gold', 0.8); break;
    case 'speech':
      p.oval(11.5, 9.5, 10, 7.6, c(white), 0.16); p.poly([[6, 14], [11, 16], [4.5, 22]], c(white), 0.65); p.layer = 2; for (const x of [7, 11, 15]) { p.rect(x, 9, 2, 2, dark, 0.3); p.dot(x, 9, dark, 0.7); } break;
    case 'bag':
      p.poly([[8, 1], [16, 1], [14, 6], [10, 6]], c('leather'), (x) => (x % 3 === 0 ? 0.4 : 0.75)); p.layer = 2; p.oval(11.5, 14.4, 9, 7.6, c('leather'), 0.08); p.tintLine(9, 9, 7, 13, -1.2); p.tintLine(14, 9, 17, 13, -1.2);
      p.layer = 3; p.rect(8, 6, 8, 2, 'gold', 0.75); p.curve([15, 7], [18, 8], [18, 12], 0.7, 0.7, 'gold', 0); p.layer = 4; p.poly([[8, 13], [14, 13], [14, 17], [11, 19], [8, 17]], 'wood-dark', 0.6); break;
    case 'glass':
      for (let y = 4; y <= 19; y++) { const half = 1 + 5.4 * Math.sin(Math.min(1, Math.abs(y - 11.5) / 6.5) * (Math.PI / 2)); for (let x = 0; x < ICON; x++) { const u = (x - 11.5) / half; if (Math.abs(u) <= 1) { const sand = (y > 6 && y < 11 && Math.abs(u) < 0.8) || (y > 15 && Math.abs(u) < 0.85) || Math.abs(x - 11.5) < 0.6; p.dot(x, y, sand ? 'sand' : '#b4d0d8', flat((sand ? 0.75 : 0.7) - u * 0.2)); } } } bright(8, 6); bright(8, 17);
      p.layer = 2; for (const x of [4, 18]) { p.rect(x, 3, 2, 16, 'wood', x < 9 ? 0.75 : 0.4); } p.layer = 3; for (const y of [1, 19]) { p.rect(3, y, 18, 3, 'gold', 0.6); p.tintLine(3, y, 20, y, 1.4); p.tintLine(3, y + 2, 20, y + 2, -1); } break;
    case 'flame': {
      const f = c('roof'); p.curve([11.5, 15], [4, 10], [12, 1], 7, 0.8, f, 0.1); p.curve([7, 16], [2, 13], [4, 7], 4.4, 0.6, f, 0.06); p.curve([16, 16], [21, 13], [19, 6], 4.4, 0.6, f, -0.02);
      p.curve([11.5, 17], [8, 12], [13, 6], 4.6, 0.6, 'gold', 0.16); p.curve([11.5, 18.5], [10, 15], [12, 12], 2.8, 0.6, white, 0.3); break;
    }
    case 'heart':
      for (let y = 3; y <= 21; y++) for (let x = 1; x < 23; x++) { const u = (x - 11.5) / 8.4, v = (12 - y) / 8.2; if ((u * u + v * v - 1) ** 3 - u * u * v ** 3 <= 0) p.dot(x, y, c('cloth-red'), 0.62 - u * 0.2 + v * 0.16); }
      p.rect(6, 6, 2, 3, white, 0.95); p.rect(8, 5, 2, 1, white, 0.95); break;
    case 'lantern':
      p.oval(11.5, 3.6, 3.6, 3, 'metal', 0.05, (x, y) => ((x - 11.5) / 2.4) ** 2 + ((y - 3.6) / 1.8) ** 2 > 1); p.layer = 2; p.poly([[9, 5], [14, 5], [18, 9], [5, 9]], c('gold'), (x) => flat(0.85 - (x - 5) * 0.035));
      p.rect(6, 9, 12, 10, 'lamp', 0.7); p.oval(11.5, 14, 3, 4.4, white, 0.3); p.layer = 3; for (const x of [5, 17]) p.rect(x, 9, 2, 10, c('gold'), x < 9 ? 0.75 : 0.4); p.rect(4, 19, 16, 3, c('gold'), 0.6); p.tintLine(4, 19, 19, 19, 1); break;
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
