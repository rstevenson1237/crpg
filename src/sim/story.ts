// What is true in the story, and the scripts that change it. `holds` reads a `when`, `run` does one `do`, and
// `runScripts` works through the stack of scripts a step at a time, waiting where a step has to be watched.

import { type DataOf, type World } from 'display-engine/core';
import { type Content } from 'display-engine/content';
import { AbilityKind, BattleKind, CampaignKind, CharacterKind, ClassKind, FactionKind, ItemKind, MapKind, MentorKind, QuestKind, RulesKind, SceneKind, ShopKind, STATS, TalkKind,
  WordKind, type Stat, type Step } from './kinds.ts';
import { DIRS, gridOf, pathTo, toward, type Placed, type Point } from './map.ts';
import { dayOf, goToTime, hourOf, partOf, passTime, setWeather, startClock, turnWeather } from './clock.ts';
import { Atlas, Clock, contentIn, Field, Fight, Script, Shop, Story, Talk, type Member } from './state.ts';
import { changeGround, fightStats, startFight, strike, summon } from './fight.ts';

export const TICKS = 60;

// --- Conditions -----------------------------------------------------------------------------------------------------

/** The prefixes `when` knows. Anything else before a colon is part of a flag's name. */
export const CONDITION_PREFIXES = ['standing', 'time', 'weather', 'word', 'item', 'party', 'class', 'knows', 'bond', 'quest', 'hp'] as const;

/**
 * True when every part of `when` holds. Parts are split by spaces; `a|b` is either; `!a` is not. A part is a flag, or
 * `word:x`, `item:x`, `party:x`, `class:x`, `knows:x`, `bond:x>=2`, `quest:x=stage`, `gold>=10`. In a battle, `hp:foe<50` is a foe's health
 * out of 100 and `turn>=12` counts turns taken. The game sets flags of its own:
 * `won:<battle>`, `lost:<battle>`, `met:<talk>`, `done:<map>/<thing>`, `asked:<talk>/<word>`, `taught:<mentor>/<lesson>` and `been:<map>`.
 */
export function holds(world: World, when: string): boolean {
  if (when === '') return true;
  return when.split(/\s+/).filter((w) => w !== '').every((part) => part.split('|').some((p) => (p.startsWith('!') ? !one(world, p.slice(1)) : one(world, p))));
}

function one(world: World, part: string): boolean {
  const s = world.resource(Story);
  const compare = /^(.*?)(>=|<|=)(.+)$/.exec(part);
  const [name, op, value] = compare === null ? [part, '', ''] : [compare[1]!, compare[2]!, compare[3]!];
  const test = (n: number): boolean => (op === '>=' ? n >= Number(value) : op === '<' ? n < Number(value) : op === '=' ? n === Number(value) : n > 0);
  if (name === 'gold') return test(s.gold);
  if (name === 'turn') return test(world.resource(Fight).rounds);
  if (name === 'hour' && op !== '') return test(hourOf(world));
  if (name === 'day' && op !== '') return test(dayOf(world));
  const colon = name.indexOf(':');
  const id = name.slice(colon + 1);
  switch (colon < 0 ? '' : name.slice(0, colon)) {
    case 'standing': return test(standingOf(world, id));
    case 'time': return partOf(world) === id;
    case 'weather': return world.resource(Clock).weather === id;
    case 'word': return s.words.includes(id);
    case 'item': return test(owned(world, id));
    case 'party': return s.party.some((m) => m.id === id);
    case 'class': return s.party.some((m) => contentIn(world).get(CharacterKind, m.id).class === id);
    case 'knows': return s.party.some((m) => abilitiesOf(contentIn(world), m.id, m).includes(id));
    case 'bond': return test(memberOf(world, id)?.bond ?? 0);
    case 'hp': { const u = world.resource(Fight).units.find((x) => x.id === id); return u !== undefined && test((100 * u.hp) / Math.max(1, fightStats(world, u).hp)); }
    case 'quest': { const stage = s.quests.find((q) => q.id === id)?.stage; return op === '=' ? stage === value : stage !== undefined; }
    default: return s.flags.includes(part);
  }
}

// --- The party ------------------------------------------------------------------------------------------------------

