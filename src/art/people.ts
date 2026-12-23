// Characters: a sheet of frames for the map and the battle grid, and a portrait for talk. Everything is drawn from a
// `look` record, so a new person is a few lines of KDL.

import { type DataOf } from 'display-engine/core';
import { type LookKind } from '../sim/kinds.ts';
import { blit, image, Pix, type Image, type Palette } from './pix.ts';
import { creature } from './creatures.ts';

export type Look = Readonly<DataOf<typeof LookKind.schema>>;

/** A sheet is FRAMES across and three rows down: facing the viewer, away, and right. Left is right, mirrored. */
export const CELL = { w: 48, h: 56, foot: 52 };
export const FRAMES = ['stand', 'step-1', 'step-2', 'ready', 'attack', 'hurt'] as const;
export const ROWS = ['down', 'up', 'side'] as const;
type Row = (typeof ROWS)[number];

/** Every sheet, painted or from a file, is the same grid, so a cell's size follows from the picture's. */
export const cellOf = (sheet: Image): { w: number; h: number; base: number } => {
  const w = sheet.width / FRAMES.length, h = sheet.height / ROWS.length;
  return { w, h, base: Math.round((h * (CELL.h - CELL.foot)) / CELL.h) };
};

export function sheetOf(look: Look, p: Palette): Image {
  const human = look.body === 'person' || look.body === 'drowned', k = human ? 1 : look.scale;
  const cw = Math.round((CELL.w * k) / 2) * 2, ch = Math.round((CELL.h * k) / 4) * 4;
  const out = image(cw * FRAMES.length, ch * ROWS.length);
  ROWS.forEach((row, r) => FRAMES.forEach((_, f) => {
    const pix = human ? person(look, row, f) : creature(look, row, f, k);
    const ghost = look.body === 'wisp';
    blit(out, pix.finish(p, !ghost), f * cw, r * ch);
  }));
  return out;
}

/** How large heads are drawn, against the first drawings they were laid out on. */
const HEAD = 0.8;
const HAIRY = (l: Look): boolean => l.hairStyle !== 'bald';

