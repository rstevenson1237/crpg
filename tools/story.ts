// Works out everything that could ever happen in a game, without playing it. It starts with what is true at the
// beginning and keeps adding what that makes possible, until nothing new turns up. What is left over can never happen.
//
// It is generous on purpose: every battle can be won, every "not" can be so, and what was once possible stays possible.
// So whatever it calls impossible is a real mistake, and it can miss a mistake that depends on the order of events.

import { type Content } from 'display-engine/content';
import { BattleKind, CampaignKind, CharacterKind, ClassKind, EndingKind, FactionKind, ItemKind, MapKind, MentorKind, PropKind, QuestKind, SceneKind, ShopKind, TalkKind, type Step } from '../src/sim/kinds.ts';
import { DIRS, gridOf, type Grid, type Placed, type Point } from '../src/sim/map.ts';
import { type Finding } from './lint.ts';

/** What stands in the way: a part of a condition that never comes true, and the places that wait for it. */
export interface Wait { part: string; where: string[] }

export interface Possible {
  /** Conditions that could come true, as a `when` writes them, and records reached: `scene:x`, `talk:x`, `node:talk/x`, `thing:map/x`, `ending:x`. */
  facts: ReadonlySet<string>;
  /** The maps each `talk:`, `scene:`, `battle:` and speaking `who:` can turn up on. */
  seenOn: ReadonlyMap<string, ReadonlySet<string>>;
  /** Where each word, item and flag comes from. */
  sources: ReadonlyMap<string, ReadonlySet<string>>;
  waits: readonly Wait[];
  can(when: string): boolean;
}

const COMPARE = /^(.*?)(>=|<|=)(.+)$/;
const MARKUP = /\[([a-z0-9-]+)(?:\|[^\]]*)?\]/g;
const ACROSS = ['counter', 'table', 'stall'];

export const partsOf = (when: string): string[] => when.split(/\s+/).filter((x) => x !== '');

/** Thrown where events cannot go on: at a step that would make so what never is, and at an ending. */
class Stop extends Error {}

/**
 * `without` holds parts of a condition that are never to come true, to see what could still happen then. Nothing goes past
 * a step that would make one of them so: without the battle won, the party never sees what comes after it.
 */
