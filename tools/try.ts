// Plays the first minutes with real keys and clicks in a real browser, in real time, and fails on any error or if a step
// does not do what it should: `npm run try`. Pictures go to shots/.

import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { createServer } from 'vite';
import { headless } from '../src/headless.ts';
import { Bot } from '../src/bot.ts';
import { startFight } from '../src/sim/fight.ts';
import { BattleKind } from '../src/sim/kinds.ts';
import { contentIn } from '../src/sim/state.ts';
import { loadGame, ROOT } from './load.ts';

const { chromium } = createRequire(import.meta.url)('playwright') as { chromium: any };
// The first battle, as Node has it: the page restores it like a save.
const sim = headless(loadGame('ninth-bell'));
new Bot(sim).settle();
startFight(sim.world, contentIn(sim.world).ids(BattleKind)[0]!);
sim.tick(2);
const battle = sim.snapshot();

mkdirSync(`${ROOT}shots`, { recursive: true });
const server = await createServer({ root: ROOT, server: { port: 5197 }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const problems: string[] = [];
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 450 } });
  // display-engine 0.4.0 logs that sound may not start before the first key. It does no harm: feedback/2026-12-26-sound-warning-when-a-page-opens.md.
  const harmless = ['GL Driver', 'The AudioContext was not allowed to start'];
  page.on('console', (m: any) => { if (m.type() === 'error' || (m.type() === 'warning' && !harmless.some((h) => m.text().includes(h)))) problems.push(m.text()); });
  page.on('pageerror', (e: Error) => problems.push(e.message));
  // `--slow=6` runs the page six times slower, like a busy build machine.
  const slow = Number(process.argv.find((a) => a.startsWith('--slow='))?.slice(7) ?? 1);
  if (slow > 1) await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: slow });
  const see = (name: string): Promise<unknown> => page.screenshot({ path: `${ROOT}shots/try-${name}.png` });
  const check = async (what: string, test: string, ms = 20000): Promise<void> => { try { await page.waitForFunction(test, undefined, { timeout: ms }); console.log(`ok   ${what}`); } catch { problems.push(`never happened: ${what}`); console.log(`FAIL ${what}`); await see(`fail-${problems.length}`); } };
  // Every wait is for the page and not the clock: a slow computer may take many times longer to draw the same thing.
  const frames = (n: number): Promise<unknown> => page.evaluate((k: number) => new Promise<void>((done) => { const next = (left: number): void => { if (left === 0) done(); else requestAnimationFrame(() => next(left - 1)); }; next(k); }), n);
  /** A key held long enough for the game to see it, and let go for as long. */
  const press = async (key: string): Promise<void> => { await page.keyboard.down(key); await frames(2); await page.keyboard.up(key); await frames(2); };
  const mode = (m: string): string => `__rpg.hudMode() === '${m}'`;
  await page.goto('http://localhost:5197/');
  await page.waitForFunction('globalThis.__rpg?.ready || globalThis.__rpg?.error', undefined, { timeout: 60000 });
  if (await page.getByRole('button', { name: 'Continue' }).isVisible()) problems.push('Continue shows with no save');
  await press('Enter');
  await check('Enter on the title starts a game', `__rpg.ui.state === 'play'`);
  // The page is in play a moment before the first tick runs, and until then nobody is speaking and the map looks free to walk.
  await check('the opening begins', mode('line'));
  const talkOn = async (until: string): Promise<void> => { for (const end = Date.now() + 60_000; Date.now() < end && !(await page.evaluate(until));) await press('Enter'); };
  await talkOn(mode('field')); await check('the opening ends and play begins', mode('field'));
  const x = await page.evaluate('__rpg.where()');
  await page.keyboard.down('ArrowUp'); await check('an arrow key walks', `__rpg.where() !== '${x}'`); await page.keyboard.up('ArrowUp'); await frames(3);
  await press('Tab'); await check('Tab opens the book', `!!document.querySelector('.rpg .book')`); await page.waitForTimeout(150); await see('book');
  await press('ArrowRight'); await press('Enter'); await page.waitForTimeout(200); await see('bag');
  await press('Tab'); await check('Tab closes it', `!document.querySelector('.rpg .book')`);
  const before = await page.evaluate('__rpg.where()');
  await page.mouse.click(400, 90); await check('a click walks there', `__rpg.where() !== '${before}'`);
  await page.waitForTimeout(1500);
  await press('Escape'); await check('Escape pauses', `__rpg.ui.state === 'pause'`); await see('pause');
  await press('Escape'); await check('Escape resumes', `__rpg.ui.state === 'play'`);
  // Straight into a battle, by the hook, then by keys only.
  await page.evaluate(async (s: unknown) => { await (globalThis as any).__rpg.engine.restore(s); }, battle);
  await talkOn(mode('battle')); await check('a battle starts and is ours to command', `${mode('battle')} && !!document.querySelector('.rpg .cmd')`, 15000);
  await press('Enter'); await page.waitForFunction(`__rpg.hud.fightMode === 'move'`, undefined, { timeout: 15000 }); await page.waitForTimeout(250); await see('move');
  const at = await page.evaluate('__rpg.unit()');
  await press('ArrowUp'); await page.waitForTimeout(80); await press('Enter');
  await check('the unit moves', `__rpg.unit() !== '${at}'`);
  const fightMode = (test: string): Promise<unknown> => page.waitForFunction(`__rpg.hud.fightMode ${test}`, undefined, { timeout: 15000 });
  const command = async (key: string): Promise<void> => { const b = page.locator(`.rpg .cmd button[data-key="${key}"]`); await b.waitFor({ timeout: 15000 }); await b.focus(); await press('Enter'); await fightMode("!== 'menu'"); };
  await command('speak'); await see('speak'); await press('Backspace'); await fightMode("=== 'menu'");
  await command('wait'); await page.waitForTimeout(100); await press('Enter');
  await check('ending a turn passes it on', `__rpg.unit() !== '${at}' && __rpg.turns() > 1`);
  await page.reload(); await page.waitForFunction('globalThis.__rpg?.ready', undefined, { timeout: 60000 });
  await page.getByRole('button', { name: 'Continue' }).click(); await check('Continue loads the last save', `__rpg.ui.state === 'play' && __rpg.engine.world.tick > 10`);
  await page.waitForTimeout(400); await see('continued');
  // By pointer alone: the menu button, a new game that asks first, and a shop.
  if (await page.evaluate(mode('field'))) { await page.locator('.rpg .corner button').last().click(); await check('a button opens the menu', `__rpg.ui.state === 'pause'`); await press('Escape'); }
  await page.goto(page.url().split('?')[0]!); await page.waitForFunction('globalThis.__rpg?.ready', undefined, { timeout: 60000 });
  await page.getByRole('button', { name: 'New game' }).click(); await page.waitForTimeout(300);
  await check('a new game asks before it writes over the last', `__rpg.ui.state !== 'play' && document.body.innerText.includes('writes over')`); await see('new-sure');
} finally { await browser.close(); await server.close(); }
if (problems.length > 0) { console.log(problems.map((p) => p.slice(0, 500)).join('\n')); process.exit(1); }