function person(l: Look, row: Row, frame: number): Pix {
  const p = new Pix(CELL.w, CELL.h);
  const cx = 24, foot = CELL.foot;
  const drowned = l.body === 'drowned';
  const wide = l.build === 'broad' ? 1 : l.build === 'slim' ? -1 : 0;
  const drop = l.build === 'small' ? 5 : l.build === 'old' ? 2 : 0;
  const step = frame === 1 ? 1 : frame === 2 ? -1 : 0;
  const attack = frame === 4, ready = frame === 3, hurt = frame === 5;
  const bob = step !== 0 ? -1 : 0;
  const side = row === 'side', up = row === 'up';
  const skin = l.skin, robe = l.outfit === 'robe' || l.outfit === 'dress';
  const lean = attack ? 3 : hurt ? -2 : drowned ? 1 : 0;
  const hip = foot - 16 + Math.floor(drop / 3), chest = foot - 30 + drop, headY = foot - 37 + drop;
  const boot = l.legs;

  // Cape and long hair fall behind whoever faces us, and in front of whoever faces away.
  const back = (): void => {
    if (l.cape !== '') { p.layer = up ? 9 : 1; p.tube(cx + (side ? -3 : 0), chest + 1, foot - 4 + (step !== 0 ? -1 : 0), side ? 3 : 5, side ? 5 : 8 + wide, l.cape, -0.06, side ? -2 : 0); }
    if (l.hairStyle === 'long' && HAIRY(l)) { p.layer = up ? 10 : 2; p.tube(cx + (side ? -3 : 0), headY + 1, chest + 7, side ? 3.4 : 6, side ? 3.4 : 5.6, l.hair, -0.08); }
    if (l.hairStyle === 'ponytail') { p.layer = up ? 10 : 2; p.tube(cx + (side ? -6 : up ? 0 : 5), headY, chest + 5, 1.9, 1, l.hair, 0, side ? -2 : 1); }
    if (l.hairStyle === 'braid') { p.layer = up ? 10 : 12; for (let i = 0; i < 5; i++) p.oval(cx + (side ? -5 : up ? 0 : 6), chest - 2 + i * 2.6, 1.9, 1.7, l.hair, i % 2 ? -0.08 : 0.04); }
  };
  p.ox = 0; p.oy = bob;
  if (!up) back();

  // Legs.
  p.oy = 0; p.layer = 3;
  if (!robe) {
    if (side) {
      const s = attack ? 4 : step * 4;
      p.tube(cx - 1, hip, foot - 1, 2.4, 1.9, boot, -0.16, -s);
      p.rect(cx - 2 - s, foot - 2, 5, 2, boot, 0.16);
      p.layer = 4;
      p.tube(cx, hip, foot - 1, 2.4, 1.9, boot, 0, s);
      p.rect(cx - 1 + s, foot - 2, 5, 2, boot, 0.3);
    } else {
      const lift = (k: number): number => (step === k ? 3 : 0);
      for (const k of [-1, 1]) {
        p.layer = 3 + (k > 0 ? 1 : 0);
        const x = cx + k * (3 + (wide > 0 ? 0.5 : 0)) - 0.5;
        p.tube(x, hip, foot - 1 - lift(k), 2.2, 1.9, boot, k > 0 ? -0.1 : 0);
        p.rect(Math.round(x - 2), foot - 3 - lift(k), 5, 3, boot, 0.24); p.line(x - 2, foot - 7 - lift(k), x + 2, foot - 7 - lift(k), boot, 0.12);
      }
    }
  } else {
    p.rect(cx - 4 + step, foot - 2, 3, 2, 'leather', 0.2);
    p.rect(cx + 1 - step, foot - 2, 3, 2, 'leather', 0.2);
  }

  // Body.
  p.ox = lean > 0 ? 1 : 0; p.oy = bob;
  const half = (side ? 4 : 5.6) + wide * 0.8;
  const cloth = l.color, trim = l.accent;
  p.layer = 5;
  const hem = robe ? foot - 2 : l.outfit === 'coat' ? foot - 9 : hip + 3;
  p.tube(cx, chest, hip, half, half - 0.8, cloth);
  p.tube(cx, hip, hem, half - 0.6, robe ? half + 2.4 : half + 0.8, cloth, -0.05, robe ? step : 0);
  // Folds, and a shaded side.
  if (!robe) for (let y = chest + 4; y < hem; y += 3) p.dot(cx + half - 2, y, cloth, 0.2);
  if (robe) for (let y = hip + 2; y < hem; y++) { p.dot(cx - 3 + ((y >> 3) & 1), y, cloth, 0.28); p.dot(cx + 3, y, cloth, 0.2); }
  if (robe) for (let x = -Math.floor(half + 2); x <= half + 2; x++) p.dot(cx + x + step, hem, trim, x < 0 ? 0.55 : 0.36);
  if (!up) {
    if (l.outfit === 'coat') { p.tube(cx + (side ? 3 : 0), chest + 1, hem - 1, 1.2, 2.2, trim, -0.05); p.line(cx + (side ? 1 : -2), chest + 2, cx + (side ? 1 : -3), hem, cloth, 0.12); if (!side) p.line(cx + 2, chest + 2, cx + 3, hem, cloth, 0.12); }
    if (l.outfit === 'robe' || l.outfit === 'dress') p.tube(cx + (side ? 3 : 0), chest + 1, hip - 1, 1.6, 0.6, trim, 0.05);
    if (l.outfit === 'tunic') { p.rect(cx - 1 + (side ? 3 : 0), chest, 3, 3, trim, 0.62); p.dot(cx + (side ? 3 : 0), chest + 3, trim, 0.4); }
  }
  if (l.outfit === 'armour') {
    p.tube(cx, chest, chest + 7, half + 0.4, half - 0.6, 'metal', 0.04);
    p.line(cx - half + 1, chest + 8, cx + half - 1, chest + 8, 'metal', 0.12);
    if (!up) p.line(cx + (side ? 2 : 0), chest + 1, cx + (side ? 2 : 0), chest + 6, 'metal', 0.95);
  }
  if (l.outfit === 'rags' || drowned) for (let i = 0; i < 10; i++) p.dot(cx - half + 1 + ((i * 7) % 10), chest + 3 + ((i * 5) % 14), i % 3 ? cloth : 'foliage', 0.14);
  // Belt.
  if (l.outfit !== 'dress') { p.line(cx - half + 1, hip - 1, cx + half - 1, hip - 1, 'leather', 0.32); if (!up) p.dot(cx + (side ? 3 : 0), hip - 1, 'gold', 0.8); }

  // Arms.
  const sleeve = l.outfit === 'armour' ? 'metal' : cloth;
  const arm = (x: number, sway: number, layer: number, raise: number, bias = 0): [number, number] => {
    p.layer = layer;
    if (raise > 0) {
      const hx = x + (side ? 9 : x < cx ? -4 : 4), hy = chest + (raise > 1 ? 1 : 5);
      p.line(x, chest + 2, hx, hy, sleeve, 0.55 + bias, 3); p.oval(hx, hy + 1, 1.8, 1.8, skin, 0.05);
      return [hx, hy + 1];
    }
    p.tube(x, chest + 1, chest + 11, 2, 1.6, sleeve, bias, sway); p.line(x + sway - 1, chest + 10, x + sway + 1, chest + 10, 'leather', 0.4);
    p.oval(x + sway, chest + 13, 1.7, 1.7, skin, bias);
    return [x + sway, chest + 13];
  };
  const ax = half + 1.2;
  let hand: [number, number];
  const raise = attack ? 1 : ready ? 2 : drowned && !up ? 1 : 0;
  if (side) {
    if (drowned || l.weapon === 'staff') arm(cx - 1, 0, 4, drowned ? 1 : 0, -0.14);
    hand = arm(cx + 1, step * 3, 8, raise);
  } else {
    arm(cx + ax, -step, up ? 4 : 6, drowned && !up ? 1 : 0, -0.12);
    hand = arm(cx - ax, step, up ? 4 : 6, raise);
  }
  if (l.outfit === 'armour') { p.layer = 8; if (side) p.oval(cx, chest + 1.5, 3, 2.6, 'metal', 0.12); else for (const k of [-1, 1]) p.oval(cx + k * (ax - 0.4), chest + 1.5, 3, 2.6, 'metal', k < 0 ? 0.12 : -0.04); }

  weapon(p, l, hand, up ? 3 : 9, attack || ready, side, attack);
  if (l.shield && !up) { p.layer = 10; const sx = side ? cx + 4 : cx + ax + 1, sy = chest + 9; p.tube(sx, sy - 6, sy + 2, 4, 4, trim, 0.02); p.tube(sx, sy + 3, sy + 7, 3.6, 0.6, trim, -0.06); p.line(sx, sy - 4, sx, sy + 4, 'metal', 0.75); p.line(sx - 2, sy - 1, sx + 2, sy - 1, 'metal', 0.75); }

  // Head.
  p.ox = lean > 0 ? 2 : lean < 0 ? -1 : 0;
  p.oy = bob + (l.build === 'old' ? 1 : 0);
  p.layer = 9;
  p.rect(cx - 2, headY + 4, 4, 4, skin, 0.26);
  if (l.build === 'old') p.ox += side ? 1 : 0;
  p.layer = 11;
  p.oval(cx, headY, 5.8, 6.2, skin, 0.05);
  if (!up) {
    const ey = headY + 1;
    if (side) { p.dot(cx + 6, headY + 2, skin, 0.7); p.rect(cx + 3, ey, 1, 2, l.eyes, 0.1); p.line(cx + 2, ey - 2, cx + 4, ey - 2, l.hair, 0.2); p.dot(cx + 4, headY + 4, skin, 0.16); }
    else {
      for (const k of [-1, 1]) {
        const x = cx + (k < 0 ? -3 : 2);
        if (hurt) { p.line(x - 1, ey + 1, x + 1, ey + 1, l.eyes, 0.1); continue; }
        p.rect(x, ey, 1, 2, drowned ? '!ghost' : l.eyes, drowned ? 0.95 : 0.08);
        if (!drowned) { p.dot(x - k, ey, 'cloth-white', 0.9); p.line(x - (k < 0 ? 0 : 1), ey - 2, x + (k < 0 ? 1 : 0), ey - 2, l.hair, 0.2); }
      }
      p.dot(cx - 1, headY + 4, skin, 0.12); p.dot(cx, headY + 4, skin, 0.12);
    }
    if (l.glasses) for (const x of side ? [cx + 3] : [cx - 3, cx + 2]) { p.line(x - 1, ey - 1, x + 1, ey - 1, 'gold', 0.7); p.dot(x - 1, ey + 2, 'gold', 0.5); p.dot(x + 1, ey + 2, 'gold', 0.5); }
    if (l.beard) { p.layer = 12; p.oval(cx + (side ? 2 : 0), headY + 5, side ? 3.4 : 4.6, 3.8, l.hair, 0, (_x, y) => y > headY + 2); }
  }
  hair(p, l, cx, headY, row);
  if (up) { p.ox = 0; back(); }
  hat(p, l, cx, headY, row);
  return p;
}