export function possible(content: Content, without: readonly string[] = []): Possible {
  const campaign = content.get(CampaignKind, content.ids(CampaignKind)[0]!), banned = new Set(without), leader = campaign.party[0];
  const facts = new Set<string>(), seenOn = new Map<string, Set<string>>(), sources = new Map<string, Set<string>>(), waits = new Map<string, Set<string>>();
  const landings = new Map<string, Set<string>>(), busy = new Set<string>();
  /** The map that things are happening on, and the record they are written in. */
  let here = '', place = '', grew = true;

  const into = (all: Map<string, Set<string>>, key: string, value: string): void => { const had = all.get(key); if (had === undefined) all.set(key, new Set([value])); else had.add(value); };
  const add = (fact: string): void => {
    if (banned.has(fact)) throw new Stop();
    if (place !== '') into(sources, fact, place);
    if (!facts.has(fact)) { facts.add(fact); grew = true; }
  };
  const land = (map: string, spot: string): void => { if (!landings.get(map)?.has(spot)) { into(landings, map, spot); grew = true; } };

  // --- Conditions

  /** Whether one part, without its `!`, could be true. */
  const could = (part: string): boolean => {
    if (banned.has(part)) return false;
    const m = COMPARE.exec(part), name = m?.[1] ?? part, op = m?.[2] ?? '', value = Number(m?.[3]), colon = name.indexOf(':'), kind = colon < 0 ? name : name.slice(0, colon), id = name.slice(colon + 1);
    switch (kind) {
      case 'turn': case 'hour': case 'day': case 'time': case 'weather': case 'hp': return true;
      case 'gold': return op === '<' || campaign.gold >= value || facts.has('more:gold');
      case 'standing': {
        const { starts } = content.get(FactionKind, id);
        if (op === '<') return starts < value || facts.has(`less:${name}`);
        return starts >= value || (op === '=' && facts.has(`less:${name}`)) || facts.has(`more:${name}`);
      }
      case 'bond': return op === '<' || (facts.has(name) && (op === '' || value <= content.get(CharacterKind, id).bonds.length));
      case 'item': return op === '<' || facts.has(name);
      case 'quest': return op === '=' ? facts.has(part) : facts.has(name);
      default: return facts.has(part);
    }
  };
  /** Whether one part, without its `!`, could be false. */
  const couldNot = (part: string): boolean => !(part === `party:${leader}` || part === `class:${leader === undefined ? '' : content.get(CharacterKind, leader).class}`);
  const either = (part: string): boolean => part.split('|').some((p) => (p.startsWith('!') ? couldNot(p.slice(1)) : could(p)));
  /** Whether a whole condition could hold: every part could, and no two rule each other out. */
  const can = (when: string): boolean => {
    const parts = partsOf(when), stages = new Map<string, string>();
    for (const p of parts) {
      if (parts.includes(`!${p}`)) return false;
      const [, quest, stage] = /^(quest:[^=|<>]+)=([^|]+)$/.exec(p) ?? [];
      if (quest === undefined) continue;
      if (stages.has(quest) && stages.get(quest) !== stage) return false;
      stages.set(quest, stage!);
    }
    return parts.every(either);
  };
  const holds = (when: string, where: string): boolean => {
    if (can(when)) return true;
    for (const p of partsOf(when)) if (!either(p)) into(waits, p, where);
    return false;
  };
  /** Whether a thing could be gone because its condition stopped holding. */
  const canLeave = (when: string): boolean => partsOf(when).some((part) => part.split('|').every((p) => (p.startsWith('!') ? could(p.slice(1)) : couldNot(p))));

  /** Runs what a condition guards. When that cannot go on, the rest still can if the condition might not have held. */
  const guarded = (when: string, where: string, run: () => void): void => {
    if (!holds(when, where)) return;
    if (canLeave(when)) attempt(run); else run();
  };
  /** Runs something the player may leave alone. False when it cannot go on. */
  const attempt = (run: () => void): boolean => {
    try { run(); return true; } catch (e) { if (e instanceof Stop) return false; throw e; }
  };

  // --- People

  const carry = (item: string): void => { add(`item:${item}`); const it = content.get(ItemKind, item); for (const a of [...it.grants, ...it.teaches]) add(`knows:${a}`); };
  const join = (id: string): void => {
    const c = content.get(CharacterKind, id);
    add(`party:${id}`);
    if (c.class !== null) { add(`class:${c.class}`); for (const a of content.get(ClassKind, c.class).abilities) add(`knows:${a}`); }
    for (const a of c.abilities) add(`knows:${a}`);
    for (const i of [c.weapon, c.armour, c.charm]) if (i !== null) carry(i);
  };

  // --- What scripts do

  const inside = (key: string, run: () => void): void => {
    if (here !== '') into(seenOn, key, here);
    add(key);
    if (busy.has(key)) return;
    busy.add(key);
    const was = place; place = key;
    try { run(); } finally { place = was; busy.delete(key); }
  };
  const line = (who: string, text: string): void => {
    if (who !== '' && here !== '') into(seenOn, `who:${who}`, here);
    for (const m of text.matchAll(MARKUP)) add(`word:${m[1]}`);
  };
  const scene = (id: string): void => { if (id !== '') inside(`scene:${id}`, () => steps(content.get(SceneKind, id).steps)); };
  const battle = (id: string): void => inside(`battle:${id}`, () => {
    const b = content.get(BattleKind, id);
    scene(b.before);
    for (const x of b.beats) guarded(x.when, `battle "${id}", a beat`, () => steps(x.steps));
    for (const p of b.pleas) if (could(`word:${p.word}`) && holds(p.when, `battle "${id}", plea "${p.word}"`)) attempt(() => { add(`spoke:${id}/${p.word}`); line('', p.text); steps(p.steps); });
    if (b.lose !== '') attempt(() => { add(`lost:${id}`); scene(b.lose); });
    add(`won:${id}`);
    if (b.gold + b.goldMore > 0) add('more:gold');
    for (const l of b.loot) if (holds(l.when, `battle "${id}", loot "${l.item}"`)) attempt(() => carry(l.item));
    scene(b.win);
  });
  const talk = (id: string): void => inside(`talk:${id}`, () => {
    const t = content.get(TalkKind, id), seen = new Set<string>(), next: string[] = [];
    for (const o of t.opens) { if (holds(o.when, `talk "${id}", open "${o.node}"`)) next.push(o.node); if (o.when === '') break; }
    if (t.opens.length === 0 && t.nodes[0] !== undefined) next.push(t.nodes[0].id);
    const own = place;
    let closed = false;
    const goTo = (node: string): void => { if (node === '' || node === 'end') closed = true; else next.push(node); };
    while (next.length > 0) {
      const at = next.pop()!, n = t.nodes.find((x) => x.id === at), where = `talk "${id}", node "${at}"`;
      if (n === undefined || seen.has(at)) continue;
      seen.add(at);
      place = `node:${id}/${at}`;
      attempt(() => {
        add(place);
        for (const s of n.says) guarded(s.when, where, () => line(s.who || t.who, s.text));
        steps(n.steps, where);
        // Where the player may ask, they may also say goodbye.
        if (n.ask) closed = true;
        if (!n.ask && n.choices.every((c) => c.when !== '')) goTo(n.to);
        for (const c of n.choices) if (holds(c.when, `${where}, choice "${c.text}"`) && attempt(() => steps(c.steps, where))) goTo(c.to);
        const answered = new Set<string>();
        if (n.ask) for (const x of t.topics) {
          if (answered.has(x.word) || !could(`word:${x.word}`)) continue;
          if (x.when === '') answered.add(x.word);
          if (attempt(() => add(`asked:${id}/${x.word}`)) && holds(x.when, `talk "${id}", topic "${x.word}"`)) goTo(x.node);
        }
      });
      place = own;
    }
    if (!closed) throw new Stop();
    add(`met:${id}`);
  });
  const shop = (id: string): void => inside(`shop:${id}`, () => {
    const s = content.get(ShopKind, id);
    if (s.buys) add('more:gold');
    for (const x of s.sells) if (holds(x.when, `shop "${id}", "${x.item}"`)) attempt(() => { carry(x.item); add(`bought:${id}/${x.item}`); });
  });
  const train = (id: string): void => inside(`mentor:${id}`, () => {
    for (const l of content.get(MentorKind, id).lessons) {
      if (!holds(l.when, `mentor "${id}", lesson "${l.id}"`) || (l.classes.length > 0 && !l.classes.some((c) => could(`class:${c}`)))) continue;
      attempt(() => { add(`taught:${id}/${l.id}`); if (l.ability !== null) add(`knows:${l.ability}`); steps(l.steps); });
    }
  });
  function steps(list: readonly Step[], where = place): void {
    for (const { verb, a, b, n, when } of list) guarded(when, where, () => {
      switch (verb) {
        case 'say': line(a, b); break;
        case 'narrate': line('', a); break;
        case 'set': add(a); break;
        case 'give': carry(a); break;
        case 'gold': if (n > 0) add('more:gold'); break;
        case 'learn': add(`word:${a}`); break;
        case 'quest': add(`quest:${a}`); add(`quest:${a}=${b}`); break;
        case 'join': join(a); break;
        case 'bond': add(`bond:${a}`); break;
        case 'standing': add(`${n > 0 ? 'more' : 'less'}:standing:${a}`); for (const r of content.get(FactionKind, a).rivals) add(`${n > 0 ? 'less' : 'more'}:standing:${r.faction}`); break;
        case 'teach': if (could(`party:${a}`)) add(`knows:${b}`); break;
        case 'camp': add('camped'); break;
        case 'go': land(a, b); break;
        case 'walk': if (a === 'party' && here !== '' && gridOf(content, here).spots.has(b)) land(here, b); break;
        case 'scene': scene(a); break;
        case 'talk': talk(a); break;
        case 'battle': battle(a); break;
        case 'shop': shop(a); break;
        case 'train': train(a); break;
        case 'ending': add(`ending:${a}`); throw new Stop();
      }
    });
  }

  // --- Walking about

  /** Whether a thing always stands in the way of what is behind it. */
  const bars = (p: Placed): boolean => {
    const d = p.def, solidProp = (id: string): boolean => id === '' || content.get(PropKind, id).solid;
    if (d.step || !d.solid || d.hidden || d.stays.length > 0 || d.wander || (d.when !== '' && canLeave(d.when))) return false;
    if (d.look !== '') return true;
    if (d.once && facts.has(`done:${p.key}`) && (d.after === '' || !solidProp(d.after))) return false;
    return solidProp(d.prop);
  };
  /** The tiles of a map the party could stand on now. What lies on them happens on the way, and may be as far as they get. */
  const walkable = (g: Grid): Set<string> => {
    const walls = new Set(g.things.filter(bars).map((p) => `${p.x},${p.y}`)), underfoot = new Map(g.things.filter((p) => p.def.step).map((p) => [`${p.x},${p.y}`, p]));
    const seen = new Set<string>(), queue: Point[] = [], go = (p: Point): void => { const k = `${p.x},${p.y}`; if (!seen.has(k)) { seen.add(k); queue.push(p); } };
    for (const s of landings.get(g.id) ?? []) go(g.spots.get(s)?.[0] ?? { x: 1, y: 1 });
    const landed = queue.length;
    for (let i = 0; i < queue.length; i++) {
      const p = queue[i]!, thing = underfoot.get(`${p.x},${p.y}`);
      // Nothing happens where they arrive, only where they step.
      if (thing !== undefined && !use(g, thing) && i >= landed) continue;
      for (const d of Object.values(DIRS)) {
        const x = p.x + d.x, y = p.y + d.y;
        if (g.open(x, y) && !walls.has(`${x},${y}`) && Math.abs(g.ground(x, y) - g.ground(p.x, p.y)) <= 1) go({ x, y });
      }
    }
    return seen;
  };
  /** Whether the party could face a thing, or stand on it. */
  const near = (g: Grid, p: Placed, stood: ReadonlySet<string>): boolean => {
    const at = (x: number, y: number): boolean => stood.has(`${x},${y}`);
    // Somebody who moves about may be met anywhere they go.
    const spots = [p, ...p.def.stays.flatMap((s) => g.spots.get(s.spot)?.slice(0, 1) ?? [])];
    return spots.some((q) => at(q.x, q.y) || Object.values(DIRS).some((d) => {
      if (at(q.x + d.x, q.y + d.y)) return true;
      const { prop } = g.tile(q.x + d.x, q.y + d.y);
      return prop !== '' && ACROSS.includes(content.get(PropKind, prop).shape) && at(q.x + 2 * d.x, q.y + 2 * d.y);
    }));
  };
  /** What a thing does. False when the party cannot go on from there: a door takes them away, and a battle may have to be won. */
  function use(g: Grid, p: Placed): boolean {
    const d = p.def, where = `map "${g.id}", thing "${d.id}"`;
    if (!holds(d.when, where)) return true;
    const on = attempt(() => inside(`thing:${p.key}`, () => {
      if (d.hidden || d.trap) add(`found:${p.key}`);
      if (d.trap && d.disarm !== '' && holds(d.disarm, `${where}, disarm`)) attempt(() => scene(d.disarmed));
      if (d.lock !== '') {
        const key = holds(d.lock, `${where}, lock`);
        if (!key && d.force === '') { line('', d.locked); return; }
        add(`open:${p.key}`);
        if (key) attempt(() => scene(d.force)); else scene(d.force);
      }
      if (d.to !== '') { land(d.to, d.spot); throw new Stop(); }
      if (d.talk !== '') { talk(d.talk); return; }
      steps(d.steps, where);
      if (d.once || d.trap) add(`done:${p.key}`);
    }));
    return on || canLeave(d.when);
  }
  const visit = (map: string): void => {
    const g = gridOf(content, map);
    here = map; place = `map:${map}`;
    add(`been:${map}`);
    scene(g.record.arrive);
    const stood = walkable(g);
    for (const id of content.ids(CharacterKind)) { const own = content.get(CharacterKind, id).talk; if (own !== null && could(`party:${id}`)) attempt(() => talk(own)); }
    for (const w of g.record.wilds) if (holds(w.when, `map "${map}", wild "${w.battle}"`) && g.tiles.some((t, i) => t === w.tile && stood.has(`${i % g.width},${Math.floor(i / g.width)}`))) attempt(() => battle(w.battle));
    for (const p of g.things) if (!p.def.step && near(g, p, stood)) use(g, p);
  };

  const begin = (): void => {
    here = ''; place = 'campaign';
    for (const id of campaign.party) join(id);
    for (const b of campaign.bag) carry(b.item);
    here = campaign.startMap;
    scene(campaign.opening);
    land(campaign.startMap, campaign.startSpot);
  };
  while (grew) {
    grew = false;
    waits.clear();
    if (attempt(begin)) for (const map of [...landings.keys()]) attempt(() => visit(map));
  }
  return { facts, seenOn, sources, can, waits: [...waits].map(([part, where]) => ({ part, where: [...where] })) };
}