export const memberOf = (world: World, id: string): Member | undefined => {
  const s = world.resource(Story);
  return s.party.find((m) => m.id === id) ?? s.away.find((m) => m.id === id);
};
export const carried = (world: World, item: string): number => world.resource(Story).bag.find((b) => b.item === item)?.n ?? 0;
/** How many the party has, in the bag and on anybody: what somebody wears is still theirs. */
export const owned = (world: World, item: string): number => {
  const s = world.resource(Story);
  return carried(world, item) + [...s.party, ...s.away].reduce((n, m) => n + [m.weapon, m.armour, m.charm].filter((x) => x === item).length, 0);
};
export const setFlag = (world: World, flag: string): void => {
  const s = world.resource(Story);
  if (!s.flags.includes(flag)) s.flags.push(flag);
};
export const news = (world: World, what: string, id: string, n = 1): void => {
  const s = world.resource(Story);
  s.news = [...s.news.slice(-7), { what, id, n, tick: world.tick }];
};

/** What a faction thinks of the party, from 0 to 100. */
export const standingOf = (world: World, id: string): number => world.resource(Story).standing.find((x) => x.id === id)?.n ?? contentIn(world).get(FactionKind, id).starts;

/** What a standing is called: the highest rank it reaches. */
export const rankOf = (content: Content, id: string, n: number): string => content.get(FactionKind, id).ranks.filter((r) => r.at <= n).sort((a, b) => b.at - a.at)[0]?.name ?? '';

function moveStanding(world: World, id: string, by: number): void {
  const s = world.resource(Story), was = standingOf(world, id), n = Math.max(0, Math.min(100, Math.round(was + by)));
  const known = s.standing.find((x) => x.id === id);
  if (known === undefined) s.standing.push({ id, n }); else known.n = n;
  if (n !== was) news(world, 'standing', id, n - was);
}

/** Changes what a faction thinks, and what its rivals make of that. The rivals' own rivals do not join in. */
export function addStanding(world: World, id: string, by: number): void {
  moveStanding(world, id, by);
  for (const r of contentIn(world).get(FactionKind, id).rivals) if (r.faction !== id) moveStanding(world, r.faction, -by * r.share);
}

/** Adds to the bag, or takes from it when `n` is below 0. */
export function carry(world: World, item: string, n: number): void {
  const s = world.resource(Story);
  const slot = s.bag.find((b) => b.item === item);
  if (slot === undefined) { if (n > 0) s.bag.push({ item, n }); } else slot.n += n;
  s.bag = s.bag.filter((b) => b.n > 0);
}

/** Takes from the bag first, and then off whoever wears it. */
export function takeAway(world: World, item: string, n: number): void {
  const s = world.resource(Story), fromBag = Math.min(n, carried(world, item));
  if (fromBag > 0) carry(world, item, -fromBag);
  let left = n - fromBag;
  for (const m of [...s.party, ...s.away]) for (const slot of ['weapon', 'armour', 'charm'] as const) if (left > 0 && m[slot] === item) { m[slot] = ''; left--; }
}

export function learnWord(world: World, word: string): void {
  const s = world.resource(Story);
  if (s.words.includes(word) || !contentIn(world).has(WordKind, word)) return;
  s.words.push(word);
  news(world, 'word', word);
}

const wornBy = (content: Content, id: string, member?: Member): string[] => {
  const c = content.get(CharacterKind, id);
  return (member === undefined ? [c.weapon ?? '', c.armour ?? '', c.charm ?? ''] : [member.weapon, member.armour, member.charm]).filter((x) => x !== '');
};

/** A character's stats: the class, their own, what they wear and what they have grown. Foes have no member. */
export function statsOf(content: Content, id: string, member?: Member): Record<Stat, number> {
  const c = content.get(CharacterKind, id);
  const out = { ...c.stats } as Record<Stat, number>;
  const add = (more: Readonly<Record<Stat, number>>): void => { for (const k of STATS) out[k] += more[k]; };
  if (c.class !== null) add(content.get(ClassKind, c.class).stats);
  for (const worn of wornBy(content, id, member)) add(content.get(ItemKind, worn).stats);
  for (const g of member?.grown ?? []) out[g.stat as Stat] += g.n;
  return out;
}

export function abilitiesOf(content: Content, id: string, member?: Member): string[] {
  const c = content.get(CharacterKind, id);
  const all = [...(c.class === null ? [] : content.get(ClassKind, c.class).abilities), ...c.abilities, ...(member?.learned ?? []), ...wornBy(content, id, member).flatMap((x) => content.get(ItemKind, x).grants)];
  return [...new Set(all)];
}

// --- Growth ---------------------------------------------------------------------------------------------------------

