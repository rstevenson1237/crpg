// `npm run balance -- <battle> [seeds] [game]`: one battle, fought by every party that could turn up, with what they start in and with
// the best gear and lessons that can be had before it. "novice" hits the nearest foe from the nearest tile. "plain" picks the best blow each turn and uses no words, duets or items; "clever" uses them all. Prints first tries won.
// What can be had before it is what the story checker can still reach when the battle never begins. Gold is not counted, so a real
// party is somewhere between the two: `npm run playtest` shows how real ones did.
import { headless } from '../src/headless.ts';
import { Bot, worthOf } from '../src/bot.ts';
import { BattleKind, CampaignKind, CharacterKind, ItemKind, MentorKind } from '../src/sim/kinds.ts';
import { canWear, carry, learnWord, makeMember, setFlag, statsOf } from '../src/sim/story.ts';
import { fightStats, startFight } from '../src/sim/fight.ts';
import { Fight, Story } from '../src/sim/state.ts';
import { GAME } from '../content.config.ts';
import { loadGame } from './load.ts';
import { possible } from './story.ts';

const [battle, count = '24', id = GAME] = process.argv.slice(2), content = loadGame(id);
if (battle === undefined || !(content.ids(BattleKind) as string[]).includes(battle)) { console.error(`usage: npm run balance -- <battle> [seeds] [game]. The battles are: ${content.ids(BattleKind).join(', ')}`); process.exit(1); }
const campaign = content.get(CampaignKind, content.ids(CampaignKind)[0]!), seeds = Number(count);
const before = possible(content, [`battle:${battle}`]).facts, items = content.ids(ItemKind).filter((i) => before.has(`item:${i}`));
const others = content.ids(CharacterKind).filter((c) => content.get(CharacterKind, c).class !== null && before.has(`party:${c}`) && !campaign.party.includes(c)), parties: string[][] = [];
for (let bits = 0; bits < 2 ** others.length; bits++) { const p = [...campaign.party, ...others.filter((_, i) => bits & (1 << i))]; if (p.length <= campaign.partyMax) parties.push(p); }
const lessons = content.ids(MentorKind).flatMap((m) => content.get(MentorKind, m).lessons.filter((l) => before.has(`taught:${m}/${l.id}`)));
for (const party of parties) for (const geared of [false, true]) {
  const line: string[] = [];
  for (const player of ['novice', 'plain', 'clever'] as const) {
    const clever = player === 'clever';
    let won = 0, turns = 0, health = 0;
    for (let seed = 1; seed <= seeds; seed++) {
      const sim = headless(content, seed), b = new Bot(sim), w = sim.world, s = w.resource(Story);
      b.settle();
      s.party = party.map((m) => makeMember(content, m));
      for (const m of s.party) {
        m.bond = 2;
        if (geared) m.learned = lessons.filter((l) => l.classes.length === 0 || l.classes.includes(content.get(CharacterKind, m.id).class ?? '')).flatMap((l) => l.ability ?? []);
        if (geared) for (const kind of ['weapon', 'armour', 'charm'] as const) m[kind] = items.filter((i) => content.get(ItemKind, i).kind === kind && canWear(content, m.id, i)).sort((x, y) => worthOf(content, y) - worthOf(content, x))[0] ?? m[kind];
        m.hp = statsOf(content, m.id, m).hp;
      }
      b.clever = clever; b.novice = player === 'novice';
      if (clever) { b.words = content.get(BattleKind, battle).pleas.map((p) => p.word).filter((x) => before.has(`word:${x}`)); b.words.forEach((x) => learnWord(w, x)); for (const i of items) if (content.get(ItemKind, i).heal > 0) carry(w, i, 1); }
      setFlag(w, `won:${battle}`);
      startFight(w, battle);
      b.fightOnce();
      if (w.resource(Fight).phase === 'won') { won++; const ours = w.resource(Fight).units.filter((u) => !u.foe); health += ours.reduce((n, u) => n + u.hp, 0) / ours.reduce((n, u) => n + fightStats(w, u).hp, 0); }
      turns += w.resource(Fight).rounds;
    }
    line.push(`${player} ${String(Math.round((100 * won) / seeds)).padStart(3)}% (${(turns / seeds).toFixed(0)} turns, ${Math.round((100 * health) / Math.max(1, won))}% health)`);
  }
  console.log(`${party.join('+').padEnd(24)} ${geared ? 'best by then' : 'first gear  '}  ${line.join('   ')}`);
}
