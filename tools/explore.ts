// A player with no plan: it goes wherever it has been least, tries whatever it has tried least, and keeps on until the game
// ends or nothing new will happen. The story checker says what could happen if everything went right. This says what does
// happen when it is played, so it finds what the checker cannot: a choice that shuts off the way on, and two things that
// are never so at the same moment.

import { type Content } from 'display-engine/content';
import { headless } from '../src/headless.ts';
import { Bot, NoWay, NoWin } from '../src/bot.ts';
import { BattleKind, CampaignKind, CharacterKind, MapKind, MentorKind, TalkKind } from '../src/sim/kinds.ts';
import { gridOf } from '../src/sim/map.ts';
import { spent, thingsHere } from '../src/sim/field.ts';
import { asking, choicesNow, lessonBar, wares } from '../src/sim/story.ts';
import { Field, Fight, Script, Shop, Story, Talk } from '../src/sim/state.ts';
import { possible } from './story.ts';

/** How a play ended: with an ending, with nothing left to do, against a battle the bot cannot win, or in an error. */
export interface Play {
  seed: number; how: 'ending' | 'stuck' | 'beaten' | 'broken' | 'long';
  /** The ending, the battle or the error. */
  what: string;
  /** Everything it did, in order, and the part of that which changed something. */
  did: string[]; news: string[];
  /** What it could still do when it got stuck, all of it tried. */
  left: string[];
  where: string; quests: string[]; seconds: number;
  battles: Bot['battles'];
  /** What came true, named as the story checker names it. */
  facts: Set<string>;
}

interface Option { key: string; says: string; run(): void }

