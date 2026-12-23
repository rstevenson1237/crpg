// Things that are not people. Each is drawn at any size: on a map cell, or filling a portrait.

import { type Look } from './people.ts';
import { Pix } from './pix.ts';

const W = 48, H = 56, FOOT = 52;

/** `k` is the size: 1 fills a map cell. `drop` lowers a portrait's subject, to frame its face. */
export function creature(l: Look, row: 'down' | 'up' | 'side', frame: number, k = 1, big?: Pix): Pix {
  const p = big ?? new Pix(Math.round((W * k) / 2) * 2, Math.round((H * k) / 4) * 4);
  const cx = p.w / 2, foot = big === undefined ? p.h - Math.round((H - FOOT) * k) : p.h - (l.body === 'warden' ? -10 : 6);
  const step = frame === 1 ? 1 : frame === 2 ? -1 : 0, attack = frame === 4, side = row === 'side', up = row === 'up';
  const lunge = attack ? 3 : 0, c = l.color, a = l.accent;
  p.ox = side ? lunge : 0;
  switch (l.body) {
    case 'leech': {
      // A slug as long as an arm, reared up, with a ring of teeth.
      const rise = attack ? 5 : 0;
      p.layer = 1; p.oval(cx - (side ? 7 * k : 0), foot - 4 * k, (side ? 13 : 10) * k, 4.6 * k, c, -0.05);
      for (let i = 0; i < 5; i++) { p.layer = 2 + i; p.oval(cx + (side ? (-4 + i * 2) * k : step * i * 0.5), foot - (6 + i * 4.4) * k - rise * (i / 4), (8 - i * 0.6) * k, 4.6 * k, i % 2 ? a : c, 0.02); }
      p.layer = 8;
      if (!up) { const hy = foot - 25 * k - rise, hx = cx + (side ? 7 * k : 0); p.oval(hx, hy, 4.6 * k, 4 * k, '#5a1828', 0.05); p.oval(hx, hy, 2.4 * k, 2 * k, '#180810', -0.2); for (let i = 0; i < 6; i++) p.dot(hx + Math.cos(i) * 3.4 * k, hy + Math.sin(i) * 3 * k, 'cloth-white', 0.95); }
      break;
    }
    case 'crab': {
      const y = foot - 9 * k;
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { p.layer = 1; p.line(cx + s * 8 * k, y + 1, cx + s * (13 + i * 2.4) * k, foot - 1 - ((i + (step > 0 ? 1 : 0)) % 2) * 2, a, 0.36, 2); }
      p.layer = 3; p.oval(cx, y, 12 * k, 7.4 * k, c, 0.02);
      for (let i = 0; i < 7; i++) p.oval(cx - 8 * k + i * 2.6 * k, y - 3 * k + ((i * 5) % 7) * 0.5, 1.4, 1.2, a, 0.2);
      if (!up) for (const s of [-1, 1]) { p.layer = 5; const h = attack ? 9 : 0; p.line(cx + s * 9 * k, y, cx + s * 12 * k, y - 4 - h, c, 0.5, 3); p.oval(cx + s * 13 * k, y - 7 * k - h, 4.6 * k, 5.2 * k, c, 0.06); p.line(cx + s * 13 * k, y - 12 * k - h, cx + s * 12.6 * k, y - 7 * k - h, '#180810', 0.1, 2); p.layer = 6; p.line(cx + s * 3 * k, y - 5 * k, cx + s * 3 * k, y - 10 * k, c, 0.4); p.oval(cx + s * 3 * k, y - 11 * k, 1.8, 1.8, '#e8f0c0', 0.3); p.dot(cx + s * 3 * k, y - 11 * k, '#101018', 0); }
      break;
    }
    case 'wisp': {
      const y = foot - (24 + step * 2) * k;
      for (let i = 0; i < 9; i++) p.oval(cx + Math.sin(i * 0.9 + frame) * 3 * (i / 5) * k, y + (4 + i * 2.2) * k, (7.5 - i * 0.75) * k, 3.4 * k, `!${c}`, -0.24 - i * 0.02);
      p.oval(cx, y, 9 * k, 9.5 * k, `!${c}`, 0.02); p.oval(cx, y + 1, 5.6 * k, 6 * k, `!${a}`, 0.35);
      if (!up) for (const s of side ? [1] : [-1, 1]) p.oval(cx + s * 3 * k, y, 1.5 * k, 2.3 * k, '#102030', -0.3);
      break;
    }
    case 'slime': {
      const squash = step * 1.4 + (attack ? -3 : 0), y = foot - (8 - squash) * k;
      p.oval(cx, y, (13 + squash) * k, (10 - squash) * k, c, 0.05, (_x, Y) => Y < foot); p.oval(cx, foot - 3 * k, (14 + squash) * k, 3.6 * k, c, -0.08);
      p.oval(cx - 5 * k, y - 4 * k, 3 * k, 1.8 * k, 'cloth-white', 0.4);
      if (!up) for (const s of side ? [2, 7] : [-3.4, 3.4]) { p.oval(cx + s * k, y + 1 * k, 1.5 * k, 2.2 * k, '#101828', -0.2); p.dot(cx + s * k - 1, y, 'cloth-white', 1); }
      break;
    }
    case 'bat': {
      const y = foot - (22 + step * 2) * k, flap = step === 0 ? -6 : step * 7;
      for (const s of [-1, 1]) for (let i = 0; i < 17; i++) { p.layer = 1; const top = y + (flap * i) / 14 - Math.sin((i / 16) * Math.PI) * 5, deep = 9 - i * 0.35 - ((i % 6) < 2 ? 3 : 0); for (let j = 0; j < deep * k; j++) p.dot(cx + s * (4 + i) * k, top + j, i % 6 === 0 || j < 2 ? c : a, i % 6 === 0 || j < 2 ? 0.5 : 0.4 - j * 0.02); }
      p.layer = 3; p.oval(cx, y + 2 * k, 5 * k, 7 * k, c, 0); for (const s of [-1, 1]) p.line(cx + s * 3 * k, y - 4 * k, cx + s * 4 * k, y - 9 * k, c, 0.4, 2);
      if (!up) { for (const s of side ? [1] : [-1, 1]) p.oval(cx + s * 2.2 * k, y - 1 * k, 1.2 * k, 1.2 * k, '!cloth-red', 0.4); for (const s of [-1, 1]) p.line(cx + s * k, y + 3 * k, cx + s * k, y + 5 * k, 'cloth-white', 0.95); }
      break;
    }
    case 'hound': {
      const y = foot - 12 * k, s = side ? 1 : 0;
      if (side) for (const [x, d] of [[-8, step], [-5, -step], [6, -step], [9, step]] as const) { p.layer = 1; p.tube(cx + x * k, y + 2, foot - 1, 2, 1.4, c, -0.1, d * 3); }
      else for (const x of [-4, 4]) { p.layer = 1; p.tube(cx + x * k, y, foot - 1 - (step === Math.sign(x) ? 2 : 0), 2.2, 1.8, c, -0.06); }
      p.layer = 3; p.oval(cx, y - 1, (side ? 12 : 7) * k, 6.5 * k, c); p.layer = 5; p.oval(cx + s * 11 * k, y - 8 * k, 6 * k, 5.6 * k, c, 0.05);
      if (!up) { p.oval(cx + s * 16 * k, y - 6 * k, 3.6 * k, 2.8 * k, a, 0); for (const e of side ? [1] : [-1, 1]) p.oval(cx + s * 11 * k + e * 2.4 * k, y - 9 * k, 1.3, 1.5, '!lamp', 0.5); }
      for (const e of [-1, 1]) p.tube(cx + s * 9 * k + e * 4 * k, y - 16 * k, y - 11 * k, 0.4, 2, c, 0, 0);
      break;
    }
    default: {
      // The Bell-Warden: a drowned ringer inside the bell that took him.
      const y = foot - (big === undefined ? 34 : 27) * k, sway = step;
      p.layer = 1; if (!up) p.tube(cx, y - 6 * k, foot - 2, 9 * k, 17 * k, 'cloth-black', -0.14);
      for (let i = 0; i < 7; i++) p.line(cx - 15 * k + i * 5 * k, foot - 7, cx - 16 * k + i * 5 * k + (i % 2 ? 2 : -1), foot, c, 0.18, 2);
      p.layer = 3; p.tube(cx + sway, y + 1, y + 16 * k, 9.4 * k, 11 * k, a, 0.02); p.tube(cx + sway, y + 16 * k, y + 20 * k, 11 * k, 14.4 * k, a, -0.04); p.tube(cx + sway, y + 20 * k, y + 22 * k, 14.6 * k, 14.6 * k, a, 0.14);
      p.line(cx - 10 * k, y + 5 * k, cx + 10 * k, y + 5 * k, a, 0.14); p.line(cx - 10 * k, y + 13 * k, cx + 10 * k, y + 13 * k, a, 0.14);
      p.line(cx + 4 * k, y + 5 * k, cx + 7 * k, y + 12 * k, '#0c1418', 0.1); p.line(cx + 7 * k, y + 12 * k, cx + 4 * k, y + 17 * k, '#0c1418', 0.1);
      for (let i = 0; i < 8; i++) p.dot(cx - 8 * k + ((i * 11) % 17) * k, y + (3 + ((i * 7) % 15)) * k, 'foliage', 0.55);
      for (const s of [-1, 1]) { p.layer = 5; const h = attack ? -12 : step * s * 2; p.line(cx + s * 9 * k, y + 5 * k, cx + s * 17 * k, y + 13 * k + h, l.skin, 0.4, 4); p.oval(cx + s * 17 * k, y + 16 * k + h, 3.4 * k, 3.6 * k, l.skin); for (let i = 0; i < 3; i++) p.line(cx + s * (15 + i * 2) * k, y + 18 * k + h, cx + s * (15 + i * 2.4) * k, y + 23 * k + h, l.skin, 0.28); if (s < 0) { p.line(cx - 17 * k, y + 16 * k + h, cx - 18 * k, foot - 2 + Math.min(0, h), 'wood', 0.5, 3); p.oval(cx - 18 * k, foot - 5 + Math.min(0, h), 5 * k, 4 * k, 'metal', 0); } }
      p.layer = 7; p.oval(cx, y - 5 * k, 8 * k, 8.4 * k, l.skin, -0.02);
      p.layer = 8; p.oval(cx, y - 7 * k, 10.5 * k, 10.5 * k, c, -0.02, (X, Y) => up || ((X - cx) / (7 * k)) ** 2 + ((Y - y + 4 * k) / (8 * k)) ** 2 > 1);
      if (!up) for (const s of [-1, 1]) { p.oval(cx + s * 3 * k, y - 5 * k, 2.2 * k, 2.6 * k, '#081018', -0.3); p.oval(cx + s * 3 * k, y - 5 * k, 1.2 * k, 1.4 * k, '!ghost', 0.4); }
      if (!up) p.line(cx - 2 * k, y + 0.5, cx + 2 * k, y + 0.5, '#081018', 0.1);
    }
  }
  return p;
}
