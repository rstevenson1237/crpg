// `npm run balance -- <battle> [seeds] [game]`: one battle, fought by every party that could turn up, with the best things in the
// game and with what they start in. "plain" uses no words, duets or items; "clever" uses them all. Prints first tries won.
import { headless } from '../src/headless.ts';
import { Bot } from '../src/bot.ts';
import { BattleKind, CampaignKind, CharacterKind, ItemKind, STATS } from '../src/sim/kinds.ts';
import { canWear, carry, learnWord, makeMember, setFlag, statsOf } from '../src/sim/story.ts';
import { startFight } from '../src/sim/fight.ts';
import { Fight, Story } from '../src/sim/state.ts';
import { GAME } from '../content.config.ts';
import { loadGame } from './load.ts';

const [battle, count = '24', id = GAME] = process.argv.slice(2), content = loadGame(id);
if (battle === undefined || !(content.ids(BattleKind) as string[]).includes(battle)) { console.error(`usage: npm run balance -- <battle> [seeds] [game]. The battles are: ${content.ids(BattleKind).join(', ')}`); process.exit(1); }
const campaign = content.get(CampaignKind, content.ids(CampaignKind)[0]!), seeds = Number(count);
const others = content.ids(CharacterKind).filter((c) => content.get(CharacterKind, c).class !== null && !campaign.party.includes(c)), parties: string[][] = [];
for (let bits = 0; bits < 2 ** others.length; bits++) { const p = [...campaign.party, ...others.filter((_, i) => bits & (1 << i))]; if (p.length <= campaign.partyMax) parties.push(p); }
for (const party of parties) for (const geared of [true, false]) {
  const line: string[] = [];
  for (const clever of [false, true]) {
    let won = 0, turns = 0, left = 0;
    for (let seed = 1; seed <= seeds; seed++) {
      const sim = headless(content, seed), b = new Bot(sim), w = sim.world, s = w.resource(Story);
      b.settle();
      s.party = party.map((m) => makeMember(content, m));
      for (const m of s.party) {
        m.bond = 2;
        if (geared) for (const kind of ['weapon', 'armour'] as const) m[kind] = content.ids(ItemKind).filter((i) => content.get(ItemKind, i).kind === kind && canWear(content, m.id, i)).sort((x, y) => STATS.reduce((n, k) => n + content.get(ItemKind, y).stats[k] - content.get(ItemKind, x).stats[k], 0))[0] ?? m[kind];
        m.hp = statsOf(content, m.id, m).hp;
      }
      b.clever = clever;
      if (clever) { b.words = content.get(BattleKind, battle).pleas.map((p) => p.word); b.words.forEach((x) => learnWord(w, x)); for (const i of content.ids(ItemKind)) if (content.get(ItemKind, i).heal > 0) carry(w, i, 1); }
      setFlag(w, `won:${battle}`);
      startFight(w, battle);
      b.fightOnce();
      if (w.resource(Fight).phase === 'won') { won++; left += w.resource(Fight).units.filter((u) => !u.foe && !u.down).length; }
      turns += w.resource(Fight).rounds;
    }
    line.push(`${clever ? 'clever' : 'plain'} ${String(Math.round((100 * won) / seeds)).padStart(3)}% (${(turns / seeds).toFixed(0)} turns, ${(left / Math.max(1, won)).toFixed(1)} standing)`);
  }
  console.log(`${party.join('+').padEnd(24)} ${geared ? 'best gear ' : 'first gear'}  ${line.join('   ')}`);
}
