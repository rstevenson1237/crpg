// The picture behind the title screen: a bell tower over a drowned marsh at dusk, and the company on the bank before it.
// Painted from the style like everything else, so each art style has its own.

import { type Look, CELL, sheetOf } from './people.ts';
import { bayer, blit, hash, image, mix, noise, Pix, type Image, type Palette, type RGB } from './pix.ts';

export const TITLE_W = 480, TITLE_H = 270;
const HORIZON = 168;

export function titleImage(p: Palette, party: readonly Look[]): Image {
  const out = image(TITLE_W, TITLE_H), s = p.style;
  const night = mix(p.ramp('cloth-blue')[0]!, p.ramp('cloth-violet')[0]!, 0.5), violet = p.ramp('cloth-violet')[2]!, rose = mix(p.color('flower'), p.color('cloth-violet'), 0.3), ember = p.color('lamp'), pale = p.ramp('cloth-white')[4]!;
  const put = (x: number, y: number, c: RGB): void => { if (x >= 0 && y >= 0 && x < TITLE_W && y < TITLE_H) out.data.set([c[0], c[1], c[2], 255], (y * TITLE_W + x) * 4); };
  /** The sky at a height, in bands with a dithered edge. */
  const stops: readonly (readonly [number, RGB])[] = [[0, night], [0.4, mix(night, violet, 0.65)], [0.68, rose], [0.88, ember], [1, mix(ember, pale, 0.55)]];
  const sky = (t: number): RGB => { for (let i = 1; i < stops.length; i++) { const [a, ca] = stops[i - 1]!, [b, cb] = stops[i]!; if (t <= b) return mix(ca, cb, (t - a) / (b - a)); } return stops.at(-1)![1]; };
  const band = (x: number, y: number): RGB => sky(Math.max(0, Math.min(1, Math.round((y / HORIZON) * 22 + bayer(x, y) * 0.9) / 22)));
  const moon = { x: 218, y: 62, r: 27 };
  for (let y = 0; y < HORIZON; y++) for (let x = 0; x < TITLE_W; x++) {
    let c = band(x, y);
    if (y < 84 && hash(x, y, 301) > 0.9972) c = mix(c, pale, 0.85);
    const d = Math.hypot(x - moon.x, y - moon.y);
    if (d < moon.r) { const sea = noise(x / 8, y / 7, 302) > 0.58; c = mix(pale, violet, sea ? 0.24 : d > moon.r - 2 ? 0.14 : 0); } else if (d < moon.r + 22) c = mix(c, pale, Math.ceil((1 - (d - moon.r) / 22) * 4 + bayer(x, y)) * 0.05);
    // Long clouds, lit from below by what is left of the sun.
    const cloud = noise(x / 62, y / 9, 303) * 0.62 + noise(x / 20, y / 4, 304) * 0.38, over = noise(x / 62, (y + 3) / 9, 303) * 0.62 + noise(x / 20, (y + 3) / 4, 304) * 0.38;
    if (y > 24 && cloud > 0.6) c = d < moon.r ? mix(c, violet, 0.3) : over <= 0.6 ? mix(mix(c, ember, 0.55), pale, 0.25) : mix(c, night, cloud > 0.7 ? 0.42 : 0.3);
    put(x, y, c);
  }
  // Two lines of hills, the nearer darker.
  for (const [k, base, high, tone] of [[0, 156, 26, 0.5], [1, 164, 16, 0.74]] as const) for (let x = 0; x < TITLE_W; x++) {
    const top = Math.round(base - high * (noise(x / 58, k * 9, 305) * 0.75 + noise(x / 15, k * 9, 306) * 0.25));
    for (let y = top; y < HORIZON; y++) put(x, y, mix(band(x, y), night, tone + (y === top ? -0.14 : 0)));
  }
  // The water keeps the sky, broken into strokes, with the moon laid down it.
  for (let y = HORIZON; y < TITLE_H; y++) for (let x = 0; x < TITLE_W; x++) {
    const deep = (y - HORIZON) / (TITLE_H - HORIZON), stroke = hash(Math.floor((x + hash(y, 1, 307) * 40) / (6 + deep * 16)), y >> (deep > 0.4 ? 1 : 0), 308);
    let c = mix(sky(Math.max(0, 0.95 - deep * 1.15 - (stroke > 0.7 ? 0.16 : 0))), night, 0.34 + deep * 0.3);
    if (stroke > 0.93) c = mix(c, pale, 0.2);
    if (Math.abs(x - moon.x) < 9 + deep * 20 && stroke > 0.5) c = mix(c, pale, 0.42 - deep * 0.24);
    put(x, y, c);
  }

  // The island: rock and grass, the tower on its crown, roofs at its foot.
  const land = new Pix(TITLE_W, TITLE_H);
  land.layer = 1;
  for (let x = 8; x < 214; x++) { const u = (x - 104) / 104, top = 166 - 32 * Math.max(0, 1 - u * u) ** 0.8 - noise(x / 9, 3, 309) * 5, low = 176 + Math.sqrt(Math.max(0, 1 - u * u)) * 7 + noise(x / 5, 5, 310) * 3; for (let y = Math.round(top); y < low; y++) { const grass = y < low - 9 - noise(x / 4, 8, 311) * 7; land.dot(x, y, grass ? 'foliage' : 'stone-dark', y < top + 2 ? 0.5 : grass ? (hash(x >> 1, y, 312) > 0.86 ? 0.5 : 0.3) : noise(x / 5, y / 2.4, 312) > 0.52 ? 0.3 : 0.1); } }
  const tower = (cx: number, foot: number): void => {
    const top = foot + 34;
    land.layer = 4; land.poly([[cx - 21, foot - 58], [cx + 21, foot - 58], [cx + 24, foot], [cx - 24, foot]], 'stone', (x) => (x < cx - 13 ? 0.3 : x < cx + 4 ? 0.3 : x < cx + 17 ? 0.5 : 0.7));
    for (let r = 0; r < 9; r++) for (let x = -23 + (r % 2) * 5; x < 23; x += 10) { land.tintLine(cx + x, foot - r * 6 - 6, cx + x + 9, foot - r * 6 - 6, -0.8); if (hash(x, r, 313) > 0.3) land.tintLine(cx + x, foot - r * 6 - 5, cx + x, foot - r * 6 - 1, -0.8); }
    for (const k of [-1, 1]) { land.layer = 5; land.poly([[cx + k * 21 - 4, foot - 48], [cx + k * 21 + 4, foot - 48], [cx + k * 25 + 5, foot], [cx + k * 25 - 5, foot]], 'stone', k > 0 ? 0.7 : 0.3); }
    land.layer = 6; land.rect(cx - 26, top - 97, 53, 6, 'stone', 0.5); land.tintLine(cx - 26, top - 97, cx + 26, top - 97, 1);
    // The belfry, open to the sky, and the bell that shines in it.
    land.rect(cx - 22, top - 134, 45, 37, 'stone', 0.4); land.layer = 7; for (let y = -132; y < -97; y++) for (let x = -14; x <= 14; x++) if (y > -121 || (x / 14) ** 2 + ((y + 121) / 11) ** 2 < 1) land.dot(cx + x, top + y, '!cloth-blue', 0.1 + Math.max(0, 0.5 - Math.hypot(x, y + 111) / 34));
    land.layer = 8; for (let y = 0; y < 20; y++) { const k = y / 19, half = 3.6 + 4 * Math.sqrt(k) + (k > 0.7 ? ((k - 0.7) / 0.3) ** 1.6 * 4 : 0); for (let x = -Math.floor(half); x <= half; x++) land.dot(cx + x, top - 124 + y, x > half - 2 || y > 17 ? '!ghost' : '!bell', x > half - 2 ? 0.7 : 0.42 + x * 0.02); } land.rect(cx - 1, top - 128, 3, 4, 'metal', 0.3); land.rect(cx - 1, top - 104, 3, 3, '!ghost', 0.9);
    land.layer = 9; land.poly([[cx, top - 178], [cx + 28, top - 134], [cx - 28, top - 134]], 'roof-2', (x, y) => (y % 5 === 0 ? 0.1 : x < cx ? 0.3 : 0.5)); land.rect(cx, top - 190, 1, 13, 'gold', 0.7); land.rect(cx - 3, top - 186, 7, 1, 'gold', 0.7);
    land.layer = 10; for (const y of [44]) { land.rect(cx - 2, foot - y, 5, 11, 'cloth-black', 0.1); land.rect(cx - 1, foot - y + 1, 3, 9, '!lamp', 0.7); }
    for (let y = -17; y <= 0; y++) for (let x = -7; x <= 7; x++) if (y > -11 || (x / 7) ** 2 + ((y + 11) / 7) ** 2 < 1) land.dot(cx + x, foot + y, Math.abs(x) > 5 || y < -15 ? 'stone' : 'wood-dark', Math.abs(x) > 5 || y < -15 ? 0.7 : x % 3 === 0 ? 0.1 : 0.4);
  };
  const house = (x: number, foot: number, w: number, h: number, roof: string, layer: number): void => {
    land.layer = layer; land.rect(x, foot - h, w, h, 'plaster', 0.3); land.rect(x + w - 4, foot - h, 4, h, 'plaster', 0.5); for (const i of [0, Math.floor(w / 2), w - 1]) land.rect(x + i, foot - h, 1, h, 'wood-dark', 0.3); land.rect(x, foot - h + 6, w, 1, 'wood-dark', 0.3);
    land.layer = layer + 1; land.poly([[x + 4, foot - h - 12], [x + w - 4, foot - h - 12], [x + w + 3, foot - h + 1], [x - 3, foot - h + 1]], roof, (X, y) => (y % 3 === 0 ? 0.1 : X > x + w - 6 ? 0.5 : 0.3)); land.rect(x + w - 9, foot - h - 17, 4, 7, 'stone-dark', 0.4);
    land.layer = layer + 2; for (let i = 3; i < w - 4; i += 8) land.rect(x + i, foot - h + 8, 3, 4, '!lamp', hash(i, x, 314) > 0.25 ? 0.75 : 0.4);
  };
  tower(104, 142);
  house(38, 156, 26, 15, 'roof', 11); house(140, 155, 30, 16, 'roof', 11); house(62, 163, 24, 14, 'roof-2', 14); house(118, 164, 26, 14, 'roof', 14); house(166, 166, 20, 12, 'roof-2', 14); house(20, 168, 20, 12, 'roof-2', 14);
  blit(out, land.finish(p, false), 0, 0);
  // Lit windows run down into the water, and the bell throws a haze.
  for (const x of [44, 70, 127, 150, 172, 103]) for (let y = 184; y < 214; y++) if (hash(y, x, 315) > 0.35) for (let i = 0; i < 1 + hash(y, x, 316) * 4; i++) { const at = Math.round(x + hash(y, x, 317) * 4) + i, o = (y * TITLE_W + at) * 4; put(at, y, mix([out.data[o]!, out.data[o + 1]!, out.data[o + 2]!], ember, 0.55 - (y - 184) * 0.014)); }
  for (let y = 18; y < 104; y++) for (let x = 60; x < 150; x++) { const d = Math.hypot(x - 104, (y - 60) * 1.1), o = (y * TITLE_W + x) * 4; if (d < 38) put(x, y, mix([out.data[o]!, out.data[o + 1]!, out.data[o + 2]!], p.color('ghost'), Math.ceil((1 - d / 38) * 5 + bayer(x, y)) * 0.045)); }

  // The near bank, dark, with reeds and a dead tree, and the company looking out from it.
  const near = new Pix(TITLE_W, TITLE_H), bank = (x: number): number => 248 - 14 * Math.exp(-(((x - 226) / 90) ** 2)) - 22 * Math.max(0, (x - 330) / 150) - noise(x / 14, 2, 318) * 5;
  near.layer = 1; for (let x = 0; x < TITLE_W; x++) for (let y = Math.round(bank(x)); y < TITLE_H; y++) near.dot(x, y, 'foliage', y < bank(x) + 1.6 ? 0.5 : y < bank(x) + 4 && hash(x, y >> 1, 319) > 0.5 ? 0.3 : 0.1);
  for (let i = 0; i < 90; i++) { const x = hash(i, 1, 320) * TITLE_W; if (x > 160 && x < 296) continue; const h = 12 + hash(i, 2, 320) * 30, b = (hash(i, 3, 320) - 0.4) * 16, y = bank(x) + 6; near.layer = 2; near.curve([x, y], [x + b * 0.2, y - h * 0.6], [x + b, y - h], 0.9, 0.5, i % 3 ? 'foliage' : 'reed', -0.2); if (i % 4 === 0) near.tube(x + b, Math.round(y - h - 5), Math.round(y - h + 1), 1.4, 1.4, 'wood-dark', -0.1); }
  near.layer = 3; for (const q of [[440, 250, 446, 190, 428, 120, 7], [434, 176, 410, 160, 392, 128, 3.4], [404, 146, 388, 142, 374, 146, 2], [436, 160, 458, 140, 466, 104, 3.4], [456, 136, 472, 130, 479, 118, 2], [429, 140, 420, 112, 428, 88, 2.4], [396, 136, 398, 118, 390, 106, 1.6]] as const) near.curve([q[0], q[1]], [q[2], q[3]], [q[4], q[5]], q[6], 0.7, 'wood-dark', -0.14);
  blit(out, near.finish(p, false), 0, 0);
  party.slice(0, 4).forEach((look, i) => {
    const sheet = sheetOf({ ...look, scale: 1 }, p), x = [184, 212, 156, 239][i]!, cell = image(CELL.w, CELL.h);
    for (let y = 0; y < CELL.h; y++) for (let X = 0; X < CELL.w; X++) {
      const o = ((CELL.h + y) * sheet.width + X) * 4, a = sheet.data[o + 3]!; if (a === 0) continue;
      // Against the light: dark, but for an edge the moon finds.
      const c: RGB = [sheet.data[o]!, sheet.data[o + 1]!, sheet.data[o + 2]!], rim = y < 1 || sheet.data[o - sheet.width * 4 + 3] === 0;
      cell.data.set([...mix(c, rim ? pale : night, rim ? 0.35 : 0.36), 255], (y * CELL.w + X) * 4);
    }
    blit(out, cell, x - 24, Math.round(bank(x)) - CELL.foot + 3);
  });
  // The corners fall away.
  if (s.vignette > 0) for (let y = 0; y < TITLE_H; y++) for (let x = 0; x < TITLE_W; x++) { const d = Math.hypot(x / TITLE_W - 0.45, y / TITLE_H - 0.5), o = (y * TITLE_W + x) * 4; if (d > 0.5) put(x, y, mix([out.data[o]!, out.data[o + 1]!, out.data[o + 2]!], night, Math.min(0.4, Math.ceil((d - 0.5) * 12 + bayer(x, y)) * 0.08))); }
  return out;
}