function hair(p: Pix, l: Look, cx: number, y: number, row: Row): void {
  if (!HAIRY(l)) return;
  const h = l.hair, side = row === 'side', up = row === 'up', q = HEAD;
  p.layer = 12;
  const fringe = l.hairStyle === 'shaggy' ? 1 : l.hairStyle === 'curly' ? 0 : -1;
  // The cap of hair, down to the brow in front and the nape behind.
  p.oval(cx, y - 1.2, 6.6, 6.2, h, 0.04, (x, Y) => up ? Y < y + 4 : side ? (x < cx - 1 ? Y < y + 3 : Y < y - 1.6 + fringe * 0.5) : Y < y - 1.4 + fringe * 0.8 + (Math.abs(x - cx) > 4 ? 3 : 0) - (Math.abs(x - cx + 1) < 2 ? 1 : 0));
  if (l.hairStyle === 'shaggy') for (let i = 0; i < 6; i++) p.line(cx - 5.5 + i * 2.2, y - 5 + Math.abs(i - 2.5) * 0.7, cx - 6.4 + i * 2.5, y - 7.6 + Math.abs(i - 2.5) * 1.2, h, 0.7);
  if (l.hairStyle === 'curly') for (let i = 0; i < 9; i++) { const a = Math.PI * (1 + i / 8); p.oval(cx + Math.cos(a) * 7 * q, y - 1 + Math.sin(a) * 6.5 * q, 2.1, 1.9, h, 0.04); }
  if (l.hairStyle === 'bun') p.oval(cx - (side ? 5 : 0), y - (side ? 4 : 7), 2.7, 2.4, h, 0.06);
  for (let i = 0; i < 3; i++) p.dot(cx - 4 + i + (side ? 1 : 0), y - 4 - (i > 1 ? 1 : 0), h, 0.98);
}