function learn(world: World, m: Member, ability: string): void {
  if (m.learned.includes(ability)) return;
  m.learned.push(ability);
  news(world, 'teach', ability);
}

/** Raises a stat for good, or lowers it. Health moves with its most, and never to nothing. */
function growBy(content: Content, m: Member, stat: Stat, n: number): void {
  m.grown.push({ stat, n });
  if (stat === 'hp') m.hp = Math.max(1, Math.min(m.hp + Math.max(0, n), statsOf(content, m.id, m).hp));
}
function grow(world: World, m: Member, stat: Stat, n: number): void {
  growBy(contentIn(world), m, stat, n);
  news(world, 'grow', `${m.id}/${stat}`, n);
}

const isOf = (content: Content, id: string, classes: readonly string[]): boolean => classes.length === 0 || classes.includes(content.get(CharacterKind, id).class ?? '');

/** Whether an item has something to leave with somebody, and has not yet. */
export function canLearnFrom(content: Content, m: Member, item: string): boolean {
  const it = content.get(ItemKind, item);
  return !m.lessons.includes(`item/${item}`) && isOf(content, m.id, it.classes) && (it.teaches.some((a) => !abilitiesOf(content, m.id, m).includes(a)) || STATS.some((k) => it.grows[k] !== 0));
}

/** Takes in what an item teaches, without a word. What they start out wearing has already taught them. */
function takeIn(content: Content, m: Member, item: string): void {
  const it = content.get(ItemKind, item);
  m.lessons.push(`item/${item}`);
  for (const a of it.teaches) if (!m.learned.includes(a)) m.learned.push(a);
  for (const k of STATS) if (it.grows[k] !== 0) growBy(content, m, k, it.grows[k]);
}

function learnFrom(world: World, m: Member, item: string): boolean {
  const content = contentIn(world), it = content.get(ItemKind, item);
  if (!canLearnFrom(content, m, item)) return false;
  m.lessons.push(`item/${item}`);
  for (const a of it.teaches) learn(world, m, a);
  for (const k of STATS) if (it.grows[k] !== 0) grow(world, m, k, it.grows[k]);
  return true;
}

/** An ability as somebody has it, with what practice has added. */
export function abilityOf(content: Content, id: string, member?: Member): Readonly<DataOf<typeof AbilityKind.schema>> {
  const a = content.get(AbilityKind, id);
  const n = a.practice.length === 0 ? 0 : usesOf(member, id), reached = a.practice.filter((p) => p.uses <= n);
  if (reached.length === 0) return a;
  const out = { ...a };
  for (const p of reached) { out.power += p.power; out.range += p.range; out.area += p.area; out.cost = Math.max(0, out.cost + p.cost); out.chance = Math.min(1, out.chance + p.chance); out.push += p.push; }
  return out;
}
export const usesOf = (member: Member | undefined, ability: string): number => member?.used.find((x) => x.ability === ability)?.n ?? 0;

/** The uses at which an ability next gets better, or 0 when it will not. */
export const nextPractice = (content: Content, member: Member, ability: string): number =>
  content.get(AbilityKind, ability).practice.map((p) => p.uses).filter((n) => n > usesOf(member, ability)).sort((a, b) => a - b)[0] ?? 0;

/** Counts one use that did something, and gives what it earns. */
export function practise(world: World, m: Member, ability: string): void {
  const { practice } = contentIn(world).get(AbilityKind, ability);
  if (practice.length === 0) return;
  const n = usesOf(m, ability) + 1;
  m.used = [...m.used.filter((x) => x.ability !== ability), { ability, n }];
  for (const p of practice) if (p.uses === n) { news(world, 'practice', `${m.id}/${ability}`); for (const a of p.teaches) learn(world, m, a); }
}

/** The lessons a mentor lists now. `why` is what stands in the way of one, or "". */
export function lessonsNow(world: World, mentor: string) {
  return contentIn(world).get(MentorKind, mentor).lessons.map((lesson) => ({ lesson, why: holds(world, lesson.when) ? '' : lesson.why }))
    .filter((x) => x.why !== '' || holds(world, x.lesson.when));
}

/** Why somebody cannot take a lesson: it is not for their class, they know it, or there is not the gold. "" when they can. */
export function lessonBar(world: World, mentor: string, lesson: string, m: Member): '' | 'when' | 'class' | 'known' | 'gold' {
  const content = contentIn(world), l = content.get(MentorKind, mentor).lessons.find((x) => x.id === lesson);
  if (l === undefined || !holds(world, l.when)) return 'when';
  if (!isOf(content, m.id, l.classes)) return 'class';
  if (m.lessons.includes(`${mentor}/${lesson}`) || (l.ability !== null && abilitiesOf(content, m.id, { ...m, weapon: '', armour: '', charm: '' }).includes(l.ability))) return 'known';
  return world.resource(Story).gold < l.price ? 'gold' : '';
}

