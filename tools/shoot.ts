// Takes pictures of a game in Chromium: every place, every battle and everybody who speaks. Nobody has to write a route for it, so a new
// place can be looked at as soon as its map compiles.
//
//   npm run shots -- [game] [style...] [--only=map:fernmill,battle:mine-hall,talk:nix] [--party=cass,nix] [--when=gate-open,goblin-deal] [--at=22:00]
//
// `--only` takes whole names or beginnings (`map:`, `battle:goblin`). Pictures go to shots/<game>/, with sheets of six to look over quickly.
// Needs Playwright, which is not a dependency of the game: install it yourself, or run this where it is already there.

import { createRequire } from 'node:module';
import { mkdirSync, rmSync } from 'node:fs';
import { GAMES, GAME } from '../content.config.ts';

const args = process.argv.slice(2), plain = args.filter((a) => !a.startsWith('--')), game = plain.find((a) => GAMES.includes(a)) ?? GAME;
const option = (name: string): string[] => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3).split(',') ?? [];
// The page that Vite serves is the game that GAME names, and it is read once.
process.env['GAME'] = game;
if (game !== GAME) { const { spawnSync } = await import('node:child_process'); process.exit(spawnSync(process.execPath, process.argv.slice(1), { stdio: 'inherit', env: process.env }).status ?? 1); }

const { createServer } = await import('vite'), { headless } = await import('../src/headless.ts'), { Bot } = await import('../src/bot.ts');
const { BattleKind, CampaignKind, CharacterKind, MapKind, TalkKind } = await import('../src/sim/kinds.ts'), { gridOf } = await import('../src/sim/map.ts');
const { Clock, Field, Fight, modeOf, Story } = await import('../src/sim/state.ts'), { arrive, makeMember, setFlag, startTalk } = await import('../src/sim/story.ts');
const { startFight } = await import('../src/sim/fight.ts'), { ROOT, loadGame } = await import('./load.ts'), { possible } = await import('./story.ts');

const content = loadGame(game), campaign = content.get(CampaignKind, content.ids(CampaignKind)[0]!), only = option('only'), flags = option('when'), at = option('at')[0];
const styles = plain.filter((a) => a !== game), out = `${ROOT}shots/${game}`, wanted = (name: string): boolean => only.length === 0 || only.some((o) => name.startsWith(o));
const people = option('party'), anybody = possible(content).facts, all = content.ids(CharacterKind).filter((c) => content.get(CharacterKind, c).class !== null && anybody.has(`party:${c}`));
const party = people.length > 0 ? people : [...campaign.party, ...all.filter((c) => !campaign.party.includes(c))].slice(0, campaign.partyMax);
/** How much of a map one picture shows, in tiles. */
const WIDE = 15, TALL = 11;

// --- The moments --------------------------------------------------------------------------------------------------------

const moments = new Map<string, unknown>();
/** A new game with the opening read, the party together, and the hour and flags asked for. */
function begin() {
  const sim = headless(content), bot = new Bot(sim), s = sim.world.resource(Story);
  bot.settle();
  s.party = party.map((id) => makeMember(content, id));
  flags.forEach((f) => setFlag(sim.world, f));
  if (at !== undefined) sim.world.resource(Clock).minutes = Number(at.split(':')[0]) * 60 + Number(at.split(':')[1] ?? 0);
  return { sim, bot, world: sim.world };
}
/** Standing somewhere, with nobody speaking: what happens on arrival has happened. */
function stand(map: string, x: number, y: number) {
  const g = begin();
  arrive(g.world, map, '');
  const f = g.world.resource(Field);
  Object.assign(f, { x, y, fromX: x, fromY: y, arrived: true });
  for (const w of f.trail) Object.assign(w, { x, y, fromX: x, fromY: y });
  return g;
}