function hat(p: Pix, l: Look, cx: number, y: number, row: Row): void {
  const c = l.hatColor || l.color, side = row === 'side', up = row === 'up';
  p.layer = 14;
  switch (l.hat) {
    case 'hood':
      p.oval(cx - (side ? 1 : 0), y - 1, 7.4, 7.6, c, 0, (x, Y) => up || (side ? x < cx + 2 - (Y > y - 3 ? 1 : -3) : Y < y - 3 || Math.abs(x - cx) > 4.5)); p.tube(cx, y + 5, y + 8, 5, 7, c, -0.04, 0);
      break;
    case 'veil':
      p.oval(cx - (side ? 1 : 0), y - 1, 7, 7, c, 0.05, (x, Y) => up || (side ? x < cx + 1 + (Y < y - 3 ? 3 : 0) : Y < y - 3 || Math.abs(x - cx) > 4.8));
      if (side || up) p.tube(cx - (side ? 3 : 0), y + 3, y + 12, side ? 2.6 : 6, side ? 3.6 : 7, c, -0.02);
      else for (const k of [-1, 1]) p.tube(cx + k * 5.4, y + 3, y + 12, 1.4, 2, c, k < 0 ? 0.04 : -0.06, k);
      break;
    case 'wide': case 'pointed':
      p.oval(cx, y - 3, 10.4, 2.6, c, -0.04); p.layer = 15;
      if (l.hat === 'pointed') p.tube(cx, y - 14, y - 4, 0.8, 5.6, c, 0.05); else p.tube(cx, y - 10, y - 4, 3.8, 5.4, c, 0.05);
      p.line(cx - 5, y - 4, cx + 5, y - 4, l.accent, 0.45);
      break;
    case 'cap': p.oval(cx, y - 3, 6.8, 4.6, c, 0.04, (_x, Y) => Y < y - 1.4); p.line(cx - (side ? 2 : 6), y - 2, cx + (side ? 8 : 5), y - 2, c, 0.25); break;
    case 'helm':
      p.oval(cx, y - 1.4, 7, 6.8, 'metal', 0.02, (x, Y) => up || Y < y - 1 || (side ? x < cx : Math.abs(x - cx) > 4.6)); p.line(cx, y - 8, cx, y - 3, l.accent, 0.6, 2);
      if (!up) p.line(cx - (side ? 0 : 5), y - 1, cx + 5, y - 1, 'metal', 0.1);
      break;
    case 'circlet': p.line(cx - 5, y - 2, cx + 5, y - 2, 'gold', 0.6); if (!up) p.oval(cx + (side ? 4 : 0), y - 2, 1.2, 1.2, l.accent, 0.3); break;
    default:
  }
}