/** Gives a lesson. One with steps of its own ends the visit, so that they can be seen. */
export function train(world: World, lesson: string, member: string): void {
  const s = world.resource(Story), shop = world.resource(Shop), mentor = shop.mentor, m = s.party.find((x) => x.id === member);
  if (m === undefined || lessonBar(world, mentor, lesson, m) !== '') return;
  const lessons = contentIn(world).get(MentorKind, mentor).lessons, at = lessons.findIndex((x) => x.id === lesson), l = lessons[at]!;
  s.gold -= l.price;
  m.lessons.push(`${mentor}/${lesson}`);
  setFlag(world, `taught:${mentor}/${lesson}`);
  if (l.ability !== null) learn(world, m, l.ability);
  for (const k of STATS) if (l.stats[k] !== 0) grow(world, m, k, l.stats[k]);
  if (l.minutes > 0) { passTime(world, l.minutes); newHours(world); }
  if (l.steps.length > 0) { shop.mentor = ''; runScript(world, `lesson/${mentor}/${at}`); }
}

export function makeMember(content: Content, id: string): Member {
  const c = content.get(CharacterKind, id);
  const m: Member = { id, hp: 0, bond: 0, weapon: c.weapon ?? '', armour: c.armour ?? '', charm: c.charm ?? '', learned: [], grown: [], lessons: [], used: [] };
  for (const worn of wornBy(content, id)) if (canLearnFrom(content, m, worn)) takeIn(content, m, worn);
  m.hp = statsOf(content, id, m).hp;
  return m;
}

function join(world: World, id: string): void {
  const s = world.resource(Story);
  if (s.party.some((m) => m.id === id)) return;
  const back = s.away.find((m) => m.id === id);
  s.away = s.away.filter((m) => m !== back);
  s.party.push(back ?? makeMember(contentIn(world), id));
  const f = world.resource(Field);
  const last = f.trail.at(-1) ?? f;
  if (s.party.length > 1) f.trail.push({ x: last.x, y: last.y, fromX: last.x, fromY: last.y, since: -999, facing: last.facing });
  news(world, 'join', id);
}

export function rest(world: World): void {
  const content = contentIn(world);
  for (const m of world.resource(Story).party) m.hp = statsOf(content, m.id, m).hp;
}

/** Whether somebody can wear an item: their class lists its type, or it has none. */
export function canWear(content: Content, id: string, item: string): boolean {
  const it = content.get(ItemKind, item);
  if (it.kind === 'use' || it.kind === 'key') return false;
  const cls = content.get(CharacterKind, id).class;
  return it.type === '' || (cls !== null && content.get(ClassKind, cls).wields.includes(it.type));
}

/** Wears an item from the bag, and puts back what was worn in its place. */
export function wear(world: World, id: string, item: string): void {
  const content = contentIn(world);
  const m = world.resource(Story).party.find((x) => x.id === id);
  if (m === undefined || carried(world, item) === 0 || !canWear(content, id, item)) return;
  const slot = content.get(ItemKind, item).kind as 'weapon' | 'armour' | 'charm';
  if (m[slot] !== '') carry(world, m[slot], 1);
  carry(world, item, -1);
  m[slot] = item;
  learnFrom(world, m, item);
  m.hp = Math.min(m.hp, statsOf(content, id, m).hp);
}

export function useOn(world: World, item: string, m: Member): boolean {
  if (carried(world, item) === 0) return false;
  const it = contentIn(world).get(ItemKind, item);
  if (it.kind === 'use' && learnFrom(world, m, item)) { if (!it.keep) carry(world, item, -1); return true; }
  const max = statsOf(contentIn(world), m.id, m).hp;
  if (it.kind !== 'use' || it.heal === 0 || m.hp >= max || (m.hp <= 0 && !it.revive)) return false;
  m.hp = Math.min(max, m.hp + it.heal);
  if (!it.keep) carry(world, item, -1);
  return true;
}

// --- Scripts --------------------------------------------------------------------------------------------------------

