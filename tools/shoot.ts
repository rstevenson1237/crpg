// Plays the real page in Chromium and takes pictures: `npm run shots -- [style...] [--only=town,boss]`. The bot plays in Node
// first and keeps a snapshot of each moment worth a picture; the page restores them, so every picture is real play. Needs Playwright, which is not
// a dependency of the game: install it yourself, or run this where it is already there.

import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { createServer } from 'vite';
import { headless } from '../src/headless.ts';
import { Bot } from '../src/bot.ts';
import { thorough } from '../src/routes.ts';
import { Fight, modeOf, Script, Talk } from '../src/sim/state.ts';
import { ROOT, loadGame } from './load.ts';

const styles = process.argv.slice(2).filter((a) => !a.startsWith('--')), out = `${ROOT}shots`;
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7);
mkdirSync(out, { recursive: true });

// The moments worth a picture, found by watching the bot play.
const sim = headless(loadGame('ninth-bell')), bot = new Bot(sim), found = new Map<string, unknown>(), world = sim.world;
const at = new Map<string, number>(), tick = sim.tick.bind(sim);
(sim as { tick(n?: number): void }).tick = (n = 1) => {
  for (let i = 0; i < n; i++) {
    tick(1);
    const mode = modeOf(world), f = world.resource(Fight), line = world.resource(Script).line, map = bot.where().split(' ')[0]!, talk = world.resource(Talk);
    const mark = (name: string, when: boolean): void => { if (when && !found.has(name)) { found.set(name, sim.snapshot()); at.set(name, world.tick); } };
    mark('shop', mode === 'shop'); mark('town-line', line?.who === 'guard'); mark('talk', mode === 'talk' && talk.id === 'fisher' && talk.asked.length > 0);
    mark('town', mode === 'field' && map === 'merrow' && world.tick > 1500); mark('inn', line?.who === 'maud' && map === 'inn'); mark('chapel', line?.who === 'oda');
    mark('marsh', mode === 'field' && map === 'saltmarsh' && world.tick > (at.get('chapel') ?? 1e9)); mark('camp', line?.who === 'tobin' && talk.id === 'camp');
    mark('fight', f.id === 'marsh-leeches' && f.phase === 'command' && f.rounds > 3); mark('fight-fx', f.id === 'marsh-leeches' && f.fx.some((x) => x.kind === 'fire' && world.tick - x.tick === 18));
    mark('hall', f.id === 'undercroft-hall' && f.phase === 'command' && f.rounds > 6); mark('crypt', mode === 'field' && map === 'undercroft'); mark('door', mode === 'talk' && talk.id === 'crypt-door');
    mark('boss', f.id === 'warden' && f.phase === 'command' && f.rounds > 5); mark('boss-word', f.id === 'warden' && f.fx.some((x) => x.kind === 'word' && world.tick - x.tick === 30));
    mark('spell', f.phase === 'command' && f.units.some((u) => u.foe && u.cast !== null));
    mark('open', f.phase === 'command' && f.units.some((u) => u.foe && u.open && !u.down && f.units.some((o) => o.foe && o !== u && !o.down)));
    const turn = f.units[f.turn]; mark('ground', f.phase === 'command' && turn !== undefined && !turn.moved && f.units.filter((u) => u.foe && !u.down && Math.abs(u.x - turn.x) + Math.abs(u.y - turn.y) <= 3).length > 0);
    mark('ending', mode === 'ending');
  }
};
bot.settle(); thorough(bot);
const shots = [...found].filter(([n]) => only === undefined || only.split(',').includes(n));
console.log([...at].map(([n, t]) => `${n}@${t}`).join(' '));

const { chromium } = createRequire(import.meta.url)('playwright') as { chromium: any };
const server = await createServer({ root: ROOT, server: { port: 5199 }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  await Promise.all((styles.length > 0 ? styles : ['lanternfall']).map(async (style) => {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 2 });
    page.on('console', (m: any) => { if (['error', 'warning'].includes(m.type()) && !m.text().includes('GPU stall')) console.log(`[${style}] ${m.text().slice(0, 400)}`); });
    page.on('pageerror', (e: Error) => console.log(`[${style}] ${e.message}`));
    await page.goto(`http://localhost:5199/?loop=manual&save=0&style=${style}`);
    await page.waitForFunction(() => { const h = (globalThis as any).__rpg; return h?.ready || h?.error; }, undefined, { timeout: 60000 });
    const error = await page.evaluate(() => (globalThis as any).__rpg.error); if (error) throw new Error(error);
    await page.evaluate(() => (globalThis as any).__rpg.step(0));
    if (only === undefined || only.includes('title')) await page.screenshot({ path: `${out}/${style}-title.png` });
    await page.getByRole('button', { name: 'New game' }).click();
    await page.waitForFunction(() => { (globalThis as any).__rpg.step(1); return !document.querySelector<HTMLElement>('.rpg')!.hidden; }, undefined, { timeout: 15000, polling: 100 });
    for (const [name, snap] of shots) {
      await page.evaluate(async (s: any) => { const e = (globalThis as any).__rpg.engine; await e.restore(s); e.paused = true; }, snap as any);
      // A few frames without ticks: the wipe ends, the camera arrives, portraits load.
      for (let i = 0; i < 3; i++) { await page.evaluate(() => { const h = (globalThis as any).__rpg; for (let n = 0; n < 4; n++) h.frame(0.2); }); await page.waitForTimeout(60); }
      // Where somebody can walk, and the ground that foes hold.
      if (name === 'ground') { await page.getByRole('button', { name: 'Move', exact: true }).click(); await page.evaluate(() => (globalThis as any).__rpg.frame(0.2)); }
      await page.screenshot({ path: `${out}/${style}-${name}.png` });
    }
  }));
} finally { await browser.close(); await server.close(); }