function weapon(p: Pix, l: Look, hand: [number, number], layer: number, up: boolean, side: boolean, swing: boolean): void {
  const [x, y] = hand;
  p.layer = layer;
  const out = side || !up ? 1 : -1;
  // Held low when at rest, high when ready, and out when swung.
  const tip = (long: number): [number, number] => (swing ? [x + long * (side ? 1 : out * 0.75), y - (side ? 1 : -long * 0.4)] : up ? [x - long * 0.35, y - long] : [x + (side ? long * 0.75 : -long * 0.3), y + long * (side ? 0.45 : 0.1) - (side ? 0 : long * 0.7)]);
  switch (l.weapon) {
    case 'sword': { const [tx, ty] = tip(16); p.line(x, y, tx, ty, 'metal', 0.95, 2); p.line(x - 2, y - 1, x + 2, y - 1, 'gold', 0.55); break; }
    case 'dagger': { const [tx, ty] = tip(9); p.line(x, y, tx, ty, 'metal', 0.95, 2); break; }
    case 'spear': { const [tx, ty] = tip(21); p.line(x - (tx - x) * 0.7, y - (ty - y) * 0.7, tx, ty, 'wood', 0.5, 2); p.oval(tx, ty, 2, 2, 'metal', 0.25); break; }
    case 'mace': case 'hammer': { const [tx, ty] = tip(10); p.line(x, y, tx, ty, 'wood', 0.5, 2); if (l.weapon === 'mace') p.oval(tx, ty, 3, 3, 'metal', 0.1); else p.rect(Math.round(tx) - 4, Math.round(ty) - 2, 9, 5, 'metal', 0.6); break; }
    case 'staff': {
      if (swing) { p.line(x - 7 * out, y + 3, x + 12 * out, y - 6, 'wood', 0.5, 2); p.oval(x + 13 * out, y - 7, 3, 3, '!lamp', 0.5); }
      else { p.line(x, y - 19, x, y + 12, 'wood', 0.5, 2); p.oval(x + 0.5, y - 20, 3, 3, l.accent, 0.2); p.dot(x - 1, y - 21, 'cloth-white', 0.99); }
      break;
    }
    case 'lantern': p.line(x, y, x, y + 2, 'metal', 0.4); p.rect(x - 2, y + 2, 5, 6, 'gold', 0.4); p.rect(x - 1, y + 3, 3, 4, '!lamp', 0.95); break;
    case 'bow': p.oval(x, y, 3, 9, 'wood', 0, (X, Y) => ((X - x) / 3) ** 2 + ((Y - y) / 9) ** 2 > 0.62 && X <= x); break;
    default:
  }
}

