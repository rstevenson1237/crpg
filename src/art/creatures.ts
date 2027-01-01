// Things that are not people. Each is drawn at any size: on a map cell, or filling a portrait.

import { type Look } from './people.ts';
import { Pix } from './pix.ts';

const W = 48, H = 56, FOOT = 52, INK = '#141019';

/** `k` is the size: 1 fills a map cell. `drop` lowers a portrait's subject, to frame its face. */
export function creature(l: Look, row: 'down' | 'up' | 'side', frame: number, k = 1, big?: Pix): Pix {
  const p = big ?? new Pix(Math.round((W * k) / 2) * 2, Math.round((H * k) / 4) * 4);
  const cx = p.w / 2, foot = big === undefined ? p.h - Math.round((H - FOOT) * k) : p.h - (l.body === 'warden' ? -10 : l.body === 'dragon' ? -16 : l.body === 'wraith' ? 0 : 6);
  const step = frame === 1 ? 1 : frame === 2 ? -1 : 0, attack = frame === 4, side = row === 'side', up = row === 'up';
  const c = l.color, a = l.accent;
  /** Everything below is laid out from the foot, in the units of a full cell. */
  const X = (x: number): number => cx + x * k, Y = (y: number): number => foot - y * k;
  const oval = (x: number, y: number, rx: number, ry: number, m: string, bias = 0): void => { p.oval(X(x), Y(y), rx * k, ry * k, m, bias); };
  const curve = (q: readonly [number, number, number, number, number, number], r0: number, r1: number, m: string, bias = 0): void => { p.curve([X(q[0]), Y(q[1])], [X(q[2]), Y(q[3])], [X(q[4]), Y(q[5])], r0 * k, r1 * k, m, bias); };
  const line = (x0: number, y0: number, x1: number, y1: number, by: number): void => { p.tintLine(X(x0), Y(y0), X(x1), Y(y1), by); };
  const speck = (x: number, y: number, m: string, lum: number): void => { p.dot(X(x), Y(y), m, lum); };
  const sides = side ? [1] : [-1, 1];
  switch (l.body) {
    case 'leech': {
      // A banded slug as long as a leg, reared up, its mouth a ring of hooks.
      const rise = attack ? 6 : frame === 3 ? 3 : 0, reach = side ? (attack ? 13 : 7) : 0, sway = step * 1.6;
      p.layer = 1; curve(side ? [-16, 2, -8, 6, 2, 5] : [-11, 2, 0, 1, 11, 2.4], side ? 1.6 : 2.4, side ? 6 : 3, c, -0.1); if (!side) oval(0, 4, 12, 5, c, -0.06);
      for (let i = 0; i < 7; i++) {
        const t = i / 6, x = reach * t ** 1.4 + sway * Math.sin(t * 3), y = 6 + i * (3.4 + rise * 0.16); p.layer = 2 + i;
        oval(x, y, 8.6 - i * 0.55, 4.4, i % 2 ? a : c, i % 2 ? 0.02 : 0.05); if (!up) oval(x + (side ? 3 : 0), y - 0.6, 4 - i * 0.3, 2.6, 'reed', -0.02);
        speck(x - 5, y + 2, 'cloth-white', 0.95); speck(x - 4, y + 2.6, 'cloth-white', 0.95);
      }
      const hx = reach * 1.12 + sway * 0.2, hy = 29 + rise; p.layer = 10; oval(hx, hy, 6.4, 5.6, c, 0.05);
      if (!up) {
        const mx = hx + (side ? 2.4 : 0); p.layer = 11; oval(mx, hy, side ? 4 : 5, 4.6, 'flower', -0.12); oval(mx, hy, side ? 2.6 : 3.4, 3.1, '#200a12', -0.3);
        for (let i = 0; i < 9; i++) { const g = (i / 9) * Math.PI * 2; speck(mx + Math.cos(g) * (side ? 3 : 3.8), hy + Math.sin(g) * 3.4, 'cloth-white', 0.95); }
        for (const s of side ? [-1] : [-1, 1]) for (let i = 0; i < 2; i++) speck(hx + s * (5 - i * 1.2), hy + 3 + i * 1.6, '!lamp', 0.8);
      }
      break;
    }
    case 'crab': {
      const h = attack ? 9 : frame === 3 ? 5 : 0, lift = step === 0 ? 0 : 1;
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { p.layer = 1 + i; const up2 = (i + (step > 0 ? 1 : 0)) % 2 ? lift * 2 : 0; curve([s * 8, 8 - i, s * (14 + i), 12 - i * 2.6 + up2, s * (17 - i * 1.4), up2], 1.7, 0.8, c, s < 0 ? -0.08 : -0.2); }
      p.layer = 6; oval(0, 7, 13, 6, c, -0.12); p.layer = 7; oval(0, 10, 13.6, 7, c, 0.05);
      // Knobs along the shell's rim, and the little bells that have grown into it.
      for (let i = 0; i < 9; i++) { const g = Math.PI * (0.1 + (i / 8) * 0.8); oval(Math.cos(g) * 12, 10 + Math.sin(g) * 5.6, 1.3, 1.1, c, 0.16); }
      line(-6, 13, -3, 10, -1); line(6, 13, 3, 10, -1); line(-3, 10, 3, 10, -1);
      for (const [x, y] of [[-6, 15], [1, 17], [7, 14]] as const) { p.layer++; p.tube(X(x), Math.round(Y(y + 2)), Math.round(Y(y - 1)), 1 * k, 2.6 * k, 'bell', 0.1); speck(x, y - 2, 'metal', 0.9); }
      if (!up) {
        p.layer = 14; for (let i = -3; i <= 3; i++) speck(i, 5 + (i % 2 ? 0.8 : 0), 'cloth-black', 0.2);
        for (const s of [-1, 1]) {
          p.layer = 15; curve([s * 10, 8, s * 17, 8 + h * 0.4, s * 16, 12 + h], 2.4, 2.2, c, s < 0 ? 0 : -0.1);
          p.layer = 16; oval(s * 16, 16 + h, 5.2, 5, c, s < 0 ? 0.06 : -0.04); p.layer = 17; curve([s * 13, 17 + h, s * 11, 22 + h, s * 15, 24 + h], 2, 0.6, c, 0.08); p.layer = 18; curve([s * 18, 17 + h, s * 21, 22 + h, s * 17, 25 + h], 2.4, 0.6, c, s < 0 ? 0.08 : -0.06);
          p.layer = 19; p.line(X(s * 3), Y(13), X(s * 4), Y(18), c, 0.5); oval(s * 4, 19, 2, 2, 'cloth-white', 0.14); speck(s * 4 + (side ? 1 : 0), 19, INK, 0.1); speck(s * 4 + (side ? 1 : 0), 18, INK, 0.1);
        }
      }
      break;
    }
    case 'wisp': {
      // A drowned light: a bright heart, a hooded flame round it, and tongues that trail.
      const y = 26 + step * 2 + (attack ? -2 : 0), w = Math.sin(frame * 1.4) * 2;
      for (const [x0, x1, x2, low, r] of [[-3, -8, -4, 6, 3.4], [3, 8, 3, 2, 3.6], [0, 3, -2, -1, 3], [-5, -10, -9, 12, 2.2], [5, 10, 10, 11, 2.2]] as const) curve([x0, y - 4, x1 + w, y - 12, x2 - w, low + 3], r, 0.4, `!${c}`, -0.24);
      for (const [x0, x1, h] of [[-5, -8, 9], [0, 2, 14], [5, 8, 10]] as const) curve([x0, y + 4, x1 * 0.7, y + 8, x1 + w * 0.6, y + h], 4, 0.4, `!${c}`, -0.12);
      oval(0, y, 9.6, 9.8, `!${c}`, 0); oval(0, y, 7, 7.4, `!${a}`, -0.06); oval(-1, y + 1.6, 4.6, 4.4, `!${a}`, 0.3);
      if (!up) { for (const s of side ? [3] : [-3, 3]) { oval(s, y + 0.6, 1.9, 2.7, '#143048', -0.24); speck(s - 0.6, y + 1.6, '!cloth-white', 0.95); } if (attack) oval(side ? 3.4 : 0, y - 4.4, 2.2, 2.2, '#143048', -0.2); else p.line(X(side ? 2 : -1), Y(y - 4), X(side ? 4 : 1), Y(y - 4), '#143048', 0.3); }
      for (const [x, d] of [[-13, 6], [12, 0], [-11, -7], [13, -10]] as const) speck(x + step, y + d + (frame % 2) * 2, `!${c}`, 0.9);
      break;
    }
    case 'slime': {
      const q = step * 1.4 + (attack ? -3 : 0), w = 13 + q, h = 17 - q;
      for (let y = 0; y <= h; y += 0.5 / k) { const v = y / h, half = w * (v < 0.25 ? 1 + 0.08 * Math.sin(v * 12) : Math.sqrt(Math.max(0, 1 - ((v - 0.25) / 0.75) ** 2.2))); for (let x = -half; x <= half; x += 0.5 / k) { const u = x / w; speck(x, y, c, 0.62 - u * 0.24 - (v < 0.16 ? 0.24 : 0) + (v > 0.7 ? 0.12 : 0) - (Math.abs(u) > 0.84 ? 0.1 : 0)); } }
      oval(4, 6, 3, 2.4, c, -0.3); oval(-7, 5, 1.8, 1.6, c, 0.1); curve([-8, h * 0.62, -7, h * 0.84, -2, h * 0.9], 1.3, 0.8, 'cloth-white', 0.3); speck(-9, h * 0.5, 'cloth-white', 0.9);
      if (!up) { for (const s of side ? [3, 8] : [-4, 4]) { oval(s, 8.6, 2, 2.9, INK, -0.2); speck(s - 0.7, 9.8, 'cloth-white', 1); speck(s, 9.8, 'cloth-white', 1); } if (attack) oval(side ? 6 : 0, 4.6, 2.6, 2, INK, -0.2); else p.line(X(side ? 4 : -1), Y(5), X(side ? 7 : 1), Y(5), INK, 0.2); }
      break;
    }
    case 'bat': {
      const y = 25 + step * 2, flap = step === 0 ? 7 : step * -8;
      for (const s of [-1, 1]) {
        // Skin stretched between fingers, scalloped along the edge.
        p.layer = 1; const tip = [s * 21, y + flap] as const, mid = [s * 11, y + flap * 0.9 + 6] as const;
        for (let i = 0; i <= 40; i++) { const t = i / 40, x = 3 + t * 18, top = t < 0.5 ? y + 2 + (mid[1] - y - 2) * (t * 2) : mid[1] + (tip[1] - mid[1]) * (t * 2 - 1), deep = 11 - t * 6 - Math.abs(Math.sin(t * Math.PI * 3)) * 3.4; for (let j = 0; j < deep; j += 0.5) speck(s * x, top - j, a, 0.5 - j * 0.024 - (s > 0 ? 0.14 : 0)); }
        p.layer = 2; curve([s * 3, y + 2, s * 6, y + 4, mid[0], mid[1]], 1.4, 1, c, 0.04); curve([mid[0], mid[1], s * 17, (mid[1] + tip[1]) / 2 + 2, tip[0], tip[1]], 1, 0.6, c, 0.04); for (const e of [7, 13]) curve([mid[0], mid[1], s * e, mid[1] - 5, s * e, mid[1] - 9], 0.6, 0.5, c, 0.04); speck(mid[0], mid[1] + 1.4, 'cloth-white', 0.9);
      }
      p.layer = 4; oval(0, y - 2, 4.6, 6.6, c, 0); for (let i = 0; i < 8; i++) p.tint(X(-3 + ((i * 5) % 7)), Y(y - 5 + ((i * 3) % 6)), 1); p.layer = 5; for (const s of [-1, 1]) { curve([s * 2.6, y + 7, s * 4, y + 11, s * 5, y + 14], 2.2, 0.4, c, 0.04); curve([s * 1.6, y - 7, s * 2, y - 10, s * 2.6, y - 11], 0.9, 0.5, c, 0); } p.layer = 6; oval(0, y + 5, 4.6, 4.2, c, 0.06);
      if (!up) { for (const s of side ? [2] : [-2, 2]) { oval(s, y + 5.6, 1.4, 1.3, '!cloth-red', 0.3); } p.line(X(-2), Y(y + 2.6), X(2), Y(y + 2.6), INK, 0.2); for (const s of [-1, 1]) speck(s * 1.4, y + 1.6, 'cloth-white', 0.98); }
      break;
    }
    case 'hound': {
      const leg = (x: number, d: number, bias: number, layer: number): void => { p.layer = layer; curve([x, 11, x + d * 0.3 - 1.4, 6, x + d, 1.4], 2.7, 1.5, c, bias); oval(x + d + (side ? 1.2 : 0), 1.2, 2.4, 1.4, c, bias); };
      if (side) {
        const s = attack ? 6 : step * 4; leg(-8, s, -0.2, 1); leg(8, -s, -0.2, 1); p.layer = 2; curve([-12, 14, -19, 16, -20, 23], 1.8, 0.6, c, 0);
        p.layer = 3; curve([-10, 13, 0, 16, 9, 15], 6, 7, c, 0); leg(-10, -s, 0, 4); leg(6, s, 0, 5);
        for (let i = 0; i < 9; i++) { p.layer = 6; curve([-9 + i * 2.4, 18 + i * 0.4, -10 + i * 2.4, 21 + i * 0.4, -12 + i * 2.4, 22 + i * 0.5], 1.4, 0.3, a, 0); }
        p.layer = 7; curve([8, 17, 12, 21, 15, 22], 5.4, 5, c, 0.03); p.layer = 8; curve([16, 22, 20, 20, 24, 19], 3.6, 2, c, 0.03); oval(24, 20, 1.3, 1.1, INK, -0.2); curve([16, 18, 20, 16, 22, attack ? 13 : 16.4], 1.8, 1, c, -0.14); for (const x of [18, 20, 22]) speck(x, 17.4, 'cloth-white', 0.96);
        p.layer = 9; curve([13, 26, 11, 30, 9, 32], 2, 0.4, c, 0); oval(17, 23.6, 1.3, 1, '!lamp', 0.5); for (let i = 0; i < 6; i++) line(-6 + i * 2.6, 13, -5 + i * 2.6, 11, -1);
      } else {
        for (const x of [-5, 5]) leg(x, step === Math.sign(x) ? 0.6 : 0, x < 0 ? 0 : -0.12, up ? 5 : 3); p.layer = 4; oval(0, 13, 8, 8, c, 0); for (let i = 0; i < 7; i++) { p.layer = 5; curve([-6 + i * 2, 17, -7 + i * 2.3, 20, -8 + i * 2.6, 21 + (i % 2)], 1.6, 0.4, a, 0); }
        if (up) { p.layer = 8; curve([0, 14, 4 + step, 20, 2 + step * 2, 26], 1.8, 0.6, c, 0.04); break; }
        p.layer = 7; oval(0, 20, 7, 6.2, c, 0.05); for (const s of [-1, 1]) { curve([s * 5, 24, s * 7, 28, s * 7, 31], 2.2, 0.4, c, s < 0 ? 0.04 : -0.08); oval(s * 3, 21.4, 1.5, 1.1, '!lamp', 0.5); } p.layer = 8; oval(0, 16.6, 3.8, 3.4, c, 0.08); oval(0, 18.4, 1.7, 1.2, INK, -0.2); p.line(X(-2.4), Y(15), X(2.4), Y(15), INK, 0.2); for (const x of [-2, 2]) speck(x, 14, 'cloth-white', 0.96);
      }
      break;
    }
    case 'dragon': {
      // Wings half raised, a plated chest, and a neck that carries the head above all of it. A whelp is the same beast, drawn small.
      const spikes = (pts: readonly (readonly [number, number])[]): void => { for (const [x, y] of pts) curve([x, y, x, y + 2, x - (side ? 1.4 : 0), y + 3.6], 1.3, 0.3, a, 0); };
      const claw = (x: number, layer: number, bias: number): void => { p.layer = layer; oval(x, 1.8, 3.6, 2, c, bias); for (const d of [-2.2, 0, 2.2]) curve([x + d, 1.6, x + d * 1.2, 0.8, x + d * 1.3, 0], 0.8, 0.4, 'cloth-white', 0.1); };
      const wing = (root: readonly [number, number], wrist: readonly [number, number], tips: readonly (readonly [number, number])[], layer: number, shade: number): void => {
        p.layer = layer; const web: [number, number][] = [[X(root[0]), Y(root[1])], [X(wrist[0]), Y(wrist[1])]];
        tips.forEach(([x, y], i) => { const n = tips[i + 1] ?? root; web.push([X(x), Y(y)], [X((x + n[0]) / 2 + (wrist[0] - (x + n[0]) / 2) * 0.16), Y((y + n[1]) / 2 + (wrist[1] - (y + n[1]) / 2) * 0.16)]); });
        p.poly(web, a, (x, y) => 0.44 + shade - (Math.hypot(x - X(wrist[0]), y - Y(wrist[1])) / (30 * k)) * 0.24);
        p.layer = layer + 1; for (const [x, y] of tips) curve([wrist[0], wrist[1], (wrist[0] + x) / 2, (wrist[1] + y) / 2 + 1, x, y], 0.9, 0.4, c, shade);
        curve([root[0], root[1], (root[0] + wrist[0]) / 2, (root[1] + wrist[1]) / 2 + 1.5, wrist[0], wrist[1]], 2, 1.2, c, shade); curve([wrist[0], wrist[1], wrist[0], wrist[1] + 2, wrist[0] + 0.6, wrist[1] + 3.6], 0.8, 0.3, 'cloth-white', 0.1);
      };
      const beat2 = step * 2 + (attack ? 3 : frame === 3 ? 2 : 0);
      if (side) {
        const dip = attack ? -7 : frame === 3 ? 1 : 0, reach = attack ? 3 : 0;
        wing([1, 21], [-7, 38 + beat2], [[-21, 36 + beat2], [-22, 27], [-15, 19]], 1, -0.16);
        p.layer = 3; curve([-10, 11, -18, 5, -23, 4], 4.4, 1, c, -0.04); curve([-22, 4, -23.4, 5, -23.4, 8], 1, 0.4, a, 0);
        claw(-3 + step * 2, 4, -0.2); p.layer = 4; curve([-4, 12, -6, 7, -3 + step * 2, 3], 3.6, 2, c, -0.18); claw(10 - step * 2, 4, -0.2); curve([8, 13, 10, 8, 10 - step * 2, 3], 3, 1.8, c, -0.18);
        p.layer = 6; curve([-9, 13, 0, 15, 7, 16], 7, 7.4, c, 0.02); for (let i = 0; i < 6; i++) line(-6 + i * 2.8, 8.6 + i * 0.4, -5 + i * 2.8, 11 + i * 0.5, 1);
        claw(-9 - step * 2, 8, 0); p.layer = 8; oval(-8, 10, 5, 5.6, c, 0.05); curve([-8, 8, -11, 5, -9 - step * 2, 3], 3, 2, c, 0); claw(6 + step * 2, 8, 0); curve([5, 12, 7, 7, 6 + step * 2, 3], 3, 1.8, c, 0);
        p.layer = 9; spikes([[-12, 15], [-8, 18.4], [-4, 20.6], [0, 22]]);
        p.layer = 10; curve([6, 18, 14, 22 + dip, 10 + reach * 0.4, 33 + dip], 5.6, 3.6, c, 0.04); spikes([[5, 24 + dip * 0.4], [7.6, 29 + dip * 0.8], [6.4 + reach * 0.4, 34 + dip]]);
        const hx = 11.6 + reach * 0.4, hy = 37 + dip; p.layer = 12; for (const d of [0, 2]) curve([hx - 2, hy + 2, hx - 6, hy + 4 + d, hx - 9, hy + 3 + d * 2], 1.4, 0.3, 'cloth-white', -0.1); oval(hx, hy, 5, 4.2, c, 0.06);
        p.layer = 13; if (attack) { curve([hx + 3, hy - 1, hx + 6, hy - 3, hx + 8, hy - 5], 1.8, 1, c, -0.1); oval(hx + 7, hy - 1.6, 2.6, 1.8, '!lamp', 0.2); } curve([hx + 2, hy + 0.4, hx + 6, hy, hx + 9.4, hy - 0.6], 2.9, 1.9, c, 0.08); if (!attack) line(hx + 3, hy - 2, hx + 10, hy - 2, -2);
        speck(hx + 9.6, hy + 0.6, INK, 0.1); p.layer = 14; oval(hx + 1.8, hy + 1.6, 1.4, 1.1, '!lamp', 0.5); speck(hx + 2.1, hy + 1.6, INK, 0.1); line(hx, hy + 3.2, hx + 4, hy + 2.6, -1.4);
        wing([-1, 20], [-5, 40 + beat2], [[-18, 42 + beat2], [-22, 32], [-17, 22]], 16, 0.06); break;
      }
      for (const s of [-1, 1]) wing([s * 6, 22], [s * 13, 39 + beat2], [[s * 23.4, 35 + beat2], [s * 22, 24], [s * 15, 15]], up ? 20 : 1, s < 0 ? 0.06 : -0.06);
      p.layer = 3; curve([8, 7, 17, 1, 20, 6], 4, 1.8, c, -0.1); curve([20, 6, 22, 9, 19.6, 11 + step], 1.8, 0.7, c, -0.06); curve([19.6, 11 + step, 20, 13, 21, 14 + step], 1.5, 0.3, a, 0);
      for (const s of [-1, 1]) { claw(s * 10, 4, s < 0 ? 0 : -0.14); p.layer = 4; oval(s * 8.4, 8, 4.8, 6, c, s < 0 ? 0.02 : -0.14); }
      p.layer = 6; oval(0, 13.6, 9.4, 10.4, c, 0.03);
      if (up) { p.layer = 24; spikes([[0, 6], [0, 11], [0, 16], [0, 21]]); p.layer = 22; curve([0, 20, 0, 28, 0, 35], 5, 4, c, 0.04); p.layer = 25; oval(0, 37, 5.4, 5, c, 0.04); for (const s of [-1, 1]) curve([s * 3, 40, s * 7, 43, s * 7, 48], 1.5, 0.3, 'cloth-white', -0.1); spikes([[0, 26], [0, 31], [0, 36]]); break; }
      // Plates, from the throat to the belly.
      p.layer = 7; for (let i = 0; i < 6; i++) { const y = 5 + i * 3; oval(0, y, 5.6 - Math.abs(i - 2) * 0.5, 2, a, 0.1 - (i % 2) * 0.03); line(-4, y - 1.4, 4, y - 1.4, -1); }
      for (const s of [-1, 1]) { claw(s * 5 + (step === s ? s : 0), 9, s < 0 ? 0.04 : -0.08); p.layer = 9; curve([s * 7.6, 16, s * 8.6, 9, s * 5 + (step === s ? s : 0), 3], 2.8, 1.9, c, s < 0 ? 0.05 : -0.1); }
      const low = attack ? -6 : frame === 3 ? 1 : 0; p.layer = 11; curve([0, 19, step, 25, 0, 32 + low], 5.4, 4.4, c, 0.02); p.layer = 12; for (let i = 0; i < 4; i++) { oval(0, 20 + i * 2.6 + low * i * 0.2, 2.8, 1.6, a, 0.1); line(-2, 19 + i * 2.6 + low * i * 0.2, 2, 19 + i * 2.6 + low * i * 0.2, -1); }
      const hy = 37 + low; p.layer = 13; for (const s of [-1, 1]) { curve([s * 3.4, hy + 3, s * 9, hy + 4, s * 8, hy + 11], 1.9, 0.3, 'cloth-white', s < 0 ? 0 : -0.14); curve([s * 5, hy, s * 9, hy + 1, s * 10.4, hy - 1], 1.5, 0.4, a, 0); }
      p.layer = 14; oval(0, hy, 6, 5.2, c, 0.06); if (attack) { p.layer = 15; oval(0, hy - 6, 3.6, 3.4, c, -0.1); oval(0, hy - 5.4, 2.8, 2.6, '!lamp', 0.15); for (const s of [-2.2, 2.2]) curve([s, hy - 3.6, s, hy - 5, s, hy - 6], 0.7, 0.3, 'cloth-white', 0.3); }
      p.layer = 16; oval(0, hy - 2.8, 4.4, 3.3, c, 0.12); for (const s of [-1, 1]) { speck(s * 1.8, hy - 3.4, INK, 0.1); p.layer = 17; oval(s * 3.5, hy + 1, 1.5, 1.2, '!lamp', 0.5); p.line(X(s * 3.5), Y(hy + 1.6), X(s * 3.5), Y(hy + 0.4), INK, 0.1); line(s * 5.4, hy + 3, s * 1.6, hy + 1.6, -2); }
      if (!attack) { line(-3.4, hy - 4.6, 3.4, hy - 4.6, -1.6); for (const s of [-2.6, 2.6]) speck(s, hy - 5, 'cloth-white', 0.95); } spikes([[0, hy + 4]]);
      break;
    }
    case 'wraith': {
      // A habit with nobody in it: a hood, two long sleeves, and a hem that frays before it reaches the floor.
      const y = step * 1.2 + (attack ? 2 : 0), hem = 5 + y, sway = step * 1.4;
      p.layer = 1;
      for (let v = 0; v <= 1; v += 0.016 / k) { const half = 5.4 + v * 5.6, h = 33 + y - v * (33 + y - hem); for (let x = -half; x <= half; x += 0.5 / k) { const fray = ((Math.floor(x + 40) * 7) % 5) * 1.7; if (h < hem + fray) continue; speck(x + sway * v * v, h, c, 0.56 - (x / half) * 0.16 + Math.sin(x * 0.8 + v * 3) * 0.12 - v * 0.16); } }
      for (const [x, d] of [[-9, 0], [-3, 3], [4, 1], [9, 4]] as const) curve([x + sway, hem + 3, x + sway * 1.4, hem, x + sway * 2, hem - 5 + d], 1.2, 0.3, `!${a}`, -0.3);
      for (const s of side ? [1] : [-1, 1]) {
        const hx = side ? (attack ? 17 : 11) : s * (attack ? 12 : 13), hy = (attack ? 27 : 17) + y; p.layer = 4;
        curve([side ? 1 : s * 5, 30 + y, side ? 7 : s * 11, 27 + y, hx, hy + 2], 3, 4, c, s < 0 ? 0.05 : -0.06); for (const d of [-3, 0, 3]) curve([hx + d, hy, hx + d, hy - 3, hx + d * 1.3, hy - 6 - Math.abs(d) * 0.4], 1, 0.3, c, -0.1);
        if (!up) { p.layer = 5; for (let i = 0; i < 4; i++) curve([hx + (i - 1.5) * 1.5, hy + 1, hx + (i - 1.5) * 1.9, hy - 2, hx + (i - 1.5) * 1.6, hy - 4.6], 0.9, 0.4, l.skin, 0.02); }
      }
      p.layer = 7; oval(0, 30 + y, 7, 4, c, 0.04); p.layer = 8; oval(side ? 1 : 0, 38 + y, 7, 8, c, 0.06); curve([side ? -4 : 0, 44 + y, side ? -7 : 0, 46 + y, side ? -9 : 1, 44 + y], 2.4, 0.8, c, 0);
      if (!up) {
        const fx = side ? 3.4 : 0; p.layer = 9; oval(fx, 37 + y, side ? 4 : 5, 6.2, INK, -0.3); p.layer = 10; oval(fx, 36.4 + y, side ? 2.8 : 3.6, 4.6, l.skin, -0.16);
        for (const s of side ? [1] : [-1, 1]) { oval(fx + s * 1.7, 37.6 + y, 1.2, 1.5, INK, -0.3); speck(fx + s * 1.7, 37.6 + y, `!${a}`, 0.9); } oval(fx, 33.8 + y, attack ? 1.4 : 0.9, attack ? 2.2 : 0.9, INK, -0.3);
      }
      break;
    }
    default: {
      // The Bell-Warden: a drowned ringer inside the bell that took him, cracked, crowned with weed, dragging its clapper.
      const base = big === undefined ? 20 : 23, sway = step * 0.8, up2 = attack ? 13 : frame === 3 ? 9 : 0;
      p.layer = 1;
      // The shroud below the bell, in long wet folds.
      for (let y = 0; y <= base - 8; y += 0.5 / k) { const t = 1 - y / (base - 8), half = 12 + t * 7; for (let x = -half; x <= half; x += 0.5 / k) if (y > ((Math.floor(x + 40) * 7) % 5) * 0.7) speck(x + sway * t, y, 'cloth-black', 0.42 + Math.sin(x * 0.9 + t) * 0.18 * (0.4 + t) - x * 0.008 - (t < 0.25 ? 0.2 : 0)); }
      for (let i = 0; i < 6; i++) curve([-14 + i * 5.6, base - 9, -15 + i * 5.8 + (i % 2) * 2, base - 16, -14 + i * 5.4 + sway, 5 + (i % 3) * 3], 0.9, 0.6, 'foliage', -0.02);
      // The bell: a shoulder, a waist and a flared lip.
      p.layer = 3; const lip = base - 11, crown = base + 11;
      for (let y = lip; y <= crown; y += 0.5 / k) { const t = (crown - y) / (crown - lip), half = 6 + 5.4 * Math.sqrt(t) + (t > 0.66 ? ((t - 0.66) / 0.34) ** 1.7 * 5 : 0); for (let x = -half; x <= half; x += 0.5 / k) { const u = x / half; speck(x + sway * 0.5, y, a, 0.56 - u * 0.26 + (Math.abs(u + 0.5) < 0.1 ? 0.22 : 0) + (t > 0.93 ? 0.14 : 0) - (t < 0.1 ? 0.1 : 0) - (u > 0.8 ? 0.1 : 0)); } }
      for (const [t, w] of [[4, 9.6], [6, 10], [17, 12.6]] as const) line(-w, crown - t, w, crown - t, -1.6);
      for (let i = 0; i < 6; i++) { line(-7 + i * 2.8, crown - 9, -7 + i * 2.8, crown - 13, -1.4); line(-6.2 + i * 2.8, crown - 9, -6.2 + i * 2.8, crown - 12, 0.8); }
      if (!up) { for (const [x0, y0, x1, y1] of [[4, 6, 7, 10], [7, 10, 4, 13], [4, 13, 8, 18], [8, 18, 6, 22], [7, 10, 10, 12]] as const) { p.line(X(x0), Y(crown - y0), X(x1), Y(crown - y1), '#0a1216', 0.1); line(x0 - 1, crown - y0, x1 - 1, crown - y1, 1); } }
      for (let i = 0; i < 12; i++) speck(-9 + ((i * 11) % 19), lip + 1 + ((i * 7) % 9), i % 3 ? 'foliage-2' : 'reed', 0.4 + (i % 2) * 0.2);
      // Long arms. One hand hauls the clapper on its chain.
      for (const s of [-1, 1]) {
        const raise = s < 0 ? up2 : up2 * 0.5, ex = s * 15.5, ey = base + 1 + raise * 0.7, hx = s * 15.5, hy = base - 10 + raise * 1.6 + step * s;
        p.layer = 8; oval(s * 10, base + 7, 4.6, 4.2, 'cloth-black', s < 0 ? 0.04 : -0.08); p.layer = 9; curve([s * 11, base + 6, ex + s * 2, ey, hx, hy], 2.7, 1.9, l.skin, s < 0 ? 0 : -0.12); line(ex - s * 0.4, ey - 3, hx, hy + 2, -1);
        p.layer = 10; for (let i = 0; i < 4; i++) curve([hx + s * (i - 1.5) * 1.3, hy, hx + s * (i - 1) * 2, hy - 3, hx + s * (i - 1.6) * 1.9, hy - 5.6], 1, 0.5, l.skin, i % 2 ? -0.1 : 0.04); oval(hx, hy, 2.7, 2.5, l.skin, 0.04); p.layer = 11; p.tube(X(hx), Math.round(Y(hy + 5)), Math.round(Y(hy + 3)), 2.8 * k, 2.8 * k, 'metal', -0.16);
        if (s < 0) { const low = attack ? hy + 14 : 5; p.layer = 12; for (let i = 0; i < 6; i++) { const t = i / 5; oval(hx - 1.4 * t, hy + (low - hy) * t, 1.1, 1.5, 'metal', i % 2 ? -0.2 : 0.02); } p.layer = 13; oval(hx - 1.5, low, 5.2, 5, 'metal', -0.12); speck(hx - 3.4, low + 2, 'metal', 0.98); line(hx - 5, low - 1, hx + 2, low - 1, -1); }
      }
      // The head in its hood, hair and weed hanging, and a crown of broken bell-frame.
      const hy = base + 16; p.layer = 14; for (const s of [-1, 1]) curve([s * 6, hy + 2, s * 10, hy - 8, s * 8.6 + sway, hy - 17], 3, 0.8, 'hair-black', -0.06);
      p.layer = 15; oval(0, hy, 7, 8, l.skin, -0.02); p.layer = 16; p.oval(cx, Y(hy + 2), 10 * k, 10.4 * k, c, -0.02, (x, y) => up || ((x - cx) / (6.6 * k)) ** 2 + ((y - Y(hy - 0.6)) / (8.4 * k)) ** 2 > 1);
      if (!up) {
        for (const s of [-1, 1]) { oval(s * 2.8, hy + 0.6, 2.3, 2.6, '#081018', -0.3); oval(s * 2.8, hy + 0.4, 1.3, 1.5, '!ghost', 0.2); speck(s * 2.8 - 0.3, hy + 0.8, '!cloth-white', 0.95); line(s * 4.6, hy - 2, s * 3.6, hy - 5, -1); p.line(X(s * 1), Y(hy + 3), X(s * 4.4), Y(hy + 4.4), l.skin, 0.1); }
        oval(0, hy - 5, attack ? 2.8 : 2.2, attack ? 3 : 1.3, '#081018', -0.3); for (const x of [-1.4, 0.2, 1.6]) speck(x, hy - 4.2, 'cloth-white', 0.7); for (let i = 0; i < 3; i++) curve([-5 + i * 5, hy + 8, -5.6 + i * 5.2, hy + 4, -4.8 + i * 4.8, hy + 1 + (i % 2) * 2], 0.7, 0.5, 'foliage-2', -0.04);
      }
      p.layer = 18; for (let i = 0; i < 5; i++) { const x = -8 + i * 4, h = 4 - Math.abs(i - 2) * 0.5 + (i === 3 ? -2 : 0); curve([x * 0.96, hy + 8 - Math.abs(i - 2) * 1.2, x, hy + 10, x * 1.14, hy + 10 + h], 1.3, 0.4, a, 0.08); } p.layer = 19; curve([-9, hy + 6, 0, hy + 11.6, 9, hy + 6], 1.2, 1.2, a, 0.08);
    }
  }
  return p;
}
