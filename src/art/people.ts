// Characters: a sheet of frames for the map and the battle grid, and a portrait for talk. Everything is drawn from a
// `look` record, so a new person is a few lines of KDL.

import { type DataOf } from 'display-engine/core';
import { type LookKind } from '../sim/kinds.ts';
import { blit, flat, image, Pix, type Image, type Palette } from './pix.ts';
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
  const human = HUMAN.has(look.body), k = human ? 1 : look.scale;
  const cw = Math.round((CELL.w * k) / 2) * 2, ch = Math.round((CELL.h * k) / 4) * 4;
  const out = image(cw * FRAMES.length, ch * ROWS.length);
  ROWS.forEach((row, r) => FRAMES.forEach((_, f) => {
    const pix = human ? person(look, row, f) : creature(look, row, f, k);
    const ghost = look.body === 'wisp';
    blit(out, pix.finish(p, !ghost), f * cw, r * ch);
  }));
  return out;
}

/** The bodies built as people are. */
const HUMAN: ReadonlySet<string> = new Set(['person', 'drowned', 'skeleton', 'goblin']);
/** The dead walk with their arms held out, and light where their eyes were. */
const DEAD: ReadonlySet<string> = new Set(['drowned', 'skeleton']);

const HAIRY = (l: Look): boolean => l.hairStyle !== 'bald';
type Spot = readonly [number, number];

/** Where a person's joints are in one frame. Everything they wear hangs from these. */
interface Pose { cx: number; hip: number; chest: number; head: number; lean: number; step: number; side: boolean; up: boolean; wide: number; swing: number; hurt: boolean }

function person(l: Look, row: Row, frame: number): Pix {
  const p = new Pix(CELL.w, CELL.h), foot = CELL.foot - 1;
  const drowned = DEAD.has(l.body), side = row === 'side', up = row === 'up';
  const wide = l.build === 'broad' ? 1.2 : l.build === 'slim' ? -0.5 : l.build === 'small' ? -0.8 : 0, drop = (l.build === 'small' ? 6 : l.build === 'old' ? 2 : 0) - l.tall;
  const step = frame === 1 ? 1 : frame === 2 ? -1 : 0, ready = frame === 3, attack = frame === 4, hurt = frame === 5;
  const robe = l.outfit === 'robe' || l.outfit === 'dress', armour = l.outfit === 'armour';
  const crouch = ready || attack ? 1 : 0, bob = (step !== 0 ? -1 : 0) + crouch;
  const lean = side ? (attack ? 4 : ready ? -2 : hurt ? -3 : drowned ? 2 : 0) + l.stoop * 0.8 : attack ? 1 : hurt ? -1 : 0;
  // A long blow needs the room in front.
  const o: Pose = { cx: side && attack ? 18 : 24, hip: foot - 15 + Math.floor(drop / 3) + bob, chest: foot - 28 + Math.round(drop * 0.8) + bob, head: Math.round(foot - 35 + drop + bob + l.stoop * 0.7), lean, step, side, up, wide, swing: attack ? 2 : ready ? 1 : 0, hurt };
  const { cx, hip, chest } = o, top = cx + lean * 0.6;

  // Behind: a cape or long hair falls behind whoever faces us, and over whoever faces away.
  const behind = (): void => { cape(p, l, o, foot); tail(p, l, o); };
  if (!up) behind();

  // Legs.
  if (!robe) {
    const boot = l.legs === 'leather' ? 'wood-dark' : 'leather';
    const leg = (hx: number, kx: number, fx: number, fy: number, layer: number, bias: number): void => {
      p.layer = layer; p.curve([hx, hip], [kx, (hip + fy) / 2], [fx, fy - 5], 2.9, 2.1, l.legs, bias);
      p.layer = layer + 1; p.limb(fx, fy - 6, fx, fy - 2, 2.3, 2, armour ? 'metal' : boot, bias); p.oval(fx + (side ? 1.4 : 0), fy - 0.8, side ? 3.4 : 2.6, 1.9, armour ? 'metal' : boot, bias - 0.05);
      p.tintLine(fx - 2, fy - 7, fx + 2, fy - 7, 1.4);
    };
    if (side) {
      const s = attack ? 6 : ready ? 4 : hurt ? -2 : step * 5;
      leg(cx - 1, cx - 1 - s * 0.2, cx - 1 - s, foot - (step !== 0 ? 1 : 0), 4, -0.16); leg(cx + 0.5, cx + 1.5 + s * 0.6, cx + 0.5 + s, foot, 7, 0.02);
    } else {
      const spread = 3.2 + wide * 0.3 + crouch;
      for (const k of [-1, 1]) leg(cx + k * 2.6, cx + k * (spread + 0.3), cx + k * spread, foot - (step === k ? 3 : 0), k < 0 ? 4 : 6, k > 0 ? -0.1 : 0.02);
    }
  } else for (const k of [-1, 1]) { p.layer = 4; p.oval(cx + (side ? step * k * 4 : k * 3), foot - 0.6 - (step === k && !side ? 1 : 0), 2.6, 1.8, 'leather', -0.1); }

  body(p, l, o, foot);

  // Arms: shoulder, elbow, hand.
  const sleeve = armour ? 'metal' : cuffed(l), bare = l.outfit === 'rags', reach = 6.2 + wide + l.shoulders + Math.max(0, l.girth) * 0.35, thick = l.shoulders * 0.25 + l.girth * 0.12;
  const arm = (sx: number, ex: number, ey: number, hx: number, hy: number, layer: number, bias: number): Spot => {
    p.layer = layer; p.curve([sx, chest + 2.5], [ex, ey], [hx, hy - 1], 2.5 + wide * 0.2 + thick, 1.8 + thick * 0.6, sleeve, bias);
    if (l.outfit === 'robe') p.oval(hx, hy - 1.6, 2.6, 2.4, sleeve, bias - 0.04);
    if (bare) p.limb((ex + hx) / 2, (ey + hy) / 2, hx, hy, 1.4, 1.5, l.skin, bias);
    p.layer = layer + 1; p.oval(hx, hy, 1.9, 1.9, armour ? 'leather' : l.skin, bias + 0.06);
    return [hx, hy];
  };
  let hand: Spot, off: Spot;
  if (side) {
    const s = step * 4;
    // The far arm, then the near one, which holds the weapon.
    off = drowned || attack ? arm(top + 1, top + 4, chest + 7, top + 8, chest + 6, 3, -0.18) : ready ? arm(top + 1, top + 3, chest + 8, top + 6, chest + 7, 3, -0.18) : arm(top, top + s * 0.4, chest + 8, top + 1 + s, chest + 12, 3, -0.18);
    hand = attack ? arm(top - 1, top + 5, chest + 3, top + 10, chest + 4, 14, 0) : ready ? arm(top - 1, top - 6, chest + 1, top - 6, chest - 5, 14, 0) : drowned ? arm(top, top + 4, chest + 6, top + 8, chest + 8, 14, 0) : arm(top - 1, top - 2 - s * 0.4, chest + 8, top - s, chest + 12, 14, 0);
  } else {
    const k = up ? 1 : -1, front = up ? 5 : 11;
    off = drowned && !up ? arm(top + reach, top + reach + 3, chest + 5, top + reach + 1, chest + 8, 11, -0.1) : arm(top - k * reach, top - k * (reach + 2.4), chest + 8, top - k * (reach + 0.8), chest + 12.5 + step, front, up ? 0 : -0.12);
    hand = attack ? arm(top + k * reach, top + k * (reach + 3), chest + 5, top + k * (reach + 1), chest + 9, up ? 5 : 14, 0) : ready ? arm(top + k * reach, top + k * (reach + 5), chest + 1, top + k * (reach + 3), chest - 5, up ? 5 : 14, 0) : arm(top + k * reach, top + k * (reach + 2.4), chest + 8, top + k * (reach + 0.8), chest + 12.5 - step, front, up ? -0.12 : 0);
  }
  if (armour) for (const k of side ? [0] : [-1, 1]) {
    p.layer = 16; p.oval(top + k * (reach - 0.2), chest + 2, 3.8, 3.2, 'metal', k > 0 ? -0.06 : 0.08); p.tintLine(top + k * (reach - 0.2) - 3, chest + 3, top + k * (reach - 0.2) + 3, chest + 3, -1);
  }
  weapon(p, l, hand, o);
  if (l.shield) shield(p, l, side ? [off[0] + 2, chest + 8] : [off[0] + (up ? -0.5 : 0.5), chest + 9], o);

  head(p, l, o);
  if (up) behind();
  hat(p, l, o);
  return p;
}

const cuffed = (l: Look): string => l.color;

function cape(p: Pix, l: Look, o: Pose, foot: number): void {
  if (l.cape === '') return;
  const { chest, side, up, step, wide } = o, x = o.cx + o.lean * 0.4, hem = foot - 4;
  p.layer = up ? 18 : 1;
  const back = side ? (o.swing === 2 ? 11 : 6 + Math.abs(step) * 2) : 0;
  for (let y = chest; y <= hem; y++) {
    const k = (y - chest) / (hem - chest), half = side ? 2.4 + k * 3 : 5.4 + wide + k * 3.6, c = side ? x - 2 - back * k ** 1.3 : x + step * k;
    for (let X = Math.ceil(c - half); X <= c + half; X++) {
      const u = (X - c) / half, fold = Math.sin(u * 6.4 + 0.6 + (step * k)) * 0.16 * k;
      if (y > hem - 2 && (X + step) % 4 === 0) continue;
      p.dot(X, y, l.cape, up || side ? 0.5 - u * 0.16 + fold - k * 0.06 : 0.28 + fold);
    }
  }
  if (up) { p.layer = 19; p.oval(x, chest + 1, 6.4 + wide, 2.4, l.cape, 0.08); }
}