// --- Portraits ------------------------------------------------------------------------------------------------------

export const PORTRAIT = 72;

export function portraitOf(l: Look, pal: Palette): Image {
  const p = new Pix(PORTRAIT, PORTRAIT);
  if (l.body !== 'person' && l.body !== 'drowned') { const c = creature(l, 'down', 0, 1.45, p); return c.finish(pal); }
  const cx = 36, y = l.build === 'old' ? 34 : l.build === 'small' ? 36 : 32, drowned = l.body === 'drowned';
  const wide = l.build === 'broad' ? 3 : l.build === 'slim' ? -2 : 0, long = HAIRY(l) && (l.hairStyle === 'long' || l.hairStyle === 'braid');
  // Behind.
  p.layer = 1;
  if (l.cape !== '') p.tube(cx, 50, 72, 20, 32, l.cape, -0.1);
  if (long) p.tube(cx, y - 4, 62, 18, 17, l.hair, -0.16);
  if (l.hairStyle === 'ponytail') p.tube(cx + 16, y - 8, 60, 5, 2.5, l.hair, -0.08, 5);
  // Shoulders and neck.
  p.layer = 2;
  p.tube(cx, 56, 60, 14 + wide, 21 + wide, l.color); p.tube(cx, 60, 72, 21 + wide, 27 + wide, l.color, -0.02);
  p.layer = 3; p.tube(cx, y + 14, 60, 6.5 + wide * 0.3, 7.5 + wide * 0.3, l.skin, -0.16);
  p.layer = 4;
  if (l.outfit === 'armour') { for (const k of [-1, 1]) p.oval(cx + k * (20 + wide), 65, 10, 8, 'metal', k < 0 ? 0.1 : -0.08); p.tube(cx, 60, 72, 12, 15, 'metal', 0.04); p.line(cx, 61, cx, 72, 'metal', 0.98); p.tube(cx, 56, 59, 9, 11, l.accent, 0); }
  else if (l.outfit === 'coat') { for (let i = 0; i < 16; i++) { p.line(cx - 8 - i * 0.2, 56 + i, cx - 3 - i * 0.1, 58 + i, l.accent, 0.56); p.line(cx + 4, 58 + i, cx + 9 + i * 0.2, 56 + i, l.accent, 0.36); } }
  else { for (let i = 0; i < 10; i++) { p.line(cx - 9 + i, 56 + i, cx - 6 + i, 56 + i, l.accent, 0.66); p.line(cx + 6 - i, 56 + i, cx + 9 - i, 56 + i, l.accent, 0.42); } }
  // Face: a round skull and a jaw.
  p.layer = 5;
  for (const k of [-1, 1]) p.oval(cx + k * 14.5, y + 3, 3, 4.4, l.skin, k < 0 ? 0 : -0.16);
  p.layer = 6;
  const jaw = l.build === 'broad' ? 11.5 : l.build === 'slim' ? 8.5 : 10;
  for (let Y = y - 16; Y <= y + 17; Y++) {
    const v = (Y - y) / 17, half = v < 0.15 ? 14.5 * Math.sqrt(Math.max(0, 1 - ((v - 0.15) / 1.12) ** 2)) : 14.5 - (14.5 - jaw) * ((v - 0.15) / 0.6) ** 1.5 - (v > 0.72 ? ((v - 0.72) / 0.28) ** 2 * jaw * 0.62 : 0);
    for (let x = Math.ceil(cx - half); x <= cx + half; x++) { const u = (x - cx) / 15; p.dot(x, Y, l.skin, 0.62 - u * 0.24 - v * 0.1 - (u > 0.62 ? 0.14 : 0) - (Y < y - 7 ? 0.1 : 0)); }
  }
  const ey = y + 2;
  // Cheeks, nose, mouth.
  if (!drowned) for (const k of [-1, 1]) for (let i = 0; i < 5; i++) if (i % 2 === 0) p.dot(cx + k * 9 - 2 + i, y + 8, 'cloth-red', 0.8);
  p.line(cx + 1, ey + 1, cx + 2, ey + 6, l.skin, 0.36); p.line(cx - 1, ey + 7, cx + 2, ey + 7, l.skin, 0.2); p.dot(cx - 1, ey + 5, l.skin, 0.95);
  p.line(cx - 4, y + 13, cx + 4, y + 13, drowned ? '#101820' : '#7a3038', drowned ? 0.2 : 0.3); p.dot(cx - 5, y + 12, '#7a3038', 0.3); p.dot(cx + 5, y + 12, '#7a3038', 0.3); p.line(cx - 2, y + 15, cx + 2, y + 15, l.skin, 0.34);
  for (const k of [-1, 1]) {
    const ex = cx + k * 6.5;
    if (drowned) { p.oval(ex, ey, 4.2, 3.6, '#0a1420', -0.2); p.oval(ex, ey, 2, 2, '!ghost', 0.4); continue; }
    p.oval(ex, ey, 4, 3, 'cloth-white', 0.24);
    p.oval(ex, ey, 2.4, 3, l.eyes, 0); p.rect(Math.round(ex - 1), Math.round(ey - 1), 2, 3, '#101018', 0.1);
    p.dot(ex - 1, ey - 2, 'cloth-white', 0.99); p.dot(ex, ey - 2, 'cloth-white', 0.99);
    p.line(ex - 4, ey - 2, ex + 4, ey - 2, '#2a1a20', 0.15); p.line(ex - 3, ey - 3, ex + 3, ey - 3, '#2a1a20', 0.2);
    p.line(ex - 4, ey - 7 + (k < 0 ? 0 : -0), ex + 4, ey - 7, HAIRY(l) ? l.hair : 'hair-grey', 0.3, 2);
    if (l.build === 'old') { p.line(ex - 3, ey + 5, ex + 3, ey + 5, l.skin, 0.3); }
  }
  if (l.build === 'old') { p.line(cx - 7, y - 9, cx + 7, y - 9, l.skin, 0.34); p.line(cx - 9, y + 8, cx - 7, y + 12, l.skin, 0.3); p.line(cx + 9, y + 8, cx + 7, y + 12, l.skin, 0.26); }
  if (l.glasses) for (const k of [-1, 1]) { const ex = cx + k * 6.5; p.oval(ex, ey, 6, 5.4, 'gold', 0.1, (X, Y) => ((X - ex) / 6) ** 2 + ((Y - ey) / 5.4) ** 2 > 0.68); p.line(cx - 1, ey, cx + 1, ey, 'gold', 0.6); }
  if (l.beard) { p.layer = 7; p.oval(cx, y + 13, 12, 11, l.hair, 0.02, (X, Y) => Y > y + 9 + (Math.abs(X - cx) > 9 ? -7 : 0) && !(Y < y + 14 && Y > y + 11 && Math.abs(X - cx) < 4)); for (let i = 0; i < 6; i++) p.line(cx - 8 + i * 3, y + 15, cx - 6 + i * 2.4, y + 21, l.hair, 0.25); }
  // Hair in front.
  if (HAIRY(l)) {
    p.layer = 8;
    const h = l.hair, part = l.hairStyle === 'bun' || l.hairStyle === 'braid' ? 0 : -5;
    p.oval(cx, y - 5, 17.5, 16.5, h, 0.02, (X, Y) => {
      const u = X - cx, brow = y - 9 + Math.abs(u - part) * 0.42 + (l.hairStyle === 'shaggy' ? 4 - ((X * 5) % 7) * 0.7 : 0);
      return Y < brow || (Math.abs(u) > 13 && Y < y + (long ? 12 : l.hairStyle === 'short' ? 0 : 4));
    });
    if (l.hairStyle === 'shaggy') for (let i = 0; i < 9; i++) p.tube(cx - 16 + i * 4, y - 24 + Math.abs(i - 4) * 2.2, y - 14 + Math.abs(i - 4), 0.6, 3, h, 0.06, i < 4 ? 2 : -2);
    if (l.hairStyle === 'curly') for (let i = 0; i < 15; i++) { const a = Math.PI * (0.9 + (i / 14) * 1.2); p.oval(cx + Math.cos(a) * 16, y - 4 + Math.sin(a) * 15, 4.6, 4.4, h, 0.03); }
    if (l.hairStyle === 'bun') p.oval(cx + 3, y - 22, 8, 6, h, 0.05);
    if (l.hairStyle === 'braid') { p.layer = 9; for (let i = 0; i < 6; i++) p.oval(cx + 16, y + 9 + i * 5, 4.2, 3.6, h, i % 2 ? -0.1 : 0.05); }
    // Strands and shine.
    for (let i = 0; i < 7; i++) p.line(cx + part - 9 + i * 4, y - 19 + Math.abs(i - 3) * 1.3, cx + part - 12 + i * 5, y - 12 + Math.abs(i - 3), h, i < 3 ? 0.94 : 0.22);
  }
  portraitHat(p, l, cx, y);
  return p.finish(pal);
}