for (const map of content.ids(MapKind)) {
  if (content.get(MapKind, map).arena || !wanted(`map:${map}`)) continue;
  // As few pictures as show all of the ground.
  const g = gridOf(content, map), open = g.tiles.map((_, i) => ({ x: i % g.width, y: Math.floor(i / g.width) })).filter((p) => g.open(p.x, p.y)), left = new Set(open);
  const shows = (from: { x: number; y: number }, p: { x: number; y: number }): boolean => Math.abs(from.x - p.x) <= (WIDE - 1) / 2 && Math.abs(from.y - p.y) <= (TALL - 1) / 2;
  for (let n = 1; left.size > open.length * 0.03 && n <= 12; n++) {
    const best = open.map((p) => ({ p, sees: [...left].filter((q) => shows(p, q)).length })).reduce((a, b) => (b.sees > a.sees ? b : a)).p;
    for (const q of [...left]) if (shows(best, q)) left.delete(q);
    const { sim } = stand(map, best.x, best.y);
    sim.tick(2);
    moments.set(`map:${map}:${n}`, sim.snapshot());
  }
}
for (const id of content.ids(BattleKind)) {
  if (!wanted(`battle:${id}`)) continue;
  const { sim, bot, world } = begin(), f = world.resource(Fight), tick = sim.tick.bind(sim);
  // Its first turn, its middle, and the moments that are easy to get wrong.
  const mark = (name: string, when: boolean): void => { if (when && !moments.has(`battle:${id}:${name}`)) moments.set(`battle:${id}:${name}`, sim.snapshot()); };
  (sim as { tick(n?: number): void }).tick = (n = 1) => {
    for (let i = 0; i < n; i++) {
      tick(1);
      if (modeOf(world) !== 'battle' || f.phase !== 'command') continue;
      mark('1-start', true); mark('2-later', f.rounds > 5);
      mark('3-build-up', f.units.some((u) => u.foe && u.cast !== null)); mark('4-open', f.units.some((u) => u.foe && u.open && !u.down));
    }
  };
  startFight(world, id);
  bot.fightOnce();
}
const homes = content.ids(MapKind).flatMap((map) => gridOf(content, map).things.filter((t) => t.def.talk !== '').map((t) => ({ map, t })));
for (const id of content.ids(TalkKind)) {
  if (!wanted(`talk:${id}`)) continue;
  const home = homes.find((h) => h.t.def.talk === id), g = home === undefined ? undefined : gridOf(content, home.map);
  const by = home === undefined ? undefined : [[0, 1], [1, 0], [-1, 0], [0, -1], [0, 2]].map(([x, y]) => ({ x: home.t.x + x!, y: home.t.y + y! })).find((p) => g!.open(p.x, p.y));
  const { sim, world } = home === undefined || by === undefined ? begin() : stand(home.map, by.x, by.y);
  startTalk(world, id, home?.t.id ?? '');
  sim.tick(3);
  moments.set(`talk:${id}`, sim.snapshot());
}
if (moments.size === 0) { console.error(`nothing in ${game} is called ${only.join(' or ')}`); process.exit(1); }

// --- The pictures -------------------------------------------------------------------------------------------------------

const { chromium } = createRequire(import.meta.url)('playwright') as { chromium: any };
if (only.length === 0) rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const server = await createServer({ root: ROOT, server: { port: 5199 }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  await Promise.all((styles.length > 0 ? styles : ['']).map(async (style) => {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } }), files: string[] = [], lead = style === '' ? '' : `${style}-`;
    page.on('console', (m: any) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|AudioContext was not allowed/.test(m.text())) console.log(`${lead}${m.text().slice(0, 400)}`); });
    page.on('pageerror', (e: Error) => console.log(`${lead}${e.message}`));
    await page.goto(`http://localhost:5199/?loop=manual&save=0${style === '' ? '' : `&style=${style}`}`);
    await page.waitForFunction(() => { const h = (globalThis as any).__rpg; return h?.ready || h?.error; }, undefined, { timeout: 60000 });
    const error = await page.evaluate(() => (globalThis as any).__rpg.error); if (error) throw new Error(error);
    await page.evaluate(() => (globalThis as any).__rpg.step(0));
    if (only.length === 0) await page.screenshot({ path: `${out}/${lead}title.png` });
    await page.getByRole('button', { name: 'New game' }).click();
    await page.waitForFunction(() => { (globalThis as any).__rpg.step(1); return !document.querySelector<HTMLElement>('.rpg')!.hidden; }, undefined, { timeout: 15000, polling: 100 });
    for (const [name, snap] of moments) {
      await page.evaluate(async (s: any) => { const e = (globalThis as any).__rpg.engine; await e.restore(s); e.paused = true; }, snap as any);
      // A few frames without ticks: the wipe ends, the camera arrives, portraits load.
      for (let i = 0; i < 3; i++) { await page.evaluate(() => { const h = (globalThis as any).__rpg; for (let n = 0; n < 4; n++) h.frame(0.2); }); await page.waitForTimeout(60); }
      const file = `${lead}${name.replaceAll(':', '-')}.png`;
      files.push(file);
      await page.screenshot({ path: `${out}/${file}` });
    }
    // Sheets of six.
    const { readFileSync } = await import('node:fs'), sheet = await browser.newPage({ viewport: { width: 1440, height: 1290 } });
    for (let i = 0; i < files.length; i += 6) {
      await sheet.setContent(`<body style="margin:0;background:#111;color:#eee;font:14px sans-serif;display:grid;grid-template-columns:1fr 1fr">${files.slice(i, i + 6).map((f) => `<div style="height:430px"><img src="data:image/png;base64,${readFileSync(`${out}/${f}`).toString('base64')}" width="716" style="display:block">${f}</div>`).join('')}`);
      await sheet.waitForFunction('[...document.images].every((i) => i.complete)');
      await sheet.screenshot({ path: `${out}/${lead}sheet-${i / 6 + 1}.png` });
    }
    console.log(`${files.length} pictures and ${Math.ceil(files.length / 6)} sheets in shots/${game}/`);
  }));
} finally { await browser.close(); await server.close(); }