/** Hair that hangs below the head. */
function tail(p: Pix, l: Look, o: Pose): void {
  if (!HAIRY(l)) return;
  const x = o.cx + o.lean, y = o.head, { side, up, step } = o, h = l.hair;
  p.layer = up ? 24 : 2;
  if (l.hairStyle === 'long') for (const k of side ? [0, 1] : [-1, 1, 0]) p.curve([x + (side ? -3 - k * 1.5 : k * 4), y], [x + (side ? -6 - k : k * 6.4), y + 6], [x + (side ? -5 - k * 2 - step : k * 5), y + 14], 3.4, 1.4, h, k * -0.05);
  if (l.hairStyle === 'ponytail') { const sx = side ? x - 5 : up ? x : x + 4; p.curve([sx, y - 3], [sx + (side ? -6 : up ? 0 : 5), y + 1], [sx + (side ? -4 - step * 2 : up ? step * 2 : 3 + step), y + 13], 2.6, 0.8, h, 0.02); if (side || up) p.oval(sx, y - 3, 1.8, 1.6, l.accent, 0.1); }
  if (l.hairStyle === 'braid') for (let i = 0; i < 6; i++) { p.layer = up ? 24 + i : 20 + i; p.oval(x + (side ? -4 : up ? 0 : 5.4) + (i > 2 ? step * 0.6 : 0), y + 5 + i * 2.5, 2.2 - i * 0.12, 1.9, i === 5 ? l.accent : h, i % 2 ? -0.08 : 0.06); }
}

function body(p: Pix, l: Look, o: Pose, foot: number): void {
  const { hip, chest, side, up, step, wide } = o, cx = o.cx, top = cx + o.lean * 0.6;
  const robe = l.outfit === 'robe' || l.outfit === 'dress', rags = l.outfit === 'rags', c = l.color, trim = l.accent;
  const shoulder = (side ? 4.4 + l.shoulders * 0.3 : 6 + l.shoulders) + wide + l.girth * 0.3, waist = (side ? 3.8 + l.girth * 0.9 : 4.6 + l.girth) + wide * 0.9, hem = robe ? foot - 1 : l.outfit === 'coat' ? foot - 6 : hip + 5;
  const front = side ? 3 : 0, skirt = robe ? (side ? 6 : 8) + wide + l.girth * 0.7 : waist + (l.outfit === 'coat' ? 2.6 : 2);
  // The skirt of whatever it is, then the chest over it.
  p.layer = 8;
  const bottom = (x: number): number => hem - (rags ? ((Math.round(x) * 7) % 5) * 1.2 : 0) + (robe && Math.abs(x) > skirt - 2 ? -1 : 0);
  for (let y = hip - 1; y <= hem; y++) {
    const k = (y - hip + 1) / (hem - hip + 1), half = waist + (skirt - waist) * k ** 0.8, x0 = cx + (robe ? step * k * (side ? 1.4 : 0.7) : 0);
    for (let x = Math.ceil(x0 - half); x <= x0 + half; x++) { const u = (x - x0) / half; if (y <= bottom(x - x0)) p.dot(x, y, c, 0.52 - u * 0.2 + Math.sin(u * 7 + 0.8 + step * 0.5) * 0.15 * Math.min(1, k * 2) - (k < 0.12 ? 0.16 : 0)); }
  }
  if (robe) for (let x = Math.ceil(-skirt); x <= skirt; x++) for (let i = 0; i < 2; i++) if (p.filled(Math.round(cx + x + step), hem - i)) p.dot(cx + x + step, hem - i, trim, i === 1 ? 0.7 : 0.4);
  p.layer = 9;
  for (let y = chest; y < hip; y++) {
    const k = (y - chest) / (hip - chest), half = k < 0.18 ? shoulder - 1.6 + (k / 0.18) * 1.6 : shoulder + (waist - shoulder) * ((k - 0.18) / 0.82) ** 0.8, x0 = top + (cx - top) * k;
    for (let x = Math.ceil(x0 - half); x <= x0 + half; x++) { const u = (x - x0) / half; p.dot(x, y, c, 0.56 - u * 0.22 - k * 0.12); }
  }
  if (!rags && !robe) { p.tintLine(top - 2, hip - 4, top - 4, hip - 2, -1); p.tintLine(top + 3, hip - 5, top + 4, hip - 3, -1); }
  if (rags) { for (let i = 0; i < 8; i++) p.tint(cx - 5 + ((i * 7) % 11), chest + 2 + ((i * 5) % 15), -1.4); for (let i = 0; i < 6; i++) p.dot(cx - 5 + ((i * 5) % 11), chest + 1 + ((i * 4) % 9), 'foliage-2', 0.3); p.oval(top + 2, chest + 5, 1.6, 2, l.skin, -0.1); }
  if (l.body === 'skeleton' && rags && !up) { p.layer = 10; p.rect(top - 4 + front, chest + 1, 8, 9, '#141018', 0.2); for (let i = 0; i < 4; i++) p.line(top - 4 + front, chest + 2 + i * 2, top + 3 + front, chest + 2 + i * 2, l.skin, 0.8 - i * 0.12); p.line(top + front, chest + 1, top + front, chest + 10, l.skin, 0.6); }
  if (!up) switch (l.outfit) {
    case 'coat':
      for (let y = chest + 1; y <= hem; y++) { const k = (y - chest) / (hem - chest), w = 1.2 + k * 1.6; for (let x = Math.ceil(front - w); x <= front + w; x++) p.dot(top * (1 - k) + cx * k + x, y, y > hip ? l.legs : trim, x < front ? 0.55 : 0.4); p.tint(top * (1 - k) + cx * k + front - w - 1, y, 1); p.tint(top * (1 - k) + cx * k + front + w + 1, y, -1); }
      if (!side) { p.tintLine(top - 5, chest + 1, top - 2, chest + 5, 1.2); p.tintLine(top + 4, chest + 1, top + 2, chest + 5, 1); for (const y of [4, 8]) p.dot(top - 3, chest + y, 'gold', 0.8); } break;
    case 'robe': for (let y = chest; y < hem - 1; y++) for (const x of [0, 1]) p.dot(top + front + x - 0.5, y, trim, x ? 0.4 : 0.66); if (!side) for (let i = 0; i < 4; i++) { p.dot(top - 4 + i, chest + 1 + i, trim, 0.7); p.dot(top + 4 - i, chest + 1 + i, trim, 0.5); } break;
    case 'dress': { p.layer = 10; for (let y = chest + 5; y < hem - 4; y++) { const k = (y - chest - 5) / (hem - chest - 9), w = y < hip ? 2.6 : 3 + k * 2.4; for (let x = Math.ceil(front - w); x <= front + w; x++) p.dot(cx + x, y, trim, 0.7 - (x > 1 ? 0.2 : 0) - (y > hip && (x + 12) % 3 === 0 ? 0.2 : 0)); } p.line(top - 3 + front, chest + 1, top - 2 + front, chest + 5, trim, 0.7); if (!side) p.line(top + 3, chest + 1, top + 2, chest + 5, trim, 0.5); break; }
    case 'tunic': p.poly([[top - 2.4 + front, chest], [top + 2.4 + front, chest], [top + front, chest + 5]], trim, 0.6); p.tintLine(top + front, chest + 5, top + front, hip - 2, -1); for (let x = Math.ceil(-skirt) + 1; x < skirt; x++) if (p.filled(cx + x, hem)) p.dot(cx + x, hem, trim, 0.5); break;
    default:
  }
  if (l.outfit === 'armour') {
    p.layer = 10; const half = shoulder - 0.4;
    for (let y = chest; y < chest + 9; y++) { const k = (y - chest) / 9, w = half - k * 1.2, x0 = top + (cx - top) * k * 0.6; for (let x = Math.ceil(x0 - w); x <= x0 + w; x++) { const u = (x - x0) / w; p.dot(x, y, 'metal', 0.6 - u * 0.3 - k * 0.14 + (Math.abs(u + 0.4) < 0.16 ? 0.2 : 0)); } }
    p.tintLine(cx - 5, chest + 8, cx + 5, chest + 8, -1.4); if (!up) { p.tintLine(top + front, chest + 2, top + front, chest + 8, -1); p.tintLine(top + front - 1, chest + 2, top + front - 1, chest + 7, 1); for (let i = 0; i < 3; i++) p.dot(top + front - 1 + i, chest, 'gold', 0.8); }
    p.tintLine(cx - 4, hip + 2, cx - 5, hem, -1); p.tintLine(cx + 1, hip + 2, cx + 1, hem, -1); for (let x = Math.ceil(-skirt) + 1; x < skirt; x++) if (p.filled(cx + x, hem)) p.dot(cx + x, hem, trim, 0.6);
  }
  if (l.outfit !== 'dress' && !rags) { p.layer = 12; for (let y = hip - 2; y < hip; y++) for (let x = Math.ceil(-waist); x <= waist; x++) p.dot(cx + x, y, 'leather', y === hip - 2 ? 0.5 : 0.3); if (!up) { p.rect(cx - 1 + front, hip - 2, 2, 2, 'gold', 0.8); if (!robe) { p.layer = 13; p.oval(cx - (side ? 2 : 4), hip + 1.6, 2, 2.2, 'leather', 0); } } }
}