function portraitHat(p: Pix, l: Look, cx: number, y: number): void {
  const c = l.hatColor || l.color;
  p.layer = 10;
  switch (l.hat) {
    case 'hood': p.oval(cx, y + 2, 22, 27, c, 0, (X, Y) => ((X - cx) / 15.5) ** 2 + ((Y - y - 3) / 19) ** 2 > 1); break;
    case 'veil':
      p.oval(cx, y + 2, 20, 24, c, 0.04, (X, Y) => ((X - cx) / 14.5) ** 2 + ((Y - y - 3) / 17.5) ** 2 > 1 && Y < y + 20);
      for (const k of [-1, 1]) p.tube(cx + k * 17, y + 8, 72, 4.5, 6.5, c, k < 0 ? 0.04 : -0.08, k * 3);
      break;
    case 'wide': p.oval(cx, y - 11, 31, 7, c, -0.05); p.layer = 11; p.tube(cx, y - 31, y - 13, 9, 16, c, 0.04); p.tube(cx, y - 16, y - 13, 15.4, 16, l.accent, -0.02); break;
    case 'pointed': p.oval(cx, y - 10, 29, 6, c, -0.05); p.layer = 11; p.tube(cx, y - 34, y - 12, 3, 16, c, 0.04); p.tube(cx, y - 15, y - 12, 14.6, 16, l.accent, -0.02); break;
    case 'cap': p.oval(cx, y - 9, 18.5, 13, c, 0.03, (_X, Y) => Y < y - 6); p.tube(cx, y - 7, y - 5, 19, 20, c, -0.2); break;
    case 'helm':
      p.oval(cx, y - 3, 19, 20, 'metal', 0.02, (X, Y) => Y < y - 6 || (Math.abs(X - cx) > 13 && Y < y + 14)); p.tube(cx, y - 24, y - 7, 1.6, 2.6, l.accent, 0.08); p.tube(cx, y - 7, y - 5, 18, 18, 'metal', -0.12);
      break;
    case 'circlet': p.tube(cx, y - 9, y - 7, 15.6, 15.8, 'gold', 0.08); p.oval(cx, y - 8, 3, 3.4, l.accent, 0.2); break;
    default:
  }
}