/** The steps a script's `src` names, so that a save holds only where each script has got to. */
export function stepsOf(content: Content, src: string): readonly Step[] {
  const [kind = '', a = '', b = '', c = ''] = src.split('/');
  switch (kind) {
    case 'scene': return a === '' ? [] : content.get(SceneKind, a).steps;
    case 'thing': return content.get(MapKind, a).things.find((x) => x.id === b.split('#')[0])?.steps ?? [];
    case 'node': return content.get(TalkKind, a).nodes.find((n) => n.id === b)?.steps ?? [];
    case 'choice': return content.get(TalkKind, a).nodes.find((n) => n.id === b)?.choices[Number(c)]?.steps ?? [];
    case 'beat': return content.get(BattleKind, a).beats[Number(b)]?.steps ?? [];
    case 'plea': return content.get(BattleKind, a).pleas[Number(b)]?.steps ?? [];
    case 'lesson': return content.get(MentorKind, a).lessons[Number(b)]?.steps ?? [];
    default: return [];
  }
}

export function runScript(world: World, src: string): void {
  if (stepsOf(contentIn(world), src).length > 0) world.resource(Script).stack.push({ src, at: 0 });
}

const MARKUP = /\[([a-z0-9-]+)(?:\|([^\]]*))?\]/g;
/** Shows a line and teaches the words in it. */
export function showLine(world: World, who: string, text: string): void {
  const s = world.resource(Script);
  s.serial++;
  s.line = { who, text, serial: s.serial };
  for (const m of text.matchAll(MARKUP)) learnWord(world, m[1]!);
}

/** The walker a script means: "party" or a thing's id on this map. */
function walkerOf(world: World, who: string) {
  const f = world.resource(Field);
  return who === 'party' ? f : f.things.find((x) => x.id === who);
}

/** Where the map and the hour put somebody. */
export function homeOf(world: World, p: Placed): Point & { facing: string } {
  const stay = p.def.stays.find((x) => holds(world, x.when)), at = stay === undefined ? undefined : gridOf(contentIn(world), p.key.split('/')[0]!).spots.get(stay.spot)?.[0];
  return at === undefined ? { x: p.x, y: p.y, facing: p.def.facing } : { ...at, facing: stay!.facing || p.def.facing };
}

/** After a jump in time: people are where they would have got to, and the weather has had its chance to change. */
function newHours(world: World): void {
  const f = world.resource(Field);
  turnWeather(world, (when) => holds(world, when));
  if (f.map === '') return;
  for (const p of gridOf(contentIn(world), f.map).things) {
    const w = f.things.find((x) => x.id === p.id);
    if (w === undefined || p.def.stays.length === 0) continue;
    const { x, y, facing } = homeOf(world, p);
    if (x !== f.x || y !== f.y) Object.assign(w, { x, y, fromX: x, fromY: y, since: -999, facing, path: [] });
  }
}

/** Puts the party on a map, with every thing at its own place. */
export function arrive(world: World, map: string, spot: string): void {
  const content = contentIn(world);
  const f = world.resource(Field), grid = gridOf(content, map);
  const at = grid.spots.get(spot)?.[0] ?? { x: 1, y: 1 };
  const facing = f.facing;
  Object.assign(f, { map, x: at.x, y: at.y, fromX: at.x, fromY: at.y, since: -999, facing, arrived: false, partyPath: [], calm: 0 });
  f.trail = world.resource(Story).party.slice(1).map(() => ({ x: at.x, y: at.y, fromX: at.x, fromY: at.y, since: -999, facing }));
  f.things = grid.things.map((p) => { const { x, y, facing: looks } = homeOf(world, p); return { id: p.id, path: [], homeX: p.x, homeY: p.y, x, y, fromX: x, fromY: y, since: -999, facing: looks }; });
  turnWeather(world, (when) => holds(world, when));
  world.resource(Script).music = '';
}