/** A goblin's ears, longer than they need to be, and the nose to go with them. */
function ears(p: Pix, l: Look, { side, up }: Pose, x: number, y: number): void {
  const was = p.layer, s = l.skin;
  p.layer = 20;
  for (const k of side ? [-1] : [-1, 1]) p.poly([[x + k * (side ? 1 : 5), y - 2], [x + k * (side ? 11 : 13), y - 5], [x + k * (side ? 3 : 5.4), y + 3]], s, k < 0 ? 0.55 : 0.4);
  p.layer = was;
  if (side) { p.dot(x + 7, y + 2, s, 0.7); p.dot(x + 8, y + 3, s, 0.6); p.dot(x + 7, y + 3, s, 0.5); p.dot(x + 9, y + 3, s, 0.4); } else if (!up) { p.rect(x - 1, y + 2, 2, 2, s, 0.75); p.dot(x - 2, y + 3, s, 0.3); p.dot(x + 1, y + 3, s, 0.3); }
}

/** Bare bone: deep sockets with a light in them, a hole for a nose, and too many teeth. */
function skull(p: Pix, l: Look, { side, up, hurt }: Pose, x: number, y: number): void {
  if (up) { p.tintLine(x - 1, y - 5, x + 1, y - 2, -1.4); return; }
  const ey = y + 1, dark = '#141018';
  const socket = (ex: number): void => { p.rect(ex - 1, ey - 2, 3, 4, dark, 0.2); if (!hurt) p.rect(ex, ey - 1, 1, 2, '!ghost', 0.85); };
  if (side) { socket(x + 3); p.rect(x + 6, ey + 2, 1, 2, dark, 0.2); }
  else { socket(x - 3); socket(x + 3); p.rect(x, ey + 2, 1, 2, dark, 0.2); }
  for (let i = side ? 0 : -3; i <= (side ? 5 : 3); i++) p.dot(x + i, y + 6, (i & 1) !== 0 ? dark : l.skin, (i & 1) !== 0 ? 0.2 : 0.95);
}

/** A blank white mask, with two slits to look out of. */
function mask(p: Pix, { side, up }: Pose, x: number, y: number): void {
  if (up) return;
  const ey = y + 1, dark = '#141018';
  p.layer = 22; p.oval(x + (side ? 2.4 : 0), y + 1, side ? 4.6 : 6, 7, 'cloth-white', 0.24);
  for (const k of side ? [1] : [-1, 1]) { const ex = side ? x + 4 : x + k * 3; p.line(ex - 1, ey + (k < 0 ? 0 : 1), ex + 1, ey + (k < 0 ? 1 : 0), dark, 0.2); p.dot(ex, ey + 1, dark, 0.2); p.dot(ex, ey + 3, 'cloth-red', 0.5); p.dot(ex, ey + 4, 'cloth-red', 0.4); }
}

function head(p: Pix, l: Look, o: Pose): void {
  const x = o.cx + o.lean, y = o.head + (l.build === 'old' ? 1 : 0), { side, up } = o, s = l.skin, drowned = DEAD.has(l.body);
  p.layer = 17; p.rect(x - 2, y + 4, side ? 4 : 5, 4, s, 0.3);
  p.layer = 21;
  // The jaw: how wide, and how far down.
  const [jw, jh] = ({ oval: [5, 0], round: [5.9, -0.4], square: [6, 0.4], long: [4.8, 1], heart: [4.2, 0], gaunt: [4.4, 1] } as const)[l.face];
  if (side) { p.oval(x, y - 0.4, 6.2, 6.4, s, 0.02); p.oval(x + 1.6, y + 3 + jh * 0.6, jw - 0.8, 3.4, s, 0); if (l.nose === 'hooked' || l.nose === 'long') { p.dot(x + 7, y + 3, s, 0.6); p.dot(x + 8, y + 3, s, 0.6); } p.dot(x + 7, y + 2, s, 0.7); p.dot(x + 6, y + 3, s, 0.5); }
  else { p.oval(x, y - 0.6, 6.4, 6.2, s, 0.05); p.oval(x, y + 2.4 + jh * 0.6, jw, 4.2 + jh * 0.4, s, 0.05); }
  if (l.body === 'goblin') ears(p, l, o, x, y);
  if (l.body === 'skeleton') skull(p, l, o, x, y);
  else if (l.mark === 'mask') mask(p, o, x, y);
  else if (!up) {
    const ey = y + 1, dark = '#241a24';
    const eye = (ex: number, inner: number): void => {
      if (o.hurt) { p.line(ex, ey + 1, ex + inner, ey + 1, dark, 0.3); p.dot(ex + inner, ey, dark, 0.3); return; }
      if (drowned) { p.rect(Math.min(ex, ex + inner), ey, 2, 2, '!ghost', 0.8); p.line(ex, ey - 1, ex + inner, ey - 1, dark, 0.1); return; }
      p.line(ex, ey - 1, ex + inner, ey - 1, dark, 0.2); p.rect(ex, ey, 1, 2, dark, 0.2); p.dot(ex + inner, ey, 'cloth-white', 0.95); p.dot(ex + inner, ey + 1, l.eyes, 0.75);
    };
    if (side) { eye(x + 4, -1); p.dot(x + 5, y + 5, s, 0.3); p.dot(x + 4, y + 5, s, 0.3); }
    else { eye(x - 3, 1); eye(x + 3, -1); p.dot(x, y + 3, s, 0.3); p.line(x - 1, y + 5, x + 1, y + 5, s, o.hurt ? 0.1 : 0.3); if (!drowned) { p.tint(x - 4, y + 3, -0.5); p.tint(x + 4, y + 3, -0.5); } }
    if (l.glasses) for (const g of side ? [x + 3.5] : [x - 3, x + 3]) { for (const [dx, dy] of [[-2, 0], [-2, 1], [2, 0], [2, 1], [-1, 2], [0, 2], [1, 2], [-1, -1], [0, -1], [1, -1]] as const) p.dot(g + dx, ey + dy, 'gold', dy < 0 ? 0.9 : 0.6); }
    if (l.beard) {
      p.layer = 22; const bx = x + (side ? 2.4 : 0);
      p.oval(bx, y + 5.4, side ? 4.2 : 5.2, 4.6, l.hair, 0.02, (X, Y) => Y > y + 3.4 + (Math.abs(X - bx) > 3.4 ? -3 : 0)); p.line(bx - 1, y + 5, bx + 1, y + 5, dark, 0.3); for (const k of [-2, 1]) p.tintLine(bx + k, y + 7, bx + k, y + 9, -1);
    }
  }
  if (!HAIRY(l)) return;
  const h = l.hair, st = l.hairStyle;
  p.layer = 23;
  // The cap: where the face shows through depends on which way they look and how they wear it.
  p.oval(x - (side ? 0.8 : 0), y - 1.8, 7.3, 7, h, 0.03, (X, Y) => {
    const u = X - x, v = Y - y;
    if (up) return v < 5;
    if (side) return u < -0.5 ? v < 4 : v < (u < 2 ? 0 : -2.4);
    return v < (Math.abs(u) > 4.6 ? 2 : -2 - (Math.abs(u + 1.6) < 1.3 ? 1.6 : 0));
  });
  if (!up) {
    // Locks that fall over the brow, each its own shape so that the line falls between them.
    const locks: readonly (readonly [number, number, number, number, number, number])[] = side
      ? [[-1, -6, 4, -6, 5, -1.6], [0, -6, 2, -4, 1.4, 1]] : st === 'bun' || st === 'braid' || l.hat === 'veil'
        ? [[0, -7, -5, -6, -5.6, 1], [0, -7, 5, -6, 5.6, 1]] : [[2, -7, -4, -7, -5.6, 2], [1, -7, -1, -5, -2.4, -1.4], [1, -7, 3, -5, 2.6, -1.2], [2, -7, 6, -6, 5.8, 2]];
    locks.forEach(([ax, ay, bx, by, ex, ey], i) => { p.layer = 23 + (i % 2); p.curve([x + ax, y + ay], [x + bx, y + by], [x + ex, y + ey], 2, 0.6, h, 0.05); });
  }
  if (st === 'shaggy') for (let i = 0; i < 7; i++) { const g = Math.PI * (1.02 + (i / 6) * 0.96); p.layer = 25; p.curve([x + Math.cos(g) * 4, y - 2 + Math.sin(g) * 4], [x + Math.cos(g) * 7, y - 2 + Math.sin(g) * 7], [x + Math.cos(g) * 9 + (i % 2 ? 1 : -1), y - 1.4 + Math.sin(g) * 8.6], 2, 0.3, h, 0.04); }
  if (st === 'curly') for (let i = 0; i < 11; i++) { const g = Math.PI * (0.92 + (i / 10) * 1.16); p.layer = 25 + (i % 3); p.oval(x + Math.cos(g) * 6.4, y - 1 + Math.sin(g) * 6.2, 2.5, 2.3, h, 0.05); }
  if (st === 'bun') { p.layer = 25; p.oval(x - (side ? 5 : 0), y - (side ? 6 : 9), 3.4, 3, h, 0.06); }
  p.layer = 25; if (st !== 'curly') for (const [dx, dy] of [[-4, -5], [-3, -6], [-2, -6], [-1, -7]] as const) p.tint(x + dx, y + dy, 1);
}

