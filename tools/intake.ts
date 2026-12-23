// Turns a picture from an image tool into game art: finds the drawings on a plain background, brings them to the game's
// size, and snaps them to the style's colours. What it did is written to art/intake.json with the source kept in
// art/source/, so `npm run art:intake -- --all` makes every file again.
//
//   npm run art:intake -- <picture.png> --look ines        a character sheet: 6 poses across, 3 rows (down, up, right)
//   npm run art:intake -- <picture.png> --portrait ines    one head and shoulders, 72 by 72
//   npm run art:intake -- <picture.png> --prop well        one thing, as tall as the painted one or --height=<pixels>
//   npm run art:intake -- <picture.png> --texture grass    a pattern that repeats, 128 by 96
//   --style=<id> whose colours to use; --colors=free keeps the picture's own; --background=#ff00ff when it is not the corner's

import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { CampaignKind, LookKind, PropKind, StyleKind, TextureKind } from '../src/sim/kinds.ts';
import { image, Palette, rgb, type Image, type RGB } from '../src/art/pix.ts';
import { CELL, FRAMES, PORTRAIT, ROWS } from '../src/art/people.ts';
import { propImage, PROP_BASE } from '../src/art/props.ts';
import { REPEAT, TILE_H, TILE_W } from '../src/art/ground.ts';
import { decodePng, encodePng } from './png.ts';
import { loadGame, ROOT } from './load.ts';

export type IntakeKind = 'look' | 'portrait' | 'prop' | 'texture';
export interface Box { x: number; y: number; w: number; h: number }

const far = (a: RGB, b: RGB): number => { const m = (a[0] + b[0]) / 2, r = a[0] - b[0], g = a[1] - b[1], c = a[2] - b[2]; return (2 + m / 256) * r * r + 4 * g * g + (2 + (255 - m) / 256) * c * c; };

/** Clears the background: what is connected to the picture's border and near its colour, and any strong magenta. */
export function clearBackground(img: Image, key?: RGB): Image {
  const { width: w, height: h } = img, data = new Uint8ClampedArray(img.data), at = (i: number): RGB => [data[i * 4]!, data[i * 4 + 1]!, data[i * 4 + 2]!];
  if (data.some((v, i) => i % 4 === 3 && v < 32)) return { width: w, height: h, data };
  const back = key ?? at(0), near = (i: number): boolean => far(at(i), back) < 5200, seen = new Uint8Array(w * h), todo: number[] = [];
  for (let x = 0; x < w; x++) todo.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) todo.push(y * w, y * w + w - 1);
  while (todo.length > 0) {
    const i = todo.pop()!;
    if (seen[i] || !near(i)) continue;
    seen[i] = 1; data[i * 4 + 3] = 0;
    const x = i % w;
    if (x > 0) todo.push(i - 1); if (x < w - 1) todo.push(i + 1); if (i >= w) todo.push(i - w); if (i < w * (h - 1)) todo.push(i + w);
  }
  // A key colour nobody would paint with is cleared in the holes too, such as between an arm and a body.
  if (back[0] > 180 && back[1] < 90 && back[2] > 180) for (let i = 0; i < w * h; i++) if (near(i)) data[i * 4 + 3] = 0;
  return { width: w, height: h, data };
}