/** What can never happen in a game, as the linter's findings. */
export function lintStory(content: Content, story = possible(content)): Finding[] {
  const out: Finding[] = [], { facts } = story;
  const say = (level: Finding['level'], where: string, message: string): void => { out.push({ level, where, message }); };
  for (const id of content.ids(EndingKind)) {
    if (!facts.has(`ending:${id}`)) say('error', `ending "${id}"`, 'the game can never get to it');
    else content.get(EndingKind, id).pages.forEach((p, i) => { if (!story.can(p.when)) say('warning', `ending "${id}", page ${i + 1}`, `it can never be read: "${p.when}" is never so`); });
  }
  for (const id of content.ids(QuestKind)) {
    if (!facts.has(`quest:${id}`)) { say('warning', `quest "${id}"`, 'it can never begin'); continue; }
    for (const s of content.get(QuestKind, id).stages) if (!facts.has(`quest:${id}=${s.id}`)) say(s.done ? 'error' : 'warning', `quest "${id}"`, `it can never get to "${s.id}"`);
  }
  for (const id of content.ids(MapKind)) {
    const m = content.get(MapKind, id);
    if (m.arena) continue;
    if (!facts.has(`been:${id}`)) { say('error', `map "${id}"`, 'the party can never get here'); continue; }
    for (const p of gridOf(content, id).things) {
      const d = p.def, does = d.talk !== '' || d.steps.length > 0 || d.to !== '';
      if (does && !facts.has(`thing:${p.key}`)) say('warning', `map "${id}", thing "${p.id}"`, 'the party can never use it');
      else if (d.lock !== '' && !facts.has(`open:${p.key}`)) say('warning', `map "${id}", thing "${p.id}"`, `its lock can never be opened: "${d.lock}" is never so`);
    }
  }
  for (const id of content.ids(TalkKind)) {
    if (!facts.has(`talk:${id}`)) { say('warning', `talk "${id}"`, 'nobody can ever have it'); continue; }
    const lost = content.get(TalkKind, id).nodes.filter((n) => !facts.has(`node:${id}/${n.id}`)).map((n) => `"${n.id}"`);
    if (lost.length > 0) say('warning', `talk "${id}"`, `nobody can ever hear ${lost.join(', ')}`);
  }
  for (const id of content.ids(BattleKind)) if (!facts.has(`battle:${id}`)) say('warning', `battle "${id}"`, 'it can never begin');
  for (const id of content.ids(ItemKind)) if (!facts.has(`item:${id}`)) say('warning', `item "${id}"`, 'the party can never have it');
  // Why, when something is wrong: the conditions that everything else is waiting on.
  if (out.length > 0) for (const w of story.waits) say('warning', w.where[0]!, `it waits for "${w.part}", which can never be so${w.where.length > 1 ? `, and so do ${w.where.length - 1} more` : ''}`);
  return out;
}