/** Does one step. True when the script may go straight on to the next. */
function run(world: World, step: Step): boolean {
  if (!holds(world, step.when)) return true;
  const content = contentIn(world);
  const s = world.resource(Story), sc = world.resource(Script), f = world.resource(Field);
  const { a, b, n } = step;
  switch (step.verb) {
    case 'say': showLine(world, a, b); return false;
    case 'narrate': showLine(world, '', a); return false;
    case 'set': setFlag(world, a); return true;
    case 'clear': s.flags = s.flags.filter((x) => x !== a); return true;
    case 'give': carry(world, a, n); news(world, 'item', a, n); return true;
    case 'take': takeAway(world, a, n); return true;
    case 'gold': s.gold = Math.max(0, s.gold + n); if (n !== 0) news(world, 'gold', '', n); return true;
    case 'learn': learnWord(world, a); return true;
    case 'quest': {
      const q = s.quests.find((x) => x.id === a);
      const order = content.get(QuestKind, a).stages.map((x) => x.id);
      if (q === undefined) s.quests.push({ id: a, stage: b });
      // A quest never goes back: a clue found late must not undo a stage already reached.
      else if (order.indexOf(b) > order.indexOf(q.stage)) q.stage = b; else return true;
      news(world, 'quest', a); return true;
    }
    case 'join': join(world, a); return true;
    case 'leave': {
      const at = s.party.findIndex((m) => m.id === a);
      if (at > 0) { s.away.push(s.party[at]!); s.party.splice(at, 1); f.trail.pop(); }
      return true;
    }
    case 'bond': {
      const m = memberOf(world, a);
      const top = content.get(CharacterKind, a).bonds.length;
      if (m !== undefined && m.bond < top) { m.bond = Math.min(top, m.bond + n); news(world, 'bond', a, m.bond); }
      return true;
    }
    case 'standing': addStanding(world, a, n); return true;
    case 'teach': { const m = memberOf(world, a); if (m !== undefined && content.has(AbilityKind, b)) learn(world, m, b); return true; }
    case 'grow': { const m = memberOf(world, a); if (m !== undefined) grow(world, m, b as Stat, n); return true; }
    case 'time': goToTime(world, a); newHours(world); return true;
    case 'pass': passTime(world, n); newHours(world); return true;
    case 'weather': setWeather(world, a); return true;
    case 'heal': case 'camp': rest(world); if (step.verb === 'camp') setFlag(world, 'camped'); return true;
    case 'hurt': if (strike(world, a, n)) return true; for (const m of s.party) if (a === 'party' || m.id === a) m.hp = Math.max(1, m.hp - n); return true;
    case 'shop': world.resource(Shop).id = a; return false;
    case 'train': world.resource(Shop).mentor = a; return false;
    case 'summon': summon(world, a); return true;
    case 'ground': changeGround(world, a, b); return true;
    case 'battle': startFight(world, a); return false;
    case 'go': arrive(world, a, b); return true;
    case 'talk': startTalk(world, a, ''); return false;
    case 'scene': runScript(world, `scene/${a}`); return false;
    case 'walk': {
      const w = walkerOf(world, a), to = gridOf(content, f.map).spots.get(b)?.[0];
      if (w === undefined || to === undefined) return true;
      const grid = gridOf(content, f.map);
      const path = pathTo(w, to, (x, y) => grid.open(x, y)) ?? [];
      const flat = path.flatMap((p) => [p.x, p.y]);
      if (w === f) f.partyPath = flat; else (w as (typeof f.things)[number]).path = flat;
      return flat.length === 0;
    }
    case 'face': { const w = walkerOf(world, a); if (w !== undefined && b in DIRS) w.facing = b; return true; }
    case 'wait': sc.waitUntil = world.tick + Math.round(n * TICKS); return false;
    case 'fade': sc.fadeFrom = sc.fade; sc.fade = n; sc.fadeAt = world.tick; sc.waitUntil = world.tick + 30; return false;
    case 'shake': sc.shakeUntil = world.tick + Math.round(n * TICKS); return true;
    case 'cue': cue(world, a); return true;
    case 'music': sc.music = a; return true;
    case 'ending': s.ending = a; sc.stack = []; return false;
    default: return true;
  }
}

export function cue(world: World, id: string): void {
  const s = world.resource(Script);
  if (id !== '') s.cues = [...s.cues.slice(-7), { id, tick: world.tick }];
}

const blocked = (world: World): boolean => {
  const f = world.resource(Field), s = world.resource(Script);
  return s.line !== null || world.resource(Shop).id !== '' || world.resource(Shop).mentor !== '' || world.tick < s.waitUntil || (world.resource(Fight).id !== '' && s.stack.length <= world.resource(Fight).depth) || f.partyPath.length > 0
    || f.things.some((x) => x.path.length > 0) || world.resource(Story).ending !== '';
};