/** The part of a box that is painted. */
export function painted(img: Image, b: Box): Box | undefined {
  let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
  const need = Math.max(1, Math.round(b.w / 200)), rows = new Map<number, number>();
  for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) if (img.data[(y * img.width + x) * 4 + 3]! > 127) { rows.set(y, (rows.get(y) ?? 0) + 1); x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
  for (const [y, n] of rows) if (n >= need) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return y1 < 0 ? undefined : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** Draws part of a picture smaller, averaging what falls in each pixel. Mostly empty pixels stay empty. */
export function shrink(img: Image, from: Box, to: Image, at: Box): void {
  for (let y = 0; y < at.h; y++) for (let x = 0; x < at.w; x++) {
    const X = at.x + x, Y = at.y + y;
    if (X < 0 || Y < 0 || X >= to.width || Y >= to.height) continue;
    const x0 = Math.floor(from.x + (x * from.w) / at.w), x1 = Math.max(x0 + 1, Math.floor(from.x + ((x + 1) * from.w) / at.w)), y0 = Math.floor(from.y + (y * from.h) / at.h), y1 = Math.max(y0 + 1, Math.floor(from.y + ((y + 1) * from.h) / at.h));
    let n = 0, all = 0, r = 0, g = 0, b = 0;
    for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { if (i < 0 || j < 0 || i >= img.width || j >= img.height) continue; const o = (j * img.width + i) * 4; all++; if (img.data[o + 3]! > 127) { n++; r += img.data[o]! ** 2; g += img.data[o + 1]! ** 2; b += img.data[o + 2]! ** 2; } }
    if (all === 0 || n / all < 0.45) continue;
    to.data.set([Math.sqrt(r / n), Math.sqrt(g / n), Math.sqrt(b / n), 255], (Y * to.width + X) * 4);
  }
}

/** Snaps every pixel to the nearest shade in the style. */
export function snap(img: Image, pal: Palette): void {
  const shades = [rgb(pal.style.outline), ...pal.style.colors.flatMap((c) => pal.ramp(c.name))], known = new Map<number, RGB>();
  for (let i = 0; i < img.data.length; i += 4) {
    if (img.data[i + 3] === 0) continue;
    const c: RGB = [img.data[i]!, img.data[i + 1]!, img.data[i + 2]!], k = ((c[0] >> 2) << 12) | ((c[1] >> 2) << 6) | (c[2] >> 2);
    let best = known.get(k);
    if (best === undefined) { best = shades.reduce((a, b) => (far(c, b) < far(c, a) ? b : a)); known.set(k, best); }
    img.data.set(best, i);
  }
}

export function intake(source: Image, kind: IntakeKind, options: { palette?: Palette | undefined; background?: RGB | undefined; size?: [number, number] | undefined } = {}): Image {
  let out: Image;
  if (kind === 'texture') {
    out = image(TILE_W * REPEAT, TILE_H * REPEAT);
    shrink(source, { x: 0, y: 0, w: source.width, h: source.height }, out, { x: 0, y: 0, w: out.width, h: out.height });
  } else {
    const clean = clearBackground(source, options.background);
    if (kind === 'look') {
      const cols = FRAMES.length, rows = ROWS.length, cw = clean.width / cols, ch = clean.height / rows;
      const cells = ROWS.flatMap((_, r) => FRAMES.map((_f, c) => painted(clean, { x: Math.round(c * cw), y: Math.round(r * ch), w: Math.floor(cw), h: Math.floor(ch) })));
      const missing = cells.findIndex((c) => c === undefined);
      if (missing >= 0) throw new Error(`nothing is drawn in row ${ROWS[Math.floor(missing / cols)]}, pose ${FRAMES[missing % cols]}. A sheet is ${cols} poses across and ${rows} rows down`);
      // One scale for the whole sheet, from the standing poses, so nobody grows when they turn round.
      const tall = [0, cols, cols * 2].map((i) => cells[i]!.h).sort((a, b) => a - b)[1]!, k = 45 / tall;
      out = image(CELL.w * cols, CELL.h * rows);
      cells.forEach((b, i) => {
        const cell = image(CELL.w, CELL.h), w = Math.max(1, Math.round(b!.w * k)), h = Math.max(1, Math.round(b!.h * k)), gridMiddle = (i % cols + 0.5) * cw, off = Math.round((b!.x + b!.w / 2 - gridMiddle) * k);
        // A swung sword must not pull the body aside, so a pose keeps its place in the cell if it fits there.
        const left = Math.max(0, Math.min(CELL.w - w, Math.round(CELL.w / 2 - w / 2 + off)));
        shrink(clean, b!, cell, { x: left, y: CELL.foot - h, w, h });
        for (let y = 0; y < CELL.h; y++) out.data.set(cell.data.subarray(y * CELL.w * 4, (y + 1) * CELL.w * 4), ((Math.floor(i / cols) * CELL.h + y) * out.width + (i % cols) * CELL.w) * 4);
      });
    } else {
      const b = painted(clean, { x: 0, y: 0, w: clean.width, h: clean.height });
      if (b === undefined) throw new Error('the picture is empty once its background is cleared. Give --background=#rrggbb');
      if (kind === 'portrait') {
        const k = Math.min(PORTRAIT / b.h, (PORTRAIT * 1.15) / b.w), w = Math.round(b.w * k), h = Math.round(b.h * k);
        out = image(PORTRAIT, PORTRAIT);
        shrink(clean, b, out, { x: Math.round((PORTRAIT - w) / 2), y: PORTRAIT - h, w, h });
      } else {
        const [, high] = options.size ?? [0, 44], h = high - PROP_BASE, w = Math.round((b.w * h) / b.h), wide = Math.ceil((w + 2) / 4) * 4;
        out = image(wide, high);
        shrink(clean, b, out, { x: Math.round((wide - w) / 2), y: 0, w, h });
      }
    }
  }
  if (options.palette !== undefined) snap(out, options.palette);
  return out;
}

interface Entry { source: string; kind: IntakeKind; id: string; style: string; free?: boolean; background?: string; height?: number }

function known(e: Entry): void {
  const content = loadGame();
  const record = { look: LookKind, portrait: LookKind, prop: PropKind, texture: TextureKind }[e.kind], name = e.kind === 'portrait' ? 'look' : e.kind;
  if (!(content.ids(record) as string[]).includes(e.id)) throw new Error(`there is no ${name} "${e.id}" in this game. Add its record first`);
  if (!(content.ids(StyleKind) as string[]).includes(e.style)) throw new Error(`there is no style "${e.style}". The styles are: ${content.ids(StyleKind).join(', ')}`);
}

function run(e: Entry): string {
  known(e);
  const content = loadGame(), name = e.kind === 'portrait' ? 'look' : e.kind;
  const pal = new Palette(content.get(StyleKind, e.style));
  const now = e.kind === 'prop' ? propImage(content.get(PropKind, e.id), pal) : undefined, high = e.height ?? now?.height ?? 44;
  const out = intake(decodePng(readFileSync(ROOT + e.source)), e.kind, { palette: e.free ? undefined : pal, background: e.background === undefined ? undefined : rgb(Number.parseInt(e.background.slice(1), 16)), size: [now?.width ?? 40, high] });
  const file = `${e.kind}/${e.id}.png`;
  mkdirSync(`${ROOT}public/assets/${e.kind}`, { recursive: true });
  writeFileSync(`${ROOT}public/assets/${file}`, encodePng(out));
  return `public/assets/${file}  ${out.width} by ${out.height}\n  now give ${name} "${e.id}" ${e.kind === 'look' ? 'sheet' : e.kind === 'portrait' ? 'portrait' : 'image'}="${file}"`;
}

if (process.argv[1]?.endsWith('intake.ts')) {
  const args = process.argv.slice(2), list = `${ROOT}art/intake.json`, entries: Entry[] = existsSync(list) ? JSON.parse(readFileSync(list, 'utf8')) as Entry[] : [];
  const value = (name: string): string | undefined => { const i = args.findIndex((a) => a === `--${name}` || a.startsWith(`--${name}=`)); return i < 0 ? undefined : args[i]!.includes('=') ? args[i]!.slice(args[i]!.indexOf('=') + 1) : args[i + 1]; };
  try {
    if (args.includes('--all')) { for (const e of entries) console.log(run(e)); } else {
      const kind = (['look', 'portrait', 'prop', 'texture'] as const).find((k) => value(k) !== undefined), file = args[0];
      if (kind === undefined || file === undefined || file.startsWith('--')) throw new Error('usage: npm run art:intake -- <picture.png> --look|--portrait|--prop|--texture <id>');
      const id = value(kind)!, content = loadGame(), source = `art/source/${kind}-${id}.png`, background = value('background'), height = value('height');
      if (background !== undefined && !/^#[0-9a-f]{6}$/i.test(background)) throw new Error('--background is a colour such as #ff00ff');
      const e: Entry = { source, kind, id, style: value('style') ?? content.get(CampaignKind, content.ids(CampaignKind)[0]!).style, ...(value('colors') === 'free' ? { free: true } : {}), ...(background === undefined ? {} : { background }), ...(height === undefined ? {} : { height: Number(height) }) };
      known(e);
      decodePng(readFileSync(file)); // says what is wrong before anything is written
      mkdirSync(`${ROOT}art/source`, { recursive: true });
      if (basename(file) !== basename(source) || !existsSync(ROOT + source)) copyFileSync(file, ROOT + source);
      console.log(run(e));
      writeFileSync(list, `${JSON.stringify([...entries.filter((x) => x.kind !== kind || x.id !== id), e], null, 2)}\n`);
    }
  } catch (err) { console.error((err as Error).message); process.exitCode = 1; }
}
