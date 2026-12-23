// Contact sheets of everything the painter makes, one PNG for each style: `npm run art:contact`.

import { mkdirSync, writeFileSync } from 'node:fs';
import { loadContent } from 'display-engine/content';
import { compileGame } from 'display-engine/content/node';
import config from '../content.config.ts';
import { LookKind, StyleKind } from '../src/sim/kinds.ts';
import { blit, image, Palette } from '../src/art/pix.ts';
import { CELL, portraitOf, PORTRAIT, sheetOf } from '../src/art/people.ts';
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
    const cut = (c: number, row: number) => { const o = image(CELL.w, CELL.h); for (let Y = 0; Y < CELL.h; Y++) o.data.set(s.data.subarray(((row * CELL.h + Y) * s.width + c * CELL.w) * 4, ((row * CELL.h + Y) * s.width + (c + 1) * CELL.w) * 4), Y * CELL.w * 4); return o; };
    ([[0, 0], [1, 0], [0, 2], [1, 2], [0, 1], [3, 2], [4, 2], [5, 0]] as const).forEach(([c, row], k) => blit(out, cut(c, row), x + PORTRAIT + 6 + k * CELL.w, y + 12));
  });
  writeFileSync(`${root}docs/art/contact/people-${style}.png`, encodePng(enlarge(out, 2)));
}