/** Runs scripts until one has to wait. A conversation holds the scripts beneath it until it closes. */
export function runScripts(world: World): void {
  const s = world.resource(Script), talk = world.resource(Talk);
  for (let guard = 0; guard < 500; guard++) {
    if (blocked(world)) return;
    if (talk.id !== '' && s.stack.length <= talk.depth) {
      if (!talkOn(world)) return;
      continue;
    }
    const top = s.stack.at(-1);
    if (top === undefined) return;
    const step = stepsOf(contentIn(world), top.src)[top.at];
    if (step === undefined) { s.stack.pop(); continue; }
    top.at++;
    run(world, step);
  }
  throw new Error(`a script never stops: ${s.stack.map((x) => x.src).join(' > ')}`);
}

// --- Shops ----------------------------------------------------------------------------------------------------------

export const rulesOf = (content: Content) => content.get(RulesKind, 'rules');

/** What a shop's prices are multiplied by for what its faction thinks: 1 at a standing of 50, and for a shop with none. */
function favour(world: World, shop: string): number {
  const content = contentIn(world), { faction } = content.get(ShopKind, shop);
  return faction === null ? 1 : 1 + ((50 - standingOf(world, faction)) / 50) * rulesOf(content).standingPrice;
}

/** What a shop has now, with its price. */
export function wares(world: World, shop: string): { item: string; price: number }[] {
  const content = contentIn(world);
  return content.get(ShopKind, shop).sells.filter((x) => holds(world, x.when) && !(x.once && world.resource(Story).flags.includes(`bought:${shop}/${x.item}`)))
    .map((x) => ({ item: x.item, price: Math.max(1, worth(world, shop, x.item), Math.round((x.price || content.get(ItemKind, x.item).price) * favour(world, shop))) }));
}
/** What a shop gives for an item, or 0 when it will not take it. */
export function worth(world: World, shop: string, item: string): number {
  const content = contentIn(world), it = content.get(ItemKind, item);
  return !content.get(ShopKind, shop).buys || it.kind === 'key' ? 0 : Math.floor(it.price * rulesOf(content).sellShare);
}
export function buy(world: World, item: string): void {
  const s = world.resource(Story), shop = world.resource(Shop).id, ware = wares(world, shop).find((x) => x.item === item);
  if (ware === undefined || s.gold < ware.price) return;
  s.gold -= ware.price;
  carry(world, item, 1);
  setFlag(world, `bought:${shop}/${item}`);
}
export function sell(world: World, item: string): void {
  if (carried(world, item) === 0) return;
  const gold = worth(world, world.resource(Shop).id, item);
  if (gold === 0) return;
  carry(world, item, -1);
  world.resource(Story).gold += gold;
}

/** Moves a member one place up the order. The leader stays the leader. */
export function forward(world: World, id: string): void {
  const p = world.resource(Story).party, i = p.findIndex((m) => m.id === id);
  if (i > 1) { const [m] = p.splice(i, 1); p.splice(i - 1, 0, m!); }
}

// --- Conversations --------------------------------------------------------------------------------------------------

/** The one campaign a game has. */
export const campaignOf = (world: World): Readonly<DataOf<typeof CampaignKind.schema>> => { const c = contentIn(world); return c.get(CampaignKind, c.ids(CampaignKind)[0]!); };

export function startTalk(world: World, id: string, thing: string): void {
  const content = contentIn(world);
  const record = content.get(TalkKind, id);
  const node = record.opens.find((o) => holds(world, o.when))?.node ?? record.nodes[0]?.id ?? '';
  const talk = world.resource(Talk);
  Object.assign(talk, { id, thing, node, said: 0, hub: '', phase: 'say', depth: world.resource(Script).stack.length });
}

export const nodeOf = (content: Content, id: string, node: string) => content.get(TalkKind, id).nodes.find((n) => n.id === node);

/** The choices on offer now, each with its place in the node. */
export function choicesNow(world: World): { index: number; text: string }[] {
  const talk = world.resource(Talk);
  const node = talk.id === '' ? undefined : nodeOf(contentIn(world), talk.id, talk.node);
  return (node?.choices ?? []).map((c, index) => ({ index, text: c.text, when: c.when })).filter((c) => holds(world, c.when));
}

export const asking = (world: World): boolean => {
  const talk = world.resource(Talk);
  return talk.id !== '' && talk.phase === 'choose' && (nodeOf(contentIn(world), talk.id, talk.node)?.ask ?? false);
};

export function closeTalk(world: World): void {
  const talk = world.resource(Talk);
  if (talk.id === '') return;
  setFlag(world, `met:${talk.id}`);
  Object.assign(talk, { id: '', thing: '', node: '', hub: '', phase: 'say', said: 0, depth: 0 });
}

