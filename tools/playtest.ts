// `npm run playtest`: plays the campaign's routes with many seeds and reports how hard each battle was.
import { headless } from '../src/headless.ts';
import { Bot } from '../src/bot.ts';
import { alone, thorough } from '../src/routes.ts';
import { Story } from '../src/sim/state.ts';
import { loadGame } from './load.ts';

const content = loadGame('ninth-bell'), seeds = Number(process.argv[2] ?? 6);
for (const [name, route] of Object.entries({ thorough, alone })) for (const clever of [true, false]) {
  const all = new Map<string, { turns: number; tries: number; hp: string[]; seconds: number }>();
  for (let seed = 1; seed <= seeds; seed++) {
    const bot = new Bot(headless(content, seed));
    bot.clever = clever;
    try { route(bot); } catch (e) { console.log(`${name}, seed ${seed}: ${e instanceof Error ? e.message : e}`); if (process.argv.includes('--lines')) console.log(bot.heard.slice(-12).join('\n')); }
    for (const b of bot.battles) { const r = all.get(b.id) ?? { turns: 0, tries: 0, hp: [], seconds: 0 }; r.turns += b.turns; r.tries += b.tries; r.seconds += b.seconds; r.hp.push(b.hp.join('/')); all.set(b.id, r); }
    if (seed === 1) { const s = bot.world.resource(Story); console.log(`${name}${clever ? '' : ', plain play'}: ending "${s.ending}", ${Math.round(bot.world.tick / 60)}s of play with no reading, ${s.words.length} words, party ${s.party.map((m) => `${m.id} (bond ${m.bond})`).join(', ')}`); if (process.argv.includes('--lines')) console.log(bot.heard.join('\n')); }
  }
  for (const [id, r] of all) console.log(`  ${id.padEnd(16)} ${(r.turns / seeds).toFixed(1)} turns, ${(r.seconds / seeds).toFixed(0)}s, ${(r.tries / seeds).toFixed(2)} tries, health left ${r.hp.slice(0, 4).join('  ')}`);
}