/** Numbers in a fixed order for each seed, apart from the game's own. */
function numbers(seed: number): () => number {
  let a = seed * 0x9e3779b9;
  return () => { a = (a + 0x6d2b79f5) | 0; let x = Math.imul(a ^ (a >>> 15), 1 | a); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
}

/** Plays once. `tried` counts what earlier plays did, so that each one leans to what the others left. */
export function play(content: Content, seed: number, tried: Map<string, number> = new Map(), most = 10000): Play {
  const sim = headless(content, seed), b = new Bot(sim), world = sim.world, random = numbers(seed), facts = new Set<string>();
  const story = world.resource(Story), field = world.resource(Field), talk = world.resource(Talk), shop = world.resource(Shop), script = world.resource(Script), fight = world.resource(Fight);
  const { clock } = content.get(CampaignKind, content.ids(CampaignKind)[0]!);
  const watch = (): void => {
    for (const x of story.flags) facts.add(x);
    for (const x of story.words) facts.add(`word:${x}`);
    for (const q of story.quests) { facts.add(`quest:${q.id}`); facts.add(`quest:${q.id}=${q.stage}`); }
    for (const x of story.bag) facts.add(`item:${x.item}`);
    for (const m of story.party) { facts.add(`party:${m.id}`); for (const i of [m.weapon, m.armour, m.charm]) if (i !== '') facts.add(`item:${i}`); }
    for (const { src } of script.stack) if (src.startsWith('scene/') || src.startsWith('thing/')) facts.add(src.replace('/', ':'));
    if (talk.id !== '') { facts.add(`talk:${talk.id}`); facts.add(`node:${talk.id}/${talk.node}`); if (talk.thing !== '') facts.add(`thing:${field.map}/${talk.thing}`); }
    if (fight.id !== '') facts.add(`battle:${fight.id}`);
    if (shop.id !== '') facts.add(`shop:${shop.id}`);
    if (shop.mentor !== '') facts.add(`mentor:${shop.mentor}`);
    if (story.ending !== '') facts.add(`ending:${story.ending}`);
  };
  const tick = sim.tick.bind(sim);
  (sim as { tick(n?: number): void }).tick = (n = 1) => { for (let i = 0; i < n; i++) { tick(1); watch(); } };
  // One play in four fights as somebody new would.
  b.clever = seed % 4 !== 0;
  b.words = [...new Set(content.ids(BattleKind).flatMap((id) => content.get(BattleKind, id).pleas.map((p) => p.word)))];

  /** What the story stands on. Gold and health come and go, and are not getting anywhere. */
  const state = (): string => JSON.stringify([story.flags.length, story.words.length, story.quests, story.party.map((m) => [m.id, m.bond, m.lessons.length]), story.bag.map((x) => x.item).sort(), story.standing]);

  const inField = (): Option[] => {
    const map = field.map, grid = gridOf(content, map), out: Option[] = [];
    for (const p of thingsHere(world)) {
      const d = p.def, name = d.name || (d.look !== '' ? d.talk : '') || p.id;
      if (spent(world, p) || (d.to === '' && d.talk === '' && d.steps.length === 0 && !d.trap)) continue;
      out.push({ key: `thing:${map}/${p.id}`, says: d.to === '' ? `${name}, on ${map}` : `${map} to ${d.to}`, run: () => { b.go(p.id); if (d.to !== '' && field.map === d.to) facts.add(`thing:${p.key}`); } });
      if (d.trap) out.push({ key: `disarm:${p.key}`, says: `make ${p.id} safe, on ${map}`, run: () => { b.disarm(p.id); } });
    }
    for (const p of thingsHere(world, true)) {
      if (!p.def.hidden || story.flags.includes(`found:${p.key}`)) continue;
      out.push({ key: `search:${p.key}`, says: `search by ${p.id}, on ${map}`, run: () => {
        for (const d of [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [-1, -1], [1, -1], [-1, 1]] as const) if (grid.open(p.x + d[0], p.y + d[1])) { try { b.walk({ x: p.x + d[0], y: p.y + d[1] }); } catch { continue; } break; }
        if (b.mode === 'field') b.search();
      } });
    }
    for (const m of story.party) if (content.get(CharacterKind, m.id).talk !== null) out.push({ key: `converse:${m.id}`, says: `talk with ${m.id}`, run: () => { b.converse(m.id); } });
    if (grid.record.wilds.length > 0) out.push({ key: `wander:${map}`, says: `wander about ${map}`, run: () => {
      const wild = grid.tiles.flatMap((t, i) => (grid.record.wilds.some((w) => w.tile === t) ? [i] : [])), at = wild[Math.floor(random() * wild.length)]!;
      b.walk({ x: at % grid.width, y: Math.floor(at / grid.width) });
    } });
    // Some things wait for the hour.
    if (clock) out.push({ key: 'wait', says: 'wait some hours', run: () => { for (let i = 0; i < 18 && b.mode === 'field'; i++) b.search(); } });
    return out;
  };
  const options = (): Option[] => {
    switch (b.mode) {
      case 'field': return inField();
      case 'talk': {
        const { id, node } = talk, out: Option[] = choicesNow(world).map((c) => ({ key: `choice:${id}/${node}/${c.index}`, says: `"${c.text}"`, run: () => { b.choose(c.text); } }));
        if (!asking(world)) return out;
        const topics = new Set(content.get(TalkKind, id).topics.map((x) => x.word));
        for (const w of story.words) if (topics.has(w)) out.push({ key: `ask:${id}/${w}`, says: `ask ${id} about ${w}`, run: () => { b.ask(w); } });
        return [...out, { key: `bye:${id}`, says: 'goodbye', run: () => { b.bye(); } }];
      }
      case 'shop': {
        const { id } = shop;
        return [...wares(world, id).filter((w) => w.price <= story.gold && !story.bag.some((x) => x.item === w.item && x.n > 2)).map((w) => ({ key: `buy:${id}/${w.item}`, says: `buy ${w.item}`, run: () => { b.buy(w.item); } })),
          { key: `leave:${id}`, says: 'leave the shop', run: () => { b.leaveShop(); } }];
      }
      case 'lessons': {
        const { mentor } = shop;
        return [...content.get(MentorKind, mentor).lessons.flatMap((l) => story.party.filter((m) => lessonBar(world, mentor, l.id, m) === '').map((m) => ({ key: `train:${mentor}/${l.id}/${m.id}`, says: `${m.id} learns ${l.id}`, run: () => { b.train(l.id, m.id); } }))),
          { key: `leave:${mentor}`, says: 'leave the lesson', run: () => { b.leaveShop(); } }];
      }
      default: return [];
    }
  };

  const did: string[] = [], news: string[] = [], here = new Map<string, number>(), since = new Map<string, number>(), all = new Set<string>();
  const end = (how: Play['how'], what: string, left: string[] = []): Play => ({ seed, how, what, did, news, left, where: b.where(), quests: story.quests.map((q) => `${q.id}: ${q.stage}`), seconds: Math.round(world.tick / 60), battles: b.battles, facts });
  let was = '', idle = 0;
  // What it has seen and never done: which map that was on, and what it did there to come to it. After a while with nothing new it goes back for one.
  const seen = new Map<string, { map: string; by: string }>(), ways = new Map<string, Map<string, string>>(), chased = new Map<string, number>();
  let by = '', goal = '';
  /** What to do on this map to get to another, over ways it has gone before. */
  const toward = (map: string): string | undefined => {
    const from = new Map<string, string>([[field.map, '']]), queue = [field.map];
    for (const m of queue) for (const [to, key] of ways.get(m) ?? []) if (!from.has(to)) { from.set(to, from.get(m) || key); queue.push(to); }
    return from.get(map);
  };
  /** Which of these brings it nearer to what it went back for. */
  const chase = (open: readonly Option[]): Option | undefined => {
    if (goal === '' && idle > 40 && b.mode === 'field') {
      const left = [...seen].filter(([key, { map }]) => !here.has(key) && (chased.get(key) ?? 0) < 2 && toward(map) !== undefined);
      if (left.length > 0) { goal = left[Math.floor(random() * left.length)]![0]; chased.set(goal, (chased.get(goal) ?? 0) + 1); }
    }
    if (goal === '') return undefined;
    const { map, by: first } = seen.get(goal)!, there = open.find((o) => o.key === goal);
    if (there !== undefined) { goal = ''; return there; }
    if (b.mode !== 'field') return undefined;
    const next = field.map === map ? first : toward(map), found = by === first && field.map === map ? undefined : open.find((o) => o.key === next);
    if (found === undefined) goal = '';
    return found;
  };
  try {
    watch();
    b.settle();
    for (let n = 0; n < most; n++) {
      if (b.mode === 'ending') return end('ending', story.ending);
      if (b.mode === 'field') b.dress();
      const now = state();
      if (now !== was) { if (did.length > 0) news.push(did.at(-1)!); was = now; idle = 0; since.clear(); } else idle++;
      const open = options();
      for (const o of open) { all.add(o.key); if (!seen.has(o.key)) seen.set(o.key, { map: field.map, by: b.mode === 'field' ? o.key : by }); }
      // Everything it has ever had to do has had its turn several times over, and nothing has come of it.
      if (open.length === 0 || idle > 60 + 6 * all.size) return end('stuck', '', open.map((o) => o.says));
      const score = (o: Option): number => 8 * (since.get(o.key) ?? 0) + 3 * Math.min(4, here.get(o.key) ?? 0) + Math.min(6, tried.get(o.key) ?? 0) + 3 * random();
      const pick = chase(open) ?? open.map((o) => ({ o, n: score(o) })).sort((x, y) => x.n - y.n)[0]!.o;
      for (const counts of [since, here, tried]) counts.set(pick.key, (counts.get(pick.key) ?? 0) + 1);
      did.push(pick.says);
      const place = field.map;
      if (b.mode === 'field') by = pick.key;
      try { pick.run(); } catch (e) {
        // Something it cannot get to yet is no more than that.
        if (!(e instanceof NoWay)) throw e;
        did.pop();
        if (field.map === place) since.set(pick.key, since.get(pick.key)! + 1);
      }
      // A trap or a scene on the way can stop a walk short, and it still has to be read to its end.
      b.settle();
      if (field.map !== place) { const out = ways.get(place) ?? new Map<string, string>(); if (!out.has(field.map)) out.set(field.map, by); ways.set(place, out); }
    }
    return end('long', `${most} things done`);
  } catch (e) {
    return end(e instanceof NoWin ? 'beaten' : 'broken', e instanceof Error ? e.message : String(e));
  }
}

export interface Explored { plays: Play[]; facts: Set<string>; unseen: string[] }

/** What a play can be seen to do. The rest of what the story checker knows is about how it works things out. */
const SEEN = /^(been|node|thing|battle|scene|item|word|party|ending|quest):/;

/** Plays a game many times over, and says what could happen that never did. */
export function explore(content: Content, count: number, first = 1): Explored {
  const tried = new Map<string, number>(), facts = new Set<string>(), plays: Play[] = [];
  for (let i = 0; i < count; i++) { const p = play(content, first + i, tried); plays.push(p); for (const f of p.facts) facts.add(f); }
  return { plays, facts, unseen: unseenOf(content, facts) };
}
/** What the story checker finds possible and none of the plays did. Things that do nothing are left out, and copies of a thing count as one. */
export function unseenOf(content: Content, facts: ReadonlySet<string>): string[] {
  const one = (f: string): string => f.replace(/^(thing:.*)#\d+$/, '$1'), seen = new Set([...facts].map(one));
  const idle = new Set(content.ids(MapKind).flatMap((m) => content.get(MapKind, m).things.filter((d) => d.to === '' && d.talk === '' && d.steps.length === 0).map((d) => `thing:${m}/${d.id}`)));
  return [...new Set([...possible(content).facts].map(one))].filter((f) => SEEN.test(f) && !seen.has(f) && !idle.has(f)).sort();
}
