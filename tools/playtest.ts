// `npm run playtest -- [game] [plays]`: plays a game, or every game, many times over. First come the routes written for it in
// `src/routes.ts`, then plays with no plan, which try whatever has been tried least. Says which endings came up, where a play got stuck,
// what never happened, and how hard each battle was. Fails when a route breaks or a play gets stuck. `--lines` prints a route's text.
import { headless } from '../src/headless.ts';
import { Bot } from '../src/bot.ts';
import { ROUTES } from '../src/routes.ts';
import { Story } from '../src/sim/state.ts';
import { GAMES } from '../content.config.ts';
import { explore, type Play } from './explore.ts';
import { loadGame } from './load.ts';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--')), named = args.find((a) => !/^\d+$/.test(a)), count = Number(args.find((a) => /^\d+$/.test(a)) ?? 12);
const lines = process.argv.includes('--lines');
if (named !== undefined && !GAMES.includes(named)) { console.error(`there is no game "${named}". The games are: ${GAMES.join(', ')}`); process.exit(1); }
let wrong = false;

function groups<T>(list: readonly T[], by: (x: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const x of list) { const had = out.get(by(x)); if (had === undefined) out.set(by(x), [x]); else had.push(x); }
  return out;
}

/** How each battle went, over every time it was fought. */
function battles(all: readonly Bot['battles'][number][]): void {
  const by = groups(all, (b) => b.id), mean = (list: readonly number[]): number => list.reduce((n, x) => n + x, 0) / Math.max(1, list.length);
  for (const [id, r] of by) {
    const won = r.filter((b) => b.won), first = r.filter((b) => b.won && b.tries === 1).length;
    console.log(`  ${id.padEnd(18)} fought ${String(r.length).padStart(3)}, won at the first try ${String(Math.round((100 * first) / r.length)).padStart(3)}%, ${mean(r.map((b) => b.turns)).toFixed(0)} turns, ${mean(r.map((b) => b.seconds)).toFixed(0)}s, health left ${won.length === 0 ? 'none' : `${Math.round(100 * mean(won.map((b) => b.hp.reduce((n, x) => n + x, 0) / Math.max(1, b.most))))}%`}`);
  }
}

for (const id of named === undefined ? GAMES : [named]) {
  const content = loadGame(id);
  console.log(`\n${id}`);
  for (const [name, route] of Object.entries(ROUTES[id] ?? {})) for (const clever of [true, false]) {
    const all: Bot['battles'][number][] = [];
    for (let seed = 1; seed <= 6; seed++) {
      const bot = new Bot(headless(content, seed));
      bot.clever = clever;
      try { route(bot); } catch (e) { wrong = true; console.log(`route "${name}", seed ${seed}: ${e instanceof Error ? e.message : e}`); if (lines) console.log(bot.heard.slice(-12).join('\n')); }
      all.push(...bot.battles);
      if (seed === 1) { const s = bot.world.resource(Story); console.log(`route "${name}"${clever ? '' : ', plain play'}: ending "${s.ending}", ${Math.round(bot.world.tick / 60)}s of play with no reading, ${s.words.length} words, party ${s.party.map((m) => `${m.id} (bond ${m.bond})`).join(', ')}`); if (lines) console.log(bot.heard.join('\n')); }
    }
    battles(all);
  }

  const { plays, unseen } = explore(content, count), of = (how: Play['how']): Play[] => plays.filter((p) => p.how === how), seconds = plays.map((p) => p.seconds);
  console.log(`${count} plays with no plan, ${Math.min(...seconds)}s to ${Math.max(...seconds)}s each with no reading`);
  for (const [ending, p] of groups(of('ending'), (x) => x.what)) console.log(`  ending "${ending}": ${p.length}`);
  for (const p of of('beaten')) console.log(`  play ${p.seed} could not win "${p.what}", at ${p.where}. The bot is no master, so try it with npm run balance -- ${p.what} 24 ${id}`);
  for (const p of of('long')) console.log(`  play ${p.seed} was still going after ${p.what}, at ${p.where}`);
  for (const p of of('broken')) { wrong = true; console.log(`  play ${p.seed} broke after ${p.did.slice(-3).join(', ')}: ${p.what}`); }
  for (const p of of('stuck')) {
    wrong = true;
    console.log(`  play ${p.seed} got stuck at ${p.where}${p.quests.length > 0 ? `, with ${p.quests.join(', ')}` : ''}\n    the last new things it did: ${p.news.slice(-8).join(', ')}\n    and what was left did nothing: ${p.left.slice(0, 12).join(', ') || 'nothing at all'}`);
  }
  battles(plays.flatMap((p) => p.battles));
  if (unseen.length > 0) console.log(`  could happen, and did not in these plays: ${unseen.join(', ')}\n    More plays may find it. If ${count * 5} do not, look at what it asks for: two things may never be so at once`);
}
process.exit(wrong ? 1 : 0);
