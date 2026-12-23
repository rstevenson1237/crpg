// Contact sheets of everything the painter makes, one PNG for each style: `npm run art:contact`.

import { mkdirSync, writeFileSync } from 'node:fs';
import { loadContent } from 'display-engine/content';
import { compileGame } from 'display-engine/content/node';
import config from '../content.config.ts';
import { ICONS, LookKind, PropKind, StyleKind, TextureKind } from '../src/sim/kinds.ts';
import { blit, image, Palette } from '../src/art/pix.ts';
import { CELL, cellOf, portraitOf, PORTRAIT, sheetOf } from '../src/art/people.ts';
import { propImage } from '../src/art/props.ts';
import { Textures, TILE_H, TILE_W } from '../src/art/ground.ts';
import { ICON, iconImage } from '../src/art/icons.ts';
import { fxStrip } from '../src/art/fx.ts';
import { encodePng, enlarge } from './png.ts';

const root = new URL('..', import.meta.url).pathname;
const result = compileGame(root, config);
if (result.content === undefined) { console.error(result.errors.slice(0, 20)); process.exit(1); }
const content = loadContent(result.content);
mkdirSync(`${root}docs/art/contact`, { recursive: true });
for (const style of content.ids(StyleKind)) {
  const pal = new Palette(content.get(StyleKind, style));
  const looks = content.ids(LookKind), columns = 2, w = CELL.w * 8 + PORTRAIT + 8, h = 76;
  const out = image(w * columns, h * Math.ceil(looks.length / columns));
  const [r, g, b] = pal.ramp('grass')[1]!;
  for (let i = 0; i < out.data.length; i += 4) out.data.set([r, g, b, 255], i);
  looks.forEach((id, i) => {
    const l = content.get(LookKind, id), x = (i % columns) * w, y = Math.floor(i / columns) * h;
    blit(out, portraitOf(l, pal), x + 2, y + 2);
    const s = sheetOf(l, pal);
    const cell = cellOf(s);
    if (cell.w > CELL.w) { const o = image(cell.w * 5, cell.h); for (let Y = 0; Y < cell.h; Y++) o.data.set(s.data.subarray(Y * s.width * 4, (Y * s.width + cell.w * 5) * 4), Y * cell.w * 20); blit(out, o, x + PORTRAIT + 6, y - 14); return; }
    const cut = (c: number, row: number) => { const o = image(CELL.w, CELL.h); for (let Y = 0; Y < CELL.h; Y++) o.data.set(s.data.subarray(((row * CELL.h + Y) * s.width + c * CELL.w) * 4, ((row * CELL.h + Y) * s.width + (c + 1) * CELL.w) * 4), Y * CELL.w * 4); return o; };
    ([[0, 0], [1, 0], [0, 2], [1, 2], [0, 1], [3, 2], [4, 2], [5, 0]] as const).forEach(([c, row], k) => blit(out, cut(c, row), x + PORTRAIT + 6 + k * CELL.w, y + 12));
  });
  writeFileSync(`${root}docs/art/contact/people-${style}.png`, encodePng(enlarge(out, 2)));

  // Things, ground, icons and effects on one sheet: what an image tool's work has to sit beside.
  const props = content.ids(PropKind).filter((p) => content.get(PropKind, p).shape !== 'none').map((p) => propImage(content.get(PropKind, p), pal));
  const tex = new Textures(content, pal), tiles = content.ids(TextureKind), icons = ICONS, fx = ['slash', 'fire', 'light', 'water', 'shade', 'ward', 'smash'];
  const PC = 12, TC = 9, rowsP = Math.ceil(props.length / PC), rowsT = Math.ceil(tiles.length / TC), wide = PC * 74, sheet = image(wide, rowsP * 94 + rowsT * (TILE_H * 3 + 4) + (ICON + 6) * 2 + 52 * 2);
  for (let k = 0; k < sheet.data.length; k += 4) sheet.data.set([r, g, b, 255], k);
  props.forEach((p, k) => blit(sheet, p, (k % PC) * 74 + Math.round((74 - p.width) / 2), Math.floor(k / PC) * 94 + 92 - p.height));
  let y = rowsP * 94;
  tiles.forEach((id, k) => { const t = tex.get(id), x0 = (k % TC) * 98 + 2, y0 = y + Math.floor(k / TC) * (TILE_H * 3 + 4); for (let j = 0; j < TILE_H * 3; j++) for (let i = 0; i < TILE_W * 3 - 2; i++) sheet.data.set([...t.at(i, j), 255], ((y0 + j) * wide + x0 + i) * 4); });
  y += rowsT * (TILE_H * 3 + 4) + 4;
  icons.forEach((id, k) => blit(sheet, iconImage(id, '', pal), 4 + k * (ICON + 8), y));
  y += ICON + 12;
  fx.forEach((id, k) => blit(sheet, fxStrip(id, pal), (k % 3) * 292, y + Math.floor(k / 3) * 34));
  writeFileSync(`${root}docs/art/contact/world-${style}.png`, encodePng(enlarge(sheet, 2)));
}