function goNode(world: World, node: string): void {
  const talk = world.resource(Talk);
  if (node === '' || node === 'end') closeTalk(world);
  else Object.assign(talk, { node, said: 0, phase: 'say' });
}

/** Moves the conversation on by one piece. False when it waits for the player. */
function talkOn(world: World): boolean {
  const content = contentIn(world), talk = world.resource(Talk);
  const node = nodeOf(content, talk.id, talk.node);
  if (node === undefined) { closeTalk(world); return true; }
  if (talk.phase === 'say') {
    const line = node.says[talk.said];
    if (line === undefined) { talk.phase = 'do'; runScript(world, `node/${talk.id}/${talk.node}`); return true; }
    talk.said++;
    if (holds(world, line.when)) showLine(world, line.who || content.get(TalkKind, talk.id).who, line.text);
    return true;
  }
  if (talk.phase === 'do') {
    if (node.ask) talk.hub = node.id;
    if (node.ask || choicesNow(world).length > 0) { talk.phase = 'choose'; return false; }
    // A node that goes nowhere goes back to where the question was asked.
    goNode(world, node.to || (talk.hub === node.id ? '' : talk.hub));
    // Coming back to the question does not repeat the greeting.
    if (talk.node === talk.hub && talk.hub !== '') talk.phase = 'choose';
    return true;
  }
  return false;
}

export function choose(world: World, index: number): void {
  const talk = world.resource(Talk);
  const c = nodeOf(contentIn(world), talk.id, talk.node)?.choices[index];
  if (talk.phase !== 'choose' || c === undefined || !holds(world, c.when)) return;
  const src = `choice/${talk.id}/${talk.node}/${index}`;
  goNode(world, c.to);
  runScript(world, src);
}

/** What somebody typed, as a word's id: by id, name or one of its other names. */
export function wordFrom(content: Content, typed: string): string {
  const plain = (x: string): string => x.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/^the /, '');
  const want = plain(typed);
  return content.ids(WordKind).find((id) => {
    const w = content.get(WordKind, id);
    return [id, w.name, ...w.also].some((x) => plain(x) === want);
  }) ?? '';
}

/** Asks about a word. A word the player worked out for themselves counts, whether or not anyone has said it. */
export function ask(world: World, typed: string): void {
  if (!asking(world)) return;
  const content = contentIn(world), talk = world.resource(Talk);
  const word = wordFrom(content, typed);
  const record = content.get(TalkKind, talk.id);
  const topic = record.topics.find((x) => x.word === word && holds(world, x.when));
  if (word !== '') {
    setFlag(world, `asked:${talk.id}/${word}`);
    if (!talk.asked.includes(`${talk.id}/${word}`)) talk.asked.push(`${talk.id}/${word}`);
  }
  if (topic !== undefined) { learnWord(world, word); goNode(world, topic.node); return; }
  showLine(world, record.who, record.unknown || campaignOf(world).unknown);
}

/** Starts a new game: the campaign's first map, party and scene. */
export function newGame(world: World): void {
  const content = contentIn(world);
  const id = content.ids(CampaignKind)[0];
  if (id === undefined) throw new Error('this content has no campaign record, so there is no game to start');
  const c = content.get(CampaignKind, id);
  const s = world.resource(Story);
  Object.assign(s, { begun: true, flags: [], words: [], quests: [], standing: [], bag: c.bag.map((b) => ({ ...b })), gold: c.gold, away: [], ending: '', news: [],
    party: c.party.map((m) => makeMember(content, m)) });
  Object.assign(world.resource(Script), { stack: [], waitUntil: 0, fade: 0, fadeFrom: 0, fadeAt: -999, shakeUntil: 0, cues: [], music: '', line: null, serial: 0 });
  Object.assign(world.resource(Talk), { id: '', thing: '', node: '', said: 0, hub: '', phase: 'say', depth: 0, asked: [] });
  world.resource(Shop).id = '';
  world.resource(Atlas).maps = [];
  startClock(world);
  Object.assign(world.resource(Fight), { beats: [], pending: [], ground: [], bag: [], id: '', units: [], turn: -1, phase: 'clock', spoken: [], fx: [], banner: '', plan: null });
  const f = world.resource(Field);
  Object.assign(f, { facing: 'up', heldDir: '', steps: 0 });
  arrive(world, c.startMap, c.startSpot);
  if (c.opening !== '') runScript(world, `scene/${c.opening}`);
}

export { toward };
