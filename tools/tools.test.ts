// The content linter on every game, and the art tools on pictures like the ones an image tool gives back.
import { describe, expect, it } from 'vitest';
import { GAMES } from '../content.config.ts';
import { readFileSync } from 'node:fs';
import { CONDITION_PREFIXES } from '../src/sim/story.ts';
import { ICONS, LookKind, PropKind, StyleKind, VERBS } from '../src/sim/kinds.ts';
import { Palette, image, type Image } from '../src/art/pix.ts';
import { CELL, cellOf, FRAMES, sheetOf } from '../src/art/people.ts';
import { iconImage } from '../src/art/icons.ts';
import { propImage } from '../src/art/props.ts';
import { lint } from './lint.ts';
import { loadGame, ROOT } from './load.ts';
import { decodePng, encodePng, enlarge } from './png.ts';
import { intake } from './intake.ts';

const content = loadGame('ninth-bell'), pal = new Palette(content.get(StyleKind, 'crown-crystal'));

describe('content', () => {
  for (const id of GAMES) it(`${id} has no mistakes the linter can see`, () => { expect(lint(loadGame(id)).map((f) => `${f.where}: ${f.message}`)).toEqual([]); });
});

/** On a flat background, enlarged, with a little noise: what comes back from an image tool. */
function asDrawn(img: Image, k: number, back: [number, number, number]): Image {
  const big = enlarge(img, k);
  for (let i = 0; i < big.data.length; i += 4) { const n = ((i * 7919) % 11) - 5; if (big.data[i + 3] === 0) big.data.set([back[0] + n, back[1] + Math.abs(n), back[2] + n, 255], i); else for (let c = 0; c < 3; c++) big.data[i + c]! += n; big.data[i + 3] = 255; }
  return big;
}
const same = (a: Image, b: Image): number => { let hit = 0, all = 0; for (let i = 3; i < a.data.length; i += 4) { if (a.data[i]! > 0 || b.data[i]! > 0) { all++; if (a.data[i]! > 0 && b.data[i]! > 0) hit++; } } return hit / all; };

describe('the guide', () => {
  const guide = readFileSync(`${ROOT}docs/MAKING-A-GAME.md`, 'utf8');
  it('lists every script verb', () => { expect(Object.keys(VERBS).filter((v) => !guide.includes(`do "${v}"`))).toEqual([]); });
  it('lists every kind of condition', () => { expect(CONDITION_PREFIXES.filter((p) => !guide.includes(`\`${p}:`))).toEqual([]); });
});

describe('the painter', () => {
  it('keeps every pose of every look inside its cell, so no weapon or claw is cut off', () => {
    const cut: string[] = [];
    for (const id of content.ids(LookKind)) {
      const sheet = sheetOf(content.get(LookKind, id), pal), { w, h } = cellOf(sheet);
      // A line at the very edge of a cell means that the drawing ran on past it.
      for (let y = 0; y < sheet.height; y++) for (let x = 0; x < sheet.width; x += w) for (const at of y % h === 0 ? Array.from({ length: w }, (_, i) => x + i) : [x, x + w - 1]) if (sheet.data[(y * sheet.width + at) * 4 + 3]! > 0) cut.push(`${id} row ${Math.floor(y / h)} ${FRAMES[Math.floor(at / w)]}`);
    }
    expect([...new Set(cut)]).toEqual([]);
  });
  it('draws every icon, and none of them runs off its edge', () => {
    const wrong = ICONS.filter((id) => { const { width: w, height: h, data } = iconImage(id, '', pal); let ink = 0, edge = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3]! > 0) { ink++; if (x === 0 || y === 0 || x === w - 1 || y === h - 1) edge++; } return ink < 60 || edge > w; });
    expect(wrong).toEqual([]);
  });
});

describe('art intake', () => {
  it('reads back the PNG files it writes', () => {
    const p = propImage(content.get(PropKind, 'well'), pal);
    expect(Buffer.from(decodePng(encodePng(p)).data).equals(Buffer.from(p.data))).toBe(true);
  });
  it('cuts a character sheet from a big noisy picture and keeps every pose', () => {
    const sheet = sheetOf(content.get(LookKind, 'ines'), pal), got = intake(asDrawn(sheet, 5, [255, 0, 255]), 'look', { palette: pal });
    expect([got.width, got.height]).toEqual([CELL.w * 6, CELL.h * 3]);
    expect(same(sheet, got)).toBeGreaterThan(0.8);
    const shades = new Set(['1a1a26', ...pal.style.colors.flatMap((c) => pal.ramp(c.name)).map((c) => c.map((v) => v.toString(16).padStart(2, '0')).join(''))]);
    for (let i = 0; i < got.data.length; i += 4) if (got.data[i + 3]! > 0) expect(shades.has([0, 1, 2].map((k) => got.data[i + k]!.toString(16).padStart(2, '0')).join(''))).toBe(true);
  });
  it('says which pose is missing', () => { expect(() => intake(asDrawn(image(CELL.w * 6, CELL.h * 3), 4, [255, 0, 255]), 'look')).toThrow('row down, pose stand'); });
});