function hat(p: Pix, l: Look, o: Pose): void {
  const c = l.hatColor || l.color, { side, up } = o, x = o.cx + o.lean, y = o.head + (l.build === 'old' ? 1 : 0);
  p.layer = 28;
  switch (l.hat) {
    case 'hood':
      p.oval(x - (side ? 1 : 0), y - 1.4, 8, 8.2, c, 0.02, (X, Y) => up || (side ? X < x + 2 || Y < y - 4 : ((X - x) / 5.4) ** 2 + ((Y - y - 1) / 5.6) ** 2 > 1)); p.curve([x - 6, y + 5], [x, y + 10], [x + 6, y + 5], 2.4, 2.4, c, -0.02); break;
    case 'veil':
      if (side) { p.curve([x + 1, y - 5], [x - 6, y - 4], [x - 7 - o.step, y + 14], 4, 3.4, c, 0.02); p.oval(x - 0.8, y - 2, 7.6, 7, c, 0.08, (X, Y) => X < x + 0.5 || Y < y - 3.6); p.tintLine(x - 5, y + 1, x - 7, y + 13, -1); }
      else if (up) { p.oval(x, y - 1, 7.8, 8, c, 0.06); p.tube(x, y + 1, y + 16, 7.2, 8.6, c, 0.02); for (const k of [-4, 0, 4]) p.tintLine(x + k, y + 4, x + k * 1.3, y + 16, -1); }
      else { for (const k of [-1, 1]) p.curve([x + k * 5, y - 4], [x + k * 7.6, y + 4], [x + k * 7.4, y + 14], 2.4, 2.2, c, k < 0 ? 0.05 : -0.08); p.oval(x, y - 1.6, 7.8, 7.6, c, 0.08, (_X, Y) => Y < y - 3.6); p.tintLine(x - 5, y - 4, x + 5, y - 4, -1); }
      break;
    case 'wide': case 'pointed': {
      const tall = l.hat === 'pointed'; p.oval(x, y - 3, 11.4, 3.2, c, -0.04); p.tintLine(x - 9, y - 1, x + 8, y - 1, -1); p.layer = 29;
      if (tall) p.curve([x, y - 5], [x + 1, y - 11], [x - (side ? 6 : 5), Math.max(y - 15, 3)], 5.8, 0.9, c, 0.04); else { p.tube(x, y - 10, y - 4, 4.6, 5.8, c, 0.05); p.oval(x, y - 10, 4.6, 1.6, c, 0.14); p.tintLine(x - 1, y - 9, x - 1, y - 6, -1); }
      p.layer = 30; for (let i = -5; i <= 5; i++) { p.dot(x + i, y - 4.4 + (Math.abs(i) < 3 ? 0.6 : 0), l.accent, i < 0 ? 0.7 : 0.4); p.dot(x + i, y - 5.4 + (Math.abs(i) < 3 ? 0.6 : 0), l.accent, i < 0 ? 0.8 : 0.5); } if (tall && !up) p.dot(x + (side ? 2 : 0), y - 4.4, 'cloth-white', 0.95);
      break;
    }
    case 'cap': p.oval(x, y - 4, 7.8, 4.8, c, 0.06, (_X, Y) => Y < y - 1.8); if (!up) { p.layer = 29; p.oval(x + (side ? 4 : 0), y - 2, side ? 5 : 6.4, 1.5, c, -0.12); } p.dot(x - 1, y - 9, c, 0.9); break;
    case 'helm':
      p.oval(x, y - 1.6, 7.8, 8, 'metal', 0, (X, Y) => up || Y < y - 1.6 || (side ? X < x + 0.5 : Math.abs(X - x) > 4.8)); p.tintLine(x - 7, y - 2, x + 7, y - 2, -1); if (!up) p.rect(side ? x + 6 : x, y - 2, 1, 5, 'metal', 0.7);
      p.layer = 29; if (side) p.curve([x + 3, y - 9], [x - 4, y - 12], [x - 8, y - 4], 1.4, 2, l.accent, 0.04); else p.tube(x, Math.max(y - 12, 2), y - 4, 1.4, 1.4, l.accent, 0.08); break;
    case 'circlet': p.line(x - 6, y - 3, x + 6, y - 3, 'gold', 0.7); if (!up) p.oval(x + (side ? 4 : 0), y - 3, 1.4, 1.4, l.accent, 0.3); break;
    default:
  }
}

function shield(p: Pix, l: Look, [x, y]: Spot, o: Pose): void {
  p.layer = o.up ? 3 : o.side ? 6 : 16;
  if (o.side) p.layer = 15;
  const half = o.side ? 4 : 5, m = l.accent;
  for (let v = -7; v <= 7; v++) { const w = v < 1 ? half : half * Math.sqrt(Math.max(0, 1 - ((v - 1) / 6.6) ** 2)); for (let u = Math.ceil(-w); u <= w; u++) { const rim = v === -7 || Math.abs(u) > w - 1; p.dot(x + u, y + v, rim ? 'metal' : m, rim ? (u < 0 || v < -5 ? 0.8 : 0.4) : u < 1 && v < 2 ? 0.7 : 0.5); } }
  if (!o.up) { p.line(x, y - 4, x, y + 4, 'metal', 0.85); p.line(x - 2, y - 1, x + 2, y - 1, 'metal', 0.85); }
}

function weapon(p: Pix, l: Look, [x, y]: Spot, o: Pose): void {
  if (l.weapon === 'none') return;
  const { side, up, swing } = o, k = side || up ? 1 : -1;
  p.layer = up ? 4 : 13;
  // Which way it points: low and forward at rest, back over the shoulder when ready, straight out in the blow.
  const [dx, dy] = swing === 2 ? (side ? [1, -0.08] : [k * 0.5, up ? -0.9 : 0.85]) : swing === 1 ? (side ? [-0.45, -0.9] : [k * 0.35, -0.94]) : side ? [0.72, 0.62] : [k * 0.42, 0.86];
  const at = (n: number, across = 0): Spot => [x + dx * n - dy * across, y + dy * n + dx * across];
  const shaft = (from: number, to: number, m = 'wood'): void => { const a = at(from), b = at(to); p.line(a[0], a[1], b[0], b[1], m, 0.5, 2); };
  const blade = (from: number, long: number): void => {
    for (let n = from; n <= from + long; n += 0.5) for (const [across, lum] of n > from + long - 2 ? [[0, 0.95]] as const : [[-0.6, 0.95], [0.5, 0.55]] as const) { const q = at(n, across); p.dot(q[0], q[1], 'metal', lum); }
    const a = at(from - 0.6, -2.6), b = at(from - 0.6, 2.6); p.line(a[0], a[1], b[0], b[1], 'gold', 0.6); const e = at(-1.8); p.dot(e[0], e[1], 'gold', 0.8);
  };
  switch (l.weapon) {
    case 'sword': blade(2.4, swing === 0 ? 14 : 11.5); break;
    case 'dagger': blade(2, 7); break;
    case 'spear': {
      // Held upright, it stops short of the top of the cell, and thrust out, of the side.
      const rest = swing === 0, tip = rest ? Math.min(22, y - 9) : side && swing === 2 ? Math.min(8, CELL.w - 9 - x) : 8, hx = rest ? 0.12 * k : dx, hy = rest ? -0.99 : dy, q = (n: number): Spot => [x + hx * n, y + hy * n], a = q(rest ? -11 : -14), b = q(tip);
      p.line(a[0], a[1], b[0], b[1], 'wood', 0.5, 2); for (let n = 0; n < 7; n++) { const c = q(tip + n), w = n < 2 ? n : (7 - n) * 0.45; for (let i = -Math.round(w); i <= Math.round(w); i++) p.dot(c[0] + hy * -i, c[1] + hx * i, 'metal', i <= 0 ? 0.92 : 0.5); }
      break;
    }
    case 'mace': case 'hammer': {
      if (l.weapon === 'hammer' && swing === 0) {
        // Carried upright: hanging down, a short hammer reads as a foot. The head stays inside the cell.
        const cx = Math.max(8, Math.min(CELL.w - 9, x + k * 1.5)), cy = Math.max(6, y - 13);
        p.line(x, y + 4, cx, cy, 'wood', 0.5, 2); p.limb(cx - 4, cy, cx + 4, cy, 2.8, 2.8, 'metal', 0);
        break;
      }
      // The head stays inside the cell, however broad the shoulders or long the reach.
      const half = l.weapon === 'mace' ? 6 : 4 + Math.abs(dy) * 4, n = Math.min(11, ((dx > 0 ? CELL.w - 1 - x : x) - half) / Math.abs(dx));
      shaft(-2, n - 2); const c = at(n);
      if (l.weapon === 'mace') { p.oval(c[0], c[1], 3.6, 3.6, 'metal', 0); for (const [i, j] of [[-4, 0], [4, 0], [0, -4], [0, 4], [3, -3], [-3, 3], [-3, -3], [3, 3]] as const) p.dot(c[0] + i, c[1] + j, 'metal', 0.85); }
      else { const a = at(n, -4), b = at(n, 4); p.limb(a[0], a[1], b[0], b[1], 2.6, 2.6, 'metal', 0); }
      break;
    }
    case 'staff': {
      const rest = swing === 0, hx = rest ? 0 : dx, hy = rest ? -1 : dy, q = (n: number): Spot => [x + hx * n, y + hy * n], a = q(rest ? -11 : -8), b = q(rest ? 17 : 10), c = q(rest ? 20 : 13);
      p.line(a[0], a[1], b[0], b[1], 'wood', 0.55, 2); p.curve([b[0] - 3, b[1] - 1], [b[0], b[1] + 3], [b[0] + 4, b[1] - 1], 1, 0.6, 'gold', 0.1);
      p.layer++; p.oval(c[0] + 0.5, c[1], 2.7, 2.7, swing === 2 ? '!lamp' : l.accent, 0.12); p.dot(c[0] - 0.6, c[1] - 1, swing === 2 ? '!cloth-white' : 'cloth-white', 0.95); break;
    }
    case 'lantern': p.line(x, y, x, y + 2, 'metal', 0.4); p.rect(x - 2, y + 2, 5, 2, 'gold', 0.7); p.rect(x - 2, y + 4, 5, 5, '!lamp', 0.75); p.rect(x - 0.5, y + 5, 2, 3, '!cloth-white', 0.95); p.rect(x - 2, y + 9, 5, 1, 'gold', 0.4); break;
    case 'bow': p.curve([x - 2 * k, y - 10], [x + 6 * k, y], [x - 2 * k, y + 10], 1, 1, 'wood', 0.08); p.line(x - 2 * k, y - 10, x - (swing === 1 ? 6 * k : 2 * k), y, 'cloth-white', 0.7); p.line(x - (swing === 1 ? 6 * k : 2 * k), y, x - 2 * k, y + 10, 'cloth-white', 0.7); break;
    default:
  }
}

