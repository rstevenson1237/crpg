// The painter's canvas. Shapes are painted as material and light, not colour; `finish` then picks each pixel from its
// material's five shades, so one drawing takes the palette of whichever style the game is in. Runs in Node and the page.

import { type DataOf } from 'display-engine/core';
import { type StyleKind } from '../sim/kinds.ts';

export type Style = Readonly<DataOf<typeof StyleKind.schema>>;
export type RGB = [number, number, number];
export interface Image { width: number; height: number; data: Uint8ClampedArray }

export const rgb = (c: number): RGB => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
export const mix = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const scale = (a: RGB, k: number): RGB => [a[0] * k, a[1] * k, a[2] * k];

/** A repeatable random number from 0 to 1 for a place. */
export function hash(x: number, y: number, seed = 0): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** Smooth noise that repeats every `period` cells. */
export function noise(x: number, y: number, seed: number, period = 1 << 20): number {
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const m = (v: number): number => ((v % period) + period) % period;
  const s = (k: number): number => k * k * (3 - 2 * k);
  const a = hash(m(x0), m(y0), seed), b = hash(m(x0 + 1), m(y0), seed), c = hash(m(x0), m(y0 + 1), seed), d = hash(m(x0 + 1), m(y0 + 1), seed);
  return (a + (b - a) * s(fx)) * (1 - s(fy)) + (c + (d - c) * s(fx)) * s(fy);
}
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export const bayer = (x: number, y: number): number => (BAYER[(y & 3) * 4 + (x & 3)]! + 0.5) / 16 - 0.5;

/** The style's colours, and the five shades of each. */
export class Palette {
  readonly style: Style;
  readonly #named: Map<string, RGB>;
  readonly #ramps = new Map<string, RGB[]>();
  constructor(style: Style) {
    this.style = style;
    this.#named = new Map(style.colors.map((c) => [c.name, rgb(c.value)]));
  }
  has(name: string): boolean { return this.#named.has(name) || /^#[0-9a-f]{6}$/i.test(name); }
  color(name: string): RGB {
    if (name.startsWith('#')) return rgb(Number.parseInt(name.slice(1), 16));
    return this.#named.get(name) ?? [255, 0, 255];
  }
  /** Darkest to lightest. Shadows lean to the style's shadow colour and lights to its highlight. */
  ramp(name: string): RGB[] {
    let r = this.#ramps.get(name);
    if (r !== undefined) return r;
    const s = this.style, base = this.#grade(this.color(name));
    const dark = rgb(s.shadow), light = rgb(s.highlight), c = s.contrast;
    // A dark colour keeps its darkness: black hair takes less of the highlight than a white wall.
    const shine = s.highlightPull * (0.3 + 0.7 * Math.min(1, (base[0] * 0.3 + base[1] * 0.59 + base[2] * 0.11) / 130));
    r = [
      mix(scale(base, 1 - 0.62 * c), dark, s.shadowPull), mix(scale(base, 1 - 0.34 * c), dark, s.shadowPull * 0.6), base,
      mix(scale(base, 1 + 0.16 * c), light, shine * 0.7), mix(scale(base, 1 + 0.3 * c), light, Math.min(0.8, shine * 1.7)),
    ].map((x) => x.map((v) => Math.max(0, Math.min(255, Math.round(v)))) as RGB);
    this.#ramps.set(name, r);
    return r;
  }
  #grade(c: RGB): RGB {
    const l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
    return mix([l, l, l], c, this.style.saturation);
  }
}

/** The alpha that marks a pixel as shining by itself. */
export const GLOW = 250;

/** Where light comes from in every drawing: up, left and toward the viewer. */
const LIGHT = [-0.46, -0.66, 0.6] as const;

export type Point = readonly [number, number];

/** The middle of a shade, so that an evenly lit surface is one clean colour with no dither in it. */
export const flat = (lum: number): number => (Math.floor(Math.max(0, Math.min(0.999, lum)) * 5) + 0.5) / 5;