// --- Portraits ------------------------------------------------------------------------------------------------------

export const PORTRAIT = 72;
const INK = '#1c141e', LIP = '#8a3038';

/** Drawn turned a little to the viewer's right: `fx` is the middle of the face, `cx` the middle of the skull. */
interface Bust { cx: number; fx: number; y: number; wide: number; drowned: boolean; bones: Bones }

/** The outline of a face: half widths at the temple and the jaw, how far down the chin is, and how blunt it is, from 0 to 1. */
interface Bones { temple: number; jaw: number; chin: number; blunt: number; hollow: boolean }
const BONES: Readonly<Record<Look['face'], Bones>> = {
  oval: { temple: 14.6, jaw: 8.6, chin: 19, blunt: 0.35, hollow: false }, round: { temple: 15.4, jaw: 12, chin: 18, blunt: 0.4, hollow: false },
  square: { temple: 15, jaw: 12.4, chin: 20, blunt: 0.85, hollow: false }, long: { temple: 13.8, jaw: 9.6, chin: 22, blunt: 0.55, hollow: false },
  heart: { temple: 15, jaw: 6.6, chin: 18.6, blunt: 0.2, hollow: false }, gaunt: { temple: 13.6, jaw: 8, chin: 21.6, blunt: 0.45, hollow: true },
};

export function portraitOf(l: Look, pal: Palette): Image {
  const p = new Pix(PORTRAIT, PORTRAIT);
  if (!HUMAN.has(l.body)) return creature(l, 'down', 0, 1.45, p).finish(pal);
  const b: Bust = { cx: 35, fx: 37.5, y: (l.build === 'old' ? 35 : l.build === 'small' ? 37 : 33) + (l.hat === 'pointed' || l.hat === 'wide' ? 3 : 0) - Math.round(l.tall * 0.5) + Math.round(l.stoop * 0.6), bones: BONES[l.face], wide: (l.build === 'broad' ? 3 : l.build === 'slim' ? -2 : l.build === 'small' ? -3 : 0) + l.shoulders * 2 + l.girth * 0.8, drowned: DEAD.has(l.body) };
  behindBust(p, l, b);
  clothes(p, l, b);
  if (l.body === 'skeleton') bareSkull(p, l, b); else if (l.mark === 'mask') blankMask(p, l, b); else face(p, l, b);
  if (l.body === 'goblin') goblinBust(p, l, b);
  if (HAIRY(l)) fringe(p, l, b);
  portraitHat(p, l, b);
  return p.finish(pal);
}

function behindBust(p: Pix, l: Look, { cx, y, wide }: Bust): void {
  const h = l.hair;
  p.layer = 1;
  if (l.cape !== '') { p.poly([[cx - 17 - wide, 56], [cx + 18 + wide, 56], [cx + 33 + wide, 72], [cx - 32 - wide, 72]], l.cape, (x) => 0.42 + Math.sin(x * 0.55) * 0.12 - (x - cx) * 0.004); p.layer = 2; p.curve([cx - 18, 60], [cx, 52], [cx + 20, 60], 4, 4, l.cape, 0.02); }
  if (!HAIRY(l)) return;
  if (l.hairStyle === 'long') for (const [i, k] of [-15, 15, -10, 10, -4, 4].entries()) { p.layer = 3 + i; p.curve([cx + k * 0.7, y - 8], [cx + k * 1.35, y + 8], [cx + k * 1.15 + (i % 2 ? 1 : -2), 68 - (i % 3) * 2], 6, 1.6, h, -0.1); }
  if (l.hairStyle === 'ponytail') { for (const [i, k] of [3, 0, -2].entries()) { p.layer = 3 + i; p.curve([cx - 12, y - 14], [cx - 27 + k, y - 10], [cx - 23 + k * 2, y + 24 - i * 3], 5, 0.8, h, 0.02 - i * 0.03); } p.layer = 7; p.oval(cx - 14, y - 13, 3, 3.6, l.accent, 0.04); }
  if (l.hairStyle === 'braid') { p.layer = 3; p.oval(cx, y + 1, 17, 16, h, -0.2); }
}

function clothes(p: Pix, l: Look, { cx, y, wide }: Bust): void {
  const c = l.color, t = l.accent, w = 23 + wide;
  p.layer = 10;
  // Shoulders slope from the neck; the far one is a little lower and in shade.
  const top = (x: number): number => { const u = Math.abs(x - cx) / w; return 55 + u ** 1.6 * 9 + (u > 0.88 ? (u - 0.88) * 60 : 0) + (x > cx ? 1 : 0); };
  for (let x = Math.ceil(cx - w - 3); x <= cx + w + 3; x++) for (let Y = Math.round(top(x)); Y < 72; Y++) { const u = (x - cx) / w; p.dot(x, Y, c, 0.6 - u * 0.24 - (Y - top(x)) * 0.008); }
  for (const [x0, y0, x1, y1] of [[-15, 63, -13, 71], [14, 63, 12, 71], [-20, 66, -21, 71], [8, 64, 6, 70]] as const) p.tintLine(cx + x0, y0, cx + x1, y1, -1);
  // The neck, with the shadow of the jaw across it.
  p.layer = 11; const n = 6.4 + wide * 0.4 + (l.face === 'gaunt' ? -0.8 : 0);
  for (let Y = y + 10; Y < 61; Y++) { const half = n + Math.max(0, Y - 55) * 0.8; for (let x = Math.ceil(cx - half); x <= cx + half; x++) p.dot(x, Y, l.skin, Y < y + 20 - (x - cx) * 0.2 ? 0.3 : 0.5 - (x > cx + 3 ? 0.2 : 0)); }
  if (l.build === 'old') { p.tintLine(cx - 3, y + 19, cx - 2, 59, -1); p.tintLine(cx + 3, y + 19, cx + 2, 59, -1); }
  p.layer = 12;
  const collar = (m: string, r: number, bias = 0): void => { p.curve([cx - 10, 53], [cx - 7, 62], [cx + 1, 66], r, r, m, 0.04 + bias); p.layer++; p.curve([cx + 11, 54], [cx + 8, 62], [cx + 1, 66], r, r, m, -0.08 + bias); };
  switch (l.outfit) {
    case 'armour':
      p.poly([[cx - 14, 61], [cx - 9, 57], [cx + 10, 57], [cx + 15, 61], [cx + 16, 72], [cx - 15, 72]], 'metal', (x) => (x < cx - 8 ? 0.7 : x < cx - 5 ? 0.92 : x < cx + 3 ? 0.7 : x < cx + 10 ? 0.5 : 0.3)); p.tintLine(cx + 1, 62, cx + 1, 71, -2); p.tintLine(cx, 62, cx, 71, 1);
      p.layer = 13; p.curve([cx - 11, 55], [cx, 63], [cx + 12, 56], 2.4, 2.4, t, 0.05);
      for (const k of [-1, 1]) { const sx = cx + k * (20 + wide); for (const [i, r] of [10, 8].entries()) { p.layer = 14 + i; p.oval(sx + k * i * -0.5, 66 - i * 3, r, r * 0.78, 'metal', (k < 0 ? 0.06 : -0.12) + i * 0.02); p.tintLine(sx - r * 0.8, 68 - i * 3, sx + r * 0.8, 68 - i * 3, -1); } p.dot(sx - 4, 65, 'gold', 0.9); p.dot(sx + 4, 65, 'gold', 0.6); }
      break;
    case 'coat': for (let i = 0; i < 16; i++) for (let x = -5; x <= 5; x++) if (Math.abs(x) < 1.5 + (15 - i) * 0.26) p.dot(cx + 1 + x, 56 + i, l.legs, x > 1 ? 0.3 : 0.5); for (const k of [-1, 1]) { p.layer++; p.poly([[cx + k * 6, 54], [cx + k * 12, 56], [cx + k * 14, 65], [cx + 1 + k * 2, 72], [cx + 1 + k * 1, 70]], t, (x) => (x < cx - 8 ? 0.7 : x < cx ? 0.55 : 0.4)); } p.dot(cx - 9, 69, 'gold', 0.9); p.dot(cx - 8, 69, 'gold', 0.6); break;
    case 'robe': collar(t, 1.7); p.layer++; p.oval(cx + 1, 66, 3, 3.2, 'gold', 0.08); p.oval(cx + 1, 66, 1.4, 1.6, 'cloth-red', 0.2); for (let Y = 70; Y < 72; Y++) p.rect(cx - 1, Y, 4, 1, t, 0.5); break;
    case 'dress': collar(t, 2.2); p.layer++; for (const k of [-1, 1]) for (let i = 0; i < 6; i++) p.oval(cx + 1 + k * (12 - i * 0.6), 60 + i * 2.4, 2, 1.8, t, k < 0 ? 0.06 : -0.08); break;
    case 'rags': for (let i = 0; i < 26; i++) p.tint(cx - 20 + ((i * 11) % 41), 60 + ((i * 7) % 12), -1.2); p.poly([[cx - 9, 55], [cx + 9, 56], [cx + 2, 66], [cx - 2, 63]], l.skin, (x) => (x < cx ? 0.5 : 0.3)); for (let i = 0; i < 3; i++) p.curve([cx - 16 + i * 14, 58 + i], [cx - 13 + i * 14, 64], [cx - 17 + i * 15, 71], 1, 0.7, 'foliage-2', -0.04); break;
    default: collar(t, 1.5); p.tintLine(cx + 1, 68, cx + 1, 71, -2); for (const k of [-1, 1]) p.line(cx + 1, 66, cx + 1 + k * 3, 71, 'leather', 0.4);
  }
  if (l.cape !== '' && l.outfit === 'armour') { p.layer = 20; p.oval(cx - 14, 61, 2.6, 2.6, 'gold', 0.1); }
}