export class Pix {
  readonly w: number;
  readonly h: number;
  readonly #mats: string[] = [''];
  readonly mat: Uint8Array;
  readonly lum: Float32Array;
  readonly part: Uint8Array;
  /** The part new shapes belong to. A line is drawn where one part overlaps another. */
  layer = 1;
  /** Added to everything painted, to move a limb or a whole body. */
  ox = 0;
  oy = 0;
  constructor(w: number, h: number) {
    this.w = w; this.h = h;
    this.mat = new Uint8Array(w * h); this.lum = new Float32Array(w * h); this.part = new Uint8Array(w * h);
  }
  #id(m: string): number { let i = this.#mats.indexOf(m); if (i < 0) i = this.#mats.push(m) - 1; return i; }
  /** Paints a pixel: `lum` from 0, darkest, to 1. */
  dot(x: number, y: number, m: string, lum = 0.5): void {
    const X = Math.round(x + this.ox), Y = Math.round(y + this.oy);
    if (X < 0 || Y < 0 || X >= this.w || Y >= this.h) return;
    const i = Y * this.w + X;
    this.mat[i] = this.#id(m); this.lum[i] = lum; this.part[i] = this.layer;
  }
  erase(x: number, y: number): void { const i = Math.round(y + this.oy) * this.w + Math.round(x + this.ox); this.mat[i] = 0; }
  filled(x: number, y: number): boolean { return x >= 0 && y >= 0 && x < this.w && y < this.h && this.mat[y * this.w + x] !== 0; }
  /** A ball: lit as one. */
  oval(cx: number, cy: number, rx: number, ry: number, m: string, bias = 0, test?: (x: number, y: number) => boolean): this {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const u = (x - cx) / rx, v = (y - cy) / ry, d = u * u + v * v;
      if (d > 1 || (test !== undefined && !test(x, y))) continue;
      const n = u * LIGHT[0] + v * LIGHT[1] + Math.sqrt(1 - d) * LIGHT[2];
      this.dot(x, y, m, 0.36 + n * 0.5 + bias);
    }
    return this;
  }
  /** A column whose sides may slope: lit as a cylinder. Widths are half widths at the top and the bottom. */
  tube(cx: number, y0: number, y1: number, top: number, bottom: number, m: string, bias = 0, lean = 0): this {
    for (let y = y0; y <= y1; y++) {
      const k = y1 === y0 ? 0 : (y - y0) / (y1 - y0), half = top + (bottom - top) * k, c = cx + lean * k;
      for (let x = Math.ceil(c - half); x <= Math.floor(c + half); x++) {
        const u = half === 0 ? 0 : (x - c) / (half + 0.5);
        this.dot(x, y, m, 0.42 + (u * LIGHT[0] + Math.sqrt(Math.max(0, 1 - u * u)) * 0.5) * 0.55 - k * 0.12 + bias);
      }
    }
    return this;
  }
  rect(x0: number, y0: number, w: number, h: number, m: string, lum = 0.5): this {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) this.dot(x, y, m, flat(lum));
    return this;
  }
  line(x0: number, y0: number, x1: number, y1: number, m: string, lum = 0.5, thick = 1): this {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) for (let t = 0; t < thick; t++) {
      const steep = Math.abs(y1 - y0) > Math.abs(x1 - x0);
      this.dot(x0 + ((x1 - x0) * i) / n + (steep ? t : 0), y0 + ((y1 - y0) * i) / n + (steep ? 0 : t), m, flat(lum - t * 0.14));
    }
    return this;
  }
  /** A limb between two points, round in section, its half width going from `r0` to `r1`. */
  limb(x0: number, y0: number, x1: number, y1: number, r0: number, r1: number, m: string, bias = 0): this { return this.curve([x0, y0], [(x0 + x1) / 2, (y0 + y1) / 2], [x1, y1], r0, r1, m, bias); }
  /** A bent limb: a lock of hair, a bough, a strap. It starts at `a`, leans toward `b` and ends at `c`. */
  curve(a: Point, b: Point, c: Point, r0: number, r1: number, m: string, bias = 0): this {
    const n = Math.max(4, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) + Math.hypot(c[0] - b[0], c[1] - b[1]))), far = Math.max(r0, r1) + 1, path: [number, number, number][] = [];
    for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; path.push([u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], u * u * a[1] + 2 * u * t * b[1] + t * t * c[1], r0 + (r1 - r0) * t]); }
    const xs = path.map((q) => q[0]), ys = path.map((q) => q[1]);
    for (let y = Math.floor(Math.min(...ys) - far); y <= Math.max(...ys) + far; y++) for (let x = Math.floor(Math.min(...xs) - far); x <= Math.max(...xs) + far; x++) {
      let best = Infinity, u = 0, v = 0;
      for (const [px, py, r] of path) { const R = Math.max(r, 0.55), d = ((x - px) ** 2 + (y - py) ** 2) / (R * R); if (d < best) { best = d; u = (x - px) / R; v = (y - py) / R; } }
      if (best <= 1) this.dot(x, y, m, 0.36 + (u * LIGHT[0] + v * LIGHT[1] + Math.sqrt(1 - best) * LIGHT[2]) * 0.5 + bias);
    }
    return this;
  }
  /** A flat shape with straight sides, lit evenly, or by `light` for each pixel. */
  poly(points: readonly Point[], m: string, light: number | ((x: number, y: number) => number) = 0.5): this {
    const ys = points.map((q) => q[1]);
    for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++) {
      const cuts: number[] = [], Y = y + 0.01;
      points.forEach((q, i) => { const o = points[(i + 1) % points.length]!; if ((q[1] <= Y) !== (o[1] <= Y)) cuts.push(q[0] + ((Y - q[1]) / (o[1] - q[1])) * (o[0] - q[0])); });
      cuts.sort((a, b) => a - b);
      for (let i = 0; i + 1 < cuts.length; i += 2) for (let x = Math.ceil(cuts[i]! - 0.01); x <= cuts[i + 1]! + 0.01; x++) this.dot(x, y, m, typeof light === 'number' ? flat(light) : light(x, y));
    }
    return this;
  }
  /** Lightens or darkens what is painted already, by shades: folds, seams and shine that follow the form beneath. */
  tint(x: number, y: number, by: number): void {
    const X = Math.round(x + this.ox), Y = Math.round(y + this.oy);
    if (this.filled(X, Y)) this.lum[Y * this.w + X]! += by / 5;
  }
  tintLine(x0: number, y0: number, x1: number, y1: number, by: number): this {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1), seen = new Set<string>();
    for (let i = 0; i <= n; i++) { const x = Math.round(x0 + ((x1 - x0) * i) / n), y = Math.round(y0 + ((y1 - y0) * i) / n), k = `${x},${y}`; if (!seen.has(k)) { seen.add(k); this.tint(x, y, by); } }
    return this;
  }
  /** Lines of characters; `key` gives each its material and light. */
  stamp(x0: number, y0: number, rows: readonly string[], key: Readonly<Record<string, readonly [string, number]>>): this {
    rows.forEach((r, y) => [...r].forEach((c, x) => { const k = key[c]; if (k !== undefined) this.dot(x0 + x, y0 + y, k[0], k[1]); }));
    return this;
  }
  mirrored(): Pix {
    const out = new Pix(this.w, this.h);
    out.#mats.splice(0, 1, ...this.#mats);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const i = y * this.w + x, j = y * this.w + (this.w - 1 - x);
      out.mat[j] = this.mat[i]!; out.lum[j] = this.lum[i]!; out.part[j] = this.part[i]!;
    }
    return out;
  }
  /** Colours the drawing. With `outline`, a dark line goes round it and between its parts. */
  finish(p: Palette, outline = true, alpha: (x: number, y: number) => number = () => 255): Image {
    const { w, h } = this, data = new Uint8ClampedArray(w * h * 4), line = rgb(p.style.outline);
    const ramps = this.#mats.map((m) => (m === '' ? [] : p.ramp(m.replace(/^!/, ''))));
    const glows = this.#mats.map((m) => m.startsWith('!'));
    const at = (x: number, y: number): number => (x < 0 || y < 0 || x >= w || y >= h ? 0 : this.mat[y * w + x]!);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, m = this.mat[i]!;
      let c: RGB | undefined;
      if (m !== 0) {
        let s = Math.max(0, Math.min(4.99, this.lum[i]! * 5 + (glows[m] ? 0 : bayer(x, y) * 0.16)));
        if (outline && !glows[m]) {
          const mine = this.part[i]!;
          // A part is edged where it meets one in front of it, below or to the right, away from the light.
          const under = (X: number, Y: number): boolean => at(X, Y) !== 0 && this.part[Y * w + X]! > mine;
          if (under(x, y + 1) || under(x + 1, y) || under(x - 1, y) || under(x, y - 1)) s = Math.max(0, s - 1.7);
        }
        c = ramps[m]![Math.floor(s)]!;
      } else if (outline && (at(x - 1, y) !== 0 || at(x + 1, y) !== 0 || at(x, y - 1) !== 0 || at(x, y + 1) !== 0)) {
        // The outline takes some of the colour beside it, so it sits in the drawing.
        const n = at(x, y + 1) || at(x + 1, y) || at(x - 1, y) || at(x, y - 1);
        c = glows[n] ? undefined : mix(line, ramps[n]![0]!, 0.35);
      }
      if (c === undefined) continue;
      data[i * 4] = c[0]; data[i * 4 + 1] = c[1]; data[i * 4 + 2] = c[2]; // Light that shines by itself: the stage draws this alpha unlit.
      data[i * 4 + 3] = m !== 0 && glows[m] ? GLOW : alpha(x, y);
    }
    return { width: w, height: h, data };
  }
}

export function blit(to: Image, from: Image, x0: number, y0: number): void {
  for (let y = 0; y < from.height; y++) for (let x = 0; x < from.width; x++) {
    const X = x + x0, Y = y + y0;
    if (X < 0 || Y < 0 || X >= to.width || Y >= to.height) continue;
    const i = (y * from.width + x) * 4, j = (Y * to.width + X) * 4, a = from.data[i + 3]! / 255;
    if (a === 0) continue;
    for (let k = 0; k < 3; k++) to.data[j + k] = to.data[j + k]! * (1 - a) + from.data[i + k]! * a;
    to.data[j + 3] = Math.max(to.data[j + 3]!, from.data[i + 3]!);
  }
}
export const image = (width: number, height: number): Image => ({ width, height, data: new Uint8ClampedArray(width * height * 4) });