/** The portrait of bare bone. */
function bareSkull(p: Pix, l: Look, { cx, fx, y }: Bust): void {
  const s = l.skin, dark = '#141018', ey = y + 2;
  // The jaw hangs behind the teeth, and the dome sits over both.
  p.layer = 24; p.oval(cx + 0.6, y + 14, 8.6, 8.4, s, -0.14);
  p.layer = 25; p.oval(cx, y - 4, 16, 14.6, s, 0.08); p.oval(cx + 0.6, y + 5, 12.6, 8.4, s, 0.02);
  // The cheek bones, with the hollow under them.
  p.layer = 26; p.curve([fx - 13, ey + 6], [fx - 9, ey + 8.6], [fx - 5, ey + 7], 1.9, 1.4, s, 0.14); p.curve([fx + 11, ey + 6], [fx + 8, ey + 8.4], [fx + 5, ey + 7], 1.7, 1.3, s, 0);
  p.layer = 27;
  for (const [ex, rx] of [[fx - 6.6, 5], [fx + 5.8, 4.4]] as const) { p.oval(ex, ey + 1, rx, 5, dark, -0.2); p.oval(ex + 0.5, ey + 1.4, 1.9, 1.9, '!ghost', 0.3); p.dot(ex, ey + 1, '!cloth-white', 0.95); }
  p.poly([[fx - 0.6, ey + 5], [fx + 1.6, ey + 10], [fx - 2.6, ey + 10]], dark, 0.2);
  // Teeth, in two rows that do not quite meet.
  p.rect(fx - 7, y + 14, 14, 7, s, 0.9); p.line(fx - 7, y + 17, fx + 6, y + 17, dark, 0.2);
  for (let i = -7; i <= 7; i += 2) p.line(fx + i, y + 14, fx + i, y + 20, dark, 0.3);
  // A crack, from whatever it was that killed them.
  p.line(cx - 9, y - 15, cx - 6, y - 11, dark, 0.3); p.line(cx - 6, y - 11, cx - 8, y - 7, dark, 0.3); p.tintLine(cx - 5, y - 11, cx - 3, y - 9, -1.4);
}

/** The portrait of a blank white mask: slits for eyes, a painted tear under each, and no mouth. */
function blankMask(p: Pix, l: Look, { cx, fx, y }: Bust): void {
  const dark = '#141018', ey = y + 2, m = 'cloth-white';
  p.layer = 24; p.oval(cx, y + 2, 15.4, 18, l.skin, -0.3);
  p.layer = 25; p.oval(cx + 0.6, y - 1, 14.6, 16.4, m, 0.16); p.oval(cx + 1.4, y + 9, 10.6, 13, m, 0.12);
  p.layer = 26;
  for (const k of [-1, 1]) {
    const ex = fx + (k < 0 ? -6.6 : 6);
    p.poly([[ex - 5, ey + (k < 0 ? -2 : 2.4)], [ex + 5, ey + (k < 0 ? 2.4 : -2)], [ex + 3.4, ey + 3.6], [ex - 3.4, ey + 3.6]], dark, 0.2);
    p.dot(ex, ey + 2, `!${l.eyes}`, 0.9); p.dot(ex + 1, ey + 2, `!${l.eyes}`, 0.7);
    p.line(ex, ey + 6, ex, ey + 13, 'cloth-red', 0.5); p.dot(ex, ey + 14, 'cloth-red', 0.4);
    p.tintLine(ex - 4, ey - 6, ex + 4, ey - 6, -0.8);
  }
  p.tintLine(fx + 1, ey + 3, fx + 2, ey + 9, -1); p.tintLine(fx - 1, ey + 4, fx - 1, ey + 8, 1); p.tintLine(fx - 2, ey + 16, fx + 2, ey + 16, -0.8);
}

/** What a goblin's portrait has that a person's does not: ears out to the edge, and two teeth that will not stay in. */
function goblinBust(p: Pix, l: Look, { cx, fx, y }: Bust): void {
  const s = l.skin;
  for (const k of [-1, 1]) {
    p.layer = 22; p.poly([[cx + k * 11, y - 5], [cx + k * 33, y - 12], [cx + k * 24, y + 3], [cx + k * 12, y + 10]], s, (_x, Y) => (Y < y - 5 ? 0.62 : 0.42));
    p.layer = 23; p.poly([[cx + k * 13, y - 2], [cx + k * 28, y - 8.5], [cx + k * 20, y + 2], [cx + k * 13, y + 6]], 'flower', () => 0.25);
  }
  p.layer = 29;
  for (const k of [-1, 1]) p.poly([[fx + k * 4 - 1.5, y + 17], [fx + k * 4 + 1.5, y + 17], [fx + k * 4, y + 12]], 'cloth-white', () => 0.85);
}

function face(p: Pix, l: Look, b: Bust): void {
  const { cx, fx, y, drowned, bones } = b, s = l.skin, old = l.build === 'old', young = l.build === 'small', ey = y + 2;
  p.layer = 24; p.oval(cx - 14.6, y + 4, 3, 4.6, s, -0.04); p.tintLine(cx - 15, y + 2, cx - 14, y + 6, -1);
  // The skull, then the cheek and the jaw: planes of light, not one round ball.
  p.layer = 25;
  const T = bones.temple, jaw = bones.jaw + (l.build === 'broad' ? 0.8 : young ? 0.6 : 0), chin = Math.round(y + bones.chin - (young ? 1.4 : 0)), long = Math.round((bones.chin - 19) * 0.5);
  for (let Y = y - 17; Y <= chin; Y++) {
    const v = Y - y;
    let L: number, R: number;
    if (v < 4) { const h = Math.sqrt(Math.max(0, 1 - ((v - 4) / 22) ** 2)); L = cx - T * h; R = cx + (T + 0.4) * h - (v > -3 ? (v + 3) * 0.1 : 0); }
    else { const k = (v - 4) / (chin - y - 4), end = k < 0.55 ? 0 : ((k - 0.55) / 0.45) ** 2; const keep = 1 - bones.blunt * 0.75, s2 = k ** (0.8 + bones.blunt); L = cx - T + s2 * (T - jaw) + end * (jaw - 1.5) * keep; R = cx + T - 0.2 - s2 * (T - 0.2 - jaw) - end * (jaw - 3) * keep + k * 1.4; }
    for (let x = Math.ceil(L); x <= R; x++) {
      const u = (x - cx) / 15, turn = (x - fx) / 12;
      let lum = 0.56;
      if (u < -0.35 && v > -8 && v < 9) lum = 0.72;
      if (u > 0.62 || x > R - 2.5) lum = 0.3;
      if (v > 9 && turn > 0.5) lum = 0.3;
      if (Y > chin - 2) lum = 0.3;
      // Hollow cheeks, below the bone.
      if (bones.hollow && v > 7 && v < 14 && x < fx - 11 + (v - 7) * 0.9) lum -= 0.13;
      p.dot(x, Y, s, flat(lum) + (Math.abs(u - 0.6) < 0.07 ? -0.06 : 0));
    }
  }
  if (!drowned && !old && (l.face === 'round' || l.face === 'heart')) for (const [dx, w] of [[-10, 4], [6, 3]] as const) for (let i = 0; i < w; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2 === 0) p.dot(fx + dx + i, y + 9 + j, 'cloth-red', 0.85);
  // Nose: a lit bridge, its shadow, a tip and a nostril.
  const nose = l.nose, tip = ey + 7 + ({ straight: 0, small: -1, broad: 0, hooked: 1, long: 2 } as const)[nose] + (long > 0 ? 1 : 0);
  if (nose === 'small') { p.tintLine(fx + 2, tip - 2, fx + 2, tip, -1); p.tint(fx, tip - 1, 1); p.tint(fx + 1, tip - 1, 1); p.tintLine(fx, tip + 1, fx + 2, tip + 1, -1.4); }
  else {
    p.tintLine(fx + 2, ey + 1, fx + 3, tip - 1, -1); p.tint(fx + 3, tip - 2, -1); p.tintLine(fx, ey + 2, fx + 1, tip - 2, 0.9); p.tintLine(fx - 1, tip + 1, fx + 2, tip + 1, -1.6); p.tint(fx + 3, tip, -1);
    if (nose === 'broad') { p.tintLine(fx - 3, tip, fx - 3, tip + 1, -1); p.tint(fx + 4, tip, -1); p.tint(fx + 4, tip + 1, -1.6); p.tint(fx - 2, tip + 1, -1); p.tintLine(fx - 1, tip - 1, fx + 1, tip - 1, 1); }
    if (nose === 'hooked') { p.tintLine(fx + 3, ey + 2, fx + 4, ey + 4, -1); p.tintLine(fx - 1, ey + 2, fx, ey + 4, 1); p.tintLine(fx + 4, tip - 2, fx + 4, tip, -1); p.tint(fx + 1, tip + 2, -1.4); p.tint(fx + 2, tip + 2, -1); }
    if (nose === 'long') p.tint(fx + 1, tip, 1);
  }
  // Mouth, by manner.
  const my = y + 14 + long + (nose === 'hooked' || nose === 'long' ? 1 : 0), m = l.manner, line = drowned ? '#142028' : INK;
  const lips = m === 'grin' ? [[-5, -1], [-4, 0], [-3, 1], [-2, 1], [-1, 1], [0, 1], [1, 1], [2, 1], [3, 0], [4, -1]] : m === 'kind' ? [[-5, -1], [-4, 0], [-3, 0], [-2, 1], [-1, 1], [0, 1], [1, 1], [2, 0], [3, 0], [4, -1]]
    : m === 'sad' ? [[-4, 1], [-3, 0], [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [3, 1]] : m === 'nervous' ? [[-3, 0], [-2, 1], [-1, 0], [0, 0], [1, 1], [2, 0]] : [[-4, 0], [-3, 0], [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [3, 0]];
  for (const [dx, dy] of lips) p.dot(fx + dx!, my + dy!, dx === lips[0]![0] || dx === lips.at(-1)![0] ? line : drowned ? line : LIP, 0.2);
  if (m === 'grin') for (let i = -3; i < 3; i++) { p.dot(fx + i, my + 1, 'cloth-white', 0.9); p.dot(fx + i, my + 2, LIP, 0.3); }
  p.tintLine(fx - 2, my + 3, fx + 1, my + 3, -1);
  // Eyes: the near one is wider. A heavy lid, an iris that lightens downward, and a catch of light.
  const brow = drowned || (!HAIRY(l) && !l.beard) ? 'hair-grey' : l.hair;
  for (const k of [-1, 1]) {
    const near = k < 0, x = near ? fx - 10 : fx + 4, w = near ? 7 : 6, squint = l.gaze === 'narrow' ? 2 : l.gaze === 'round' ? -1 : l.gaze === 'heavy' || m === 'kind' || old ? 1 : 0;
    if (drowned) { p.oval(x + 3, ey + 1, 4, 3.6, '#0c1820', -0.2); p.oval(x + 3, ey + 1, 2, 2, '!ghost', 0.3); p.dot(x + 2, ey, '!cloth-white', 0.95); }
    else {
      p.rect(x, ey - 1 + squint, w, 5 - squint, 'cloth-white', 0.9); p.rect(x, ey - 1 + squint, w, 1, 'cloth-white', 0.5); p.dot(x, ey + 3, s, 0.5); p.dot(x + w - 1, ey + 3, s, 0.3); if (near) p.dot(x, ey - 1, INK, 0.2);
      const ix = near ? x + 2 : x + 1; for (let j = squint; j < 5; j++) for (let i = 0; i < 4; i++) if (!(j === 4 && (i === 0 || i === 3))) p.dot(ix + i, ey - 1 + j, l.eyes, j < 1 ? 0.1 : j < 3 ? 0.5 : 0.8); p.rect(ix + 1, ey + (squint > 0 ? 1 : 0), 2, 2, INK, 0.1); { const shine = ey - 1 + Math.max(squint, squint < 0 ? -1 : 0) + (squint < 0 ? 1 : 0); p.dot(ix, shine, 'cloth-white', 0.99); p.dot(ix + 1, shine, 'cloth-white', 0.99); } p.dot(ix + 3, ey + 2, 'cloth-white', 0.7);
      p.line(x + 1, ey - 3 + squint, x + w - 2, ey - 3 + squint, INK, 0.2); p.line(x, ey - 2 + squint, x + w - 1, ey - 2 + squint, INK, 0.2); p.dot(near ? x - 1 : x + w, ey - 1 + squint, INK, 0.2); p.tintLine(x + 1, ey + 4, x + w - 2, ey + 4, -1);
      p.tintLine(x + 1, ey - 5 + squint, x + w - 2, ey - 5 + squint, -0.8);
      if (l.gaze === 'heavy') { p.tintLine(x, ey - 4 + squint, x + w - 1, ey - 4 + squint, -1); p.tintLine(x + 1, ey + 5, x + w - 3, ey + 5, -0.8); }
    }
    // Brows carry most of the feeling: `inner` lifts or lowers the end by the nose.
    const inner = m === 'stern' ? 2 : m === 'nervous' || m === 'sad' ? -2 : m === 'kind' ? -1 : 0, a: Spot = near ? [x - 1, ey - 6] : [x + w, ey - 6], z: Spot = near ? [x + w - 1, ey - 7 + inner] : [x, ey - 7 + inner];
    p.curve(a, [(a[0] + z[0]) / 2, ey - 8.4 + inner / 2], z, 0.6 * l.brows, 1.15 * l.brows, brow, -0.16);
  }
  marks(p, l, b, ey, my);
  if (old) { for (const [x0, y0, x1, y1] of [[-8, -12, 4, -12], [-6, -9.6, 3, -9.6], [-10, 11, -7, 16], [7, 11, 6, 16], [-12, 5, -14, 7], [-9, 8, -5, 8], [5, 8, 8, 8]] as const) p.tintLine(fx + x0, y + y0, fx + x1, y + y1, -1); }
  if (l.glasses) for (const [gx, r] of [[fx - 7, 6.4], [fx + 6.6, 5.6]] as const) { p.oval(gx, ey + 0.6, r, 5.8, 'gold', 0.12, (X, Y) => ((X - gx) / (r - 1.2)) ** 2 + ((Y - ey - 0.6) / 4.6) ** 2 > 1); p.tintLine(gx - 3, ey - 2, gx - 4, ey, 1.5); if (gx > fx) p.line(fx - 1, ey, fx + 1, ey, 'gold', 0.8); }
  if (l.beard) {
    const y = b.y + long;
    p.layer = 27;
    for (const [i, q] of [[-13, 4, -14, 14, -7, 25], [13, 4, 14, 14, 9, 24], [-9, 12, -10, 20, -4, 28], [10, 12, 10, 20, 5, 28], [-4, 17, -4, 23, 0, 30], [4, 17, 4, 24, 2, 30]].entries()) { p.layer = 27 + (i >> 1); p.curve([fx + q[0]!, y + q[1]!], [fx + q[2]!, y + q[3]!], [fx + q[4]!, y + q[5]!], i < 2 ? 2.6 : 4.4, 1.4, l.hair, i % 2 ? -0.1 : 0.04); }
    p.layer = 31; for (const k of [-1, 1]) p.curve([fx - 0.5, y + 11.4], [fx + k * 5, y + 11], [fx + k * 9, y + 16], 2.2, 0.8, l.hair, k < 0 ? 0.1 : -0.02); p.line(fx - 2, y + 14.4, fx + 2, y + 14.4, LIP, 0.3);
  }
}

/** What a life has left on a face. */
function marks(p: Pix, l: Look, { cx, fx, y, bones }: Bust, ey: number, my: number): void {
  switch (l.mark) {
    case 'scar': p.line(fx - 11, ey + 5, fx - 7, ey + 12, l.skin, 0.95); p.line(fx - 10, ey + 5, fx - 6, ey + 12, LIP, 0.55); break;
    case 'freckles': for (const [dx, dy] of [[-10, 6], [-8, 7], [-6, 6], [-9, 9], [-7, 9], [-4, 8], [-2, 5], [5, 6], [7, 7], [9, 6], [6, 9], [8, 9]] as const) p.tint(fx + dx, ey + dy, -1); break;
    case 'mole': p.rect(fx + 6, my - 3, 2, 2, INK, 0.2); p.tint(fx + 5, my - 3, 1); break;
    case 'stubble': for (let v = 9; v < bones.chin; v++) for (let x = -13; x <= 14; x++) if ((x + v) % 2 === 0 && (Math.abs(x) > 7 || y + v > my + 2 || (y + v < my - 1 && y + v > my - 4 && Math.abs(x) < 7)) && p.filled(Math.round(cx + x), y + v)) p.tint(cx + x, y + v, -0.9); break;
    case 'burn': for (let i = 0; i < 16; i++) p.dot(fx - 11 + ((i * 5) % 6), ey + 7 + ((i * 3) % 8), i % 3 ? 'flower' : l.skin, i % 3 ? 0.45 : 0.85); break;
    default:
  }
}

/** Hair in front, built of locks: each is a tapering stroke with its own light, and the line falls between them. */
function fringe(p: Pix, l: Look, { cx, y }: Bust): void {
  const h = l.hair, st = l.hairStyle, covered = l.hat !== 'none' && l.hat !== 'circlet';
  const lock = (i: number, q: readonly number[], r0: number, r1: number, bias = 0): void => { p.layer = 34 + i; p.curve([cx + q[0]!, y + q[1]!], [cx + q[2]!, y + q[3]!], [cx + q[4]!, y + q[5]!], r0, r1, h, bias - Math.max(0, q[4]!) * 0.007); };
  p.layer = 33; p.oval(cx - 0.5, y - 6, 17.4, 16, h, -0.04, (X, Y) => Y < y - 9 + Math.max(0, Math.abs(X - cx - 1) - 9) * 2.2 && Y < y + 4);
  const sweep: readonly (readonly number[])[] = {
    short: [[3, -21, -14, -19, -15, -1], [3, -21, 16, -19, 15.4, -2], [3, -21, -9, -17, -11, -7], [4, -21, 13, -16, 12, -7], [3, -21, -3, -15, -5, -7], [4, -21, 8, -16, 6, -8], [3, -20, 3, -14, 1, -7.4]],
    shaggy: [[0, -19, -15, -18, -17, 2], [0, -19, 16, -18, 16.5, 1], [-2, -20, -12, -14, -12, -4], [3, -20, 13, -14, 12, -4], [-1, -20, -6, -12, -7, -5], [3, -20, 8, -12, 7, -5], [1, -20, 1, -12, -1, -4]],
    long: [[1, -21, -17, -20, -16, 14], [1, -21, 18, -20, 16, 14], [1, -21, -11, -18, -13, -2], [1, -21, 13, -18, 13, -2], [1, -21, -5, -16, -9, -8], [2, -21, 8, -16, 9, -8]],
    bun: [[0, -21, -15, -20, -15, 1], [1, -21, 16, -20, 15.4, 1], [0, -21, -9, -19, -12, -8], [2, -21, 11, -19, 13, -8], [0, -21, -4, -18, -7, -12], [2, -21, 6, -18, 8, -12]],
    braid: [[0, -21, -16, -20, -15.6, 5], [1, -21, 17, -20, 15.4, 5], [0, -21, -10, -18, -13, -5], [2, -21, 12, -18, 13, -5], [0, -21, -4, -17, -9, -10], [2, -21, 6, -17, 9, -10]],
    ponytail: [[4, -21, -15, -20, -15.6, 6], [4, -21, 17, -20, 15.6, 8], [4, -21, -10, -17, -12, -5], [5, -21, 14, -16, 12.6, -5], [4, -21, -3, -15, -7, -6], [5, -21, 9, -15, 7, -7]],
  }[st as string] ?? [];
  sweep.forEach((q, i) => lock(i, q, 4.6, 0.7, i % 2 ? 0 : 0.05));
  // Loose ends that break the outline.
  if (!covered && (st === 'shaggy' || st === 'short' || st === 'ponytail')) for (let i = 0; i < (st === 'shaggy' ? 9 : 4); i++) { const g = Math.PI * ((st === 'shaggy' ? 1.08 : 1.26) + (i / (st === 'shaggy' ? 8 : 3)) * (st === 'shaggy' ? 0.84 : 0.46)), out = st === 'shaggy' ? 24 : 19.4; lock(-1, [Math.cos(g) * 11, -7 + Math.sin(g) * 11, Math.cos(g) * 17, -7 + Math.sin(g) * 16, Math.cos(g) * out + (i % 2 ? 2 : -2), -7 + Math.sin(g) * (out - 2)], 4, 0.3, 0.03); }
  if (st === 'curly') for (let i = 0; i < 24; i++) { const g = Math.PI * (0.88 + ((i * 7) % 24) / 24 * 1.26), r = i < 14 ? 16.5 : 11.5; p.layer = 34 + i; const x = cx + Math.cos(g) * r, Y = y - 6 + Math.sin(g) * (r - 1); if (i >= 14 && Y > y - 8) continue; p.oval(x, Y, 4.6, 4.3, h, 0.04 - (x - cx) * 0.005); p.tint(x + 1, Y + 1, -1); p.tint(x + 2, Y, -1); }
  if (st === 'bun' && l.hat === 'none') { p.layer = 32; p.oval(cx - 1, y - 24, 8, 6.4, h, 0.05); p.tintLine(cx - 6, y - 23, cx + 2, y - 27, -1); p.tintLine(cx - 3, y - 20, cx + 5, y - 24, -1); }
  if (st === 'braid') for (let i = 0; i < 7; i++) { p.layer = 50 + i; p.oval(cx + 17 - (i % 2) * 1.4 - i * 0.3, y + 7 + i * 4.6, 4.8 - i * 0.2, 3.7, i === 6 ? l.accent : h, i % 2 ? -0.12 : 0.03); p.tintLine(cx + 14, y + 7 + i * 4.6, cx + 18, y + 9 + i * 4.6, -0.8); }
  // A band of shine, following the crown.
  if (st !== 'curly' && !covered) for (let i = -9; i < 3; i++) { p.tint(cx + i, y - 16 + ((i + 3) / 4) ** 2 * 0.8, 1); if (i % 3) p.tint(cx + i, y - 15 + ((i + 3) / 4) ** 2 * 0.8, 0.8); }
}

function portraitHat(p: Pix, l: Look, { cx, fx, y: brow }: Bust): void {
  const c = l.hatColor || l.color, y = l.hat === 'pointed' ? brow - 2 : brow;
  p.layer = 60;
  switch (l.hat) {
    case 'hood': case 'veil': {
      const hood = l.hat === 'hood', w = hood ? 15 : 14.4;
      for (const [i, k] of [-1, 1].entries()) { p.layer = 58 + i; p.curve([cx + k * 13 + 1, y - 10], [cx + k * 22, y + 4], [cx + k * (hood ? 13 : 19), hood ? 62 : 74], 6, hood ? 5 : 7, c, k < 0 ? 0.02 : -0.14); p.tintLine(cx + k * 18, y + 6, cx + k * 21, 71, -1); if (!hood) p.tintLine(cx + k * 15, y + 16, cx + k * 16, 71, -1); }
      p.oval(cx, y + 1, 20.4, 23, c, 0.06, (X, Y) => Y < y + 1 && ((X - fx + 1) / w) ** 2 + ((Y - y - 3) / 17.4) ** 2 > 1); p.tintLine(cx - 15, y - 10, cx - 8, y - 18, 1);
      if (!hood) { p.layer = 62; p.curve([fx - 15, y - 1], [fx - 11, y - 15], [fx, y - 16], 1.2, 1.2, l.accent, 0.05); p.curve([fx, y - 16], [fx + 11, y - 15], [fx + 13, y - 1], 1.2, 1.2, l.accent, -0.08); }
      break;
    }
    case 'wide': case 'pointed': {
      const tall = l.hat === 'pointed';
      p.curve([cx - 4, y - 11], [cx - 20, y - 12], [cx - 33, y - 6], 5.4, 1.2, c, 0); p.curve([cx + 4, y - 11], [cx + 20, y - 12], [cx + 33, y - 7], 5.4, 1.2, c, -0.1); p.oval(cx, y - 11, 24, 5.6, c, -0.02); p.tintLine(cx - 22, y - 8, cx + 20, y - 7, -1); p.layer = 61;
      if (tall) { p.curve([cx, y - 13], [cx + 4, y - 27], [cx - 14, y - 33], 16, 3, c, 0.03); p.tintLine(cx - 4, y - 24, cx + 6, y - 21, -1.4); p.tintLine(cx - 9, y - 29, cx - 1, y - 27, -1.4); }
      else { p.tube(cx, y - 31, y - 13, 11, 16, c, 0.03); p.oval(cx, y - 31, 11, 3.6, c, 0.1); p.tintLine(cx - 2, y - 32, cx + 1, y - 22, -1); for (let i = 0; i < 9; i++) p.tintLine(cx - 14 + i * 3.4, y - 24 + (i % 3) * 3, cx - 11 + i * 3.4, y - 24 + (i % 3) * 3, i % 2 ? 1 : -1); }
      p.layer = 62; for (let x = -15; x <= 15; x++) for (let j = 0; j < 4; j++) p.dot(cx + x, y - 15 + j + Math.round(Math.sqrt(1 - (x / 16) ** 2) * 2), l.accent, x < -6 ? 0.9 : x < 6 ? 0.7 : 0.4);
      if (tall) { p.layer = 63; p.rect(cx + 2, y - 14, 6, 6, 'cloth-white', 0.7); p.rect(cx + 3, y - 13, 4, 4, l.accent, 0.3); }
      break;
    }
    case 'cap': p.oval(cx - 1, y - 11, 19.6, 12, c, 0.05, (_X, Y) => Y < y - 7); p.tintLine(cx + 2, y - 21, cx + 8, y - 9, -1); p.layer = 61; p.curve([cx - 17, y - 7], [fx, y - 12], [cx + 19, y - 7], 2, 2.2, c, -0.1); p.layer = 62; p.oval(cx - 11, y - 12, 2.6, 2.8, 'gold', 0.08); break;
    case 'helm':
      p.oval(cx, y - 3, 19.6, 21, 'metal', 0, (X, Y) => Y < y - 7 || ((X < fx - 13 || X > fx + 11.5) && Y < y + 13)); p.tintLine(cx - 15, y - 15, cx - 9, y - 21, 1); p.layer = 61; p.curve([cx - 18, y - 7], [fx, y - 11], [cx + 19, y - 7], 1.8, 1.8, 'metal', 0.08); for (let i = 0; i < 5; i++) p.dot(cx - 13 + i * 7, y - 8 - (i > 0 && i < 4 ? 1 : 0), 'gold', 0.8); p.layer = 62; p.poly([[fx - 1, y - 9], [fx + 2, y - 9], [fx + 2, y + 6], [fx, y + 7]], 'metal', (x) => (x < fx + 1 ? 0.75 : 0.4));
      for (let i = 0; i < 6; i++) { p.layer = 63 + i; p.curve([fx - 1 - i * 2.6, y - 23], [fx - 3 - i * 3, y - 31 + i * 0.6], [fx - 9 - i * 3.6, y - 29 + i * 4], 2.6, 1, l.accent, 0.04); } break;
    case 'circlet': p.curve([cx - 16, y - 6], [fx, y - 11], [cx + 16, y - 6], 1.2, 1.2, 'gold', 0.1); p.oval(fx, y - 8, 2.6, 3, l.accent, 0.2); break;
    default:
  }
}
