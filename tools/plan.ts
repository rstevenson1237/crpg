// `npm run plan -- [game]`: compares a game with its plan in plans/, and says what is built, what is missing and what
// does not fit. The answers are worked out from the game each time, so nobody keeps a list of what is done.

import { type Content } from 'display-engine/content';
import { AbilityKind, BattleKind, CharacterKind, EndingKind, ItemKind, MapKind, SceneKind, StatusKind, TalkKind, TileKind, WordKind, type Step } from '../src/sim/kinds.ts';
import { GAME } from '../content.config.ts';
import { gridOf } from '../src/sim/map.ts';
import { allSteps } from '../src/sim/fight.ts';
import { loadGame } from './load.ts';
import { ActKind, ChoiceKind, FightKind, loadPlan, PARTS, PersonKind, PlaceKind, PlotKind, SecretKind } from './plan-kinds.ts';
import { partsOf, possible, type Possible } from './story.ts';

/** The clues a secret should have when the game cannot be finished without it: a player misses one and misreads another. */
export const CLUES = 3;

export type State = 'idea' | 'to build' | 'built';
export interface Sized { is: number; plan: number }
export interface Plan {
  acts: { id: string; title: string; about: string; words: Sized; battles: Sized; places: Sized }[];
  /** `needed` is worked out: no ending can be reached without it. `missing` is what still has to come true. */
  plots: { id: string; title: string; act: string; about: string; after: string[]; state: State; optional: boolean; needed: boolean; missing: string[]; ways: { name: string; about: string; state: State }[] }[];
  people: { id: string; name: string; wants: string; hides: string; voice: string; about: string; built: boolean; planned: boolean; acts: { id: string; planned: boolean; speaks: boolean }[]; silentOn: string[] }[];
  places: { id: string; name: string; act: string; about: string; built: boolean; planned: boolean; leads: { to: string; planned: boolean; built: boolean }[]; words: number; people: string[]; secrets: number }[];
  /** `opens` counts what can only happen once it is known. */
  secrets: { id: string; truth: string; act: string; about: string; needed: boolean; state: State; opens: number; clues: { at: string; about: string; built: boolean; places: string[] }[] }[];
  /** `is` lists what the battle is made of, and `uses` what the plan wants it to be. */
  battles: { id: string; name: string; act: string; about: string; teaches: string; optional: boolean; built: boolean; planned: boolean; uses: string[]; is: string[] }[];
  choices: { id: string; title: string; act: string; about: string; options: { name: string; about: string; state: State; laters: { at: string; about: string; built: boolean }[] }[] }[];
  findings: { level: 'mistake' | 'to build' | 'note'; where: string; message: string }[];
}

const count = (text: string): number => text.split(/\s+/).filter((x) => x !== '').length;
const spoken = (steps: readonly Step[]): number => steps.reduce((n, s) => n + (s.verb === 'say' ? count(s.b) : s.verb === 'narrate' ? count(s.a) : 0), 0);

/** The name a record has among the facts of `possible`. */
const factOf = (at: string): string => (/^talk:[^/]+\/./.test(at) ? `node:${at.slice(5)}` : at);

/** Words of dialogue and narration in each record that has any, by its name among the facts. */
function wordsOf(content: Content): Map<string, number> {
  const out = new Map<string, number>();
  for (const id of content.ids(TalkKind)) out.set(`talk:${id}`, content.get(TalkKind, id).nodes.reduce((n, x) => n + x.says.reduce((m, s) => m + count(s.text), 0) + spoken(x.steps) + x.choices.reduce((m, c) => m + spoken(c.steps), 0), 0));
  for (const id of content.ids(SceneKind)) out.set(`scene:${id}`, spoken(content.get(SceneKind, id).steps));
  for (const id of content.ids(BattleKind)) { const b = content.get(BattleKind, id); out.set(`battle:${id}`, b.beats.reduce((n, x) => n + spoken(x.steps), 0) + b.pleas.reduce((n, x) => n + count(x.text) + spoken(x.steps), 0)); }
  for (const id of content.ids(MapKind)) for (const x of content.get(MapKind, id).things) out.set(`thing:${id}/${x.id}`, spoken(x.steps) + count(x.locked));
  return out;
}

/** What could still happen if a condition never came true. A condition is false as soon as one part of it is. */
function withoutEach(content: Content, when: string): Possible[] {
  return partsOf(when).filter((p) => !p.includes('!')).map((p) => possible(content, p.split('|')));
}

/** What a battle is made of, in the words of a plan's `uses`. */
export function madeOf(content: Content, id: string): string[] {
  const b = content.get(BattleKind, id), g = gridOf(content, b.map), steps = allSteps(content, [...b.beats, ...b.pleas].flatMap((x) => x.steps));
  const can = b.foes.flatMap((f) => content.get(CharacterKind, f.character).abilities).map((a) => content.get(AbilityKind, a)), pits = (t: string): boolean => t !== '' && content.get(TileKind, t).pit;
  const stands = [...g.tiles.keys()].map((i) => ({ x: i % g.width, y: Math.floor(i / g.width) })).filter((p) => g.open(p.x, p.y)).map((p) => g.ground(p.x, p.y));
  const has: Record<(typeof PARTS)[number], boolean> = {
    target: b.target !== '', late: b.foes.some((f) => f.later && !f.rises), rising: b.foes.some((f) => f.rises), warned: b.beats.some((x) => x.after > 0), words: b.pleas.length > 0,
    crumbling: steps.some((s) => s.verb === 'ground') || g.tiles.some((t) => t !== '' && content.get(TileKind, t).becomes !== ''), holes: g.tiles.some(pits), heights: stands.some((h) => h > Math.min(...stands)),
    'build-up': can.some((a) => a.build > 0), stances: can.some((a) => a.status !== null && a.kind === 'aid' && (content.get(StatusKind, a.status).parry || content.get(StatusKind, a.status).brace)),
    charge: can.some((a) => a.charge > 0), ranged: can.some((a) => a.power > 0 && a.range > 1 && a.charge === 0) };
  return PARTS.filter((p) => has[p]);
}

export function readPlan(content: Content, plan: Content, story = possible(content)): Plan {
  const findings: Plan['findings'] = [], endings = content.ids(EndingKind).map((e) => `ending:${e}`), all = wordsOf(content);
  const say = (level: Plan['findings'][number]['level'], where: string, message: string): void => { findings.push({ level, where, message }); };
  const stateOf = (when: string): State => (when === '' ? 'idea' : story.can(when) ? 'built' : 'to build');
  const acts = plan.ids(ActKind).sort((a, b) => plan.get(ActKind, a).n - plan.get(ActKind, b).n), nth = (act: string): number => acts.indexOf(act);
  const maps = content.ids(MapKind).filter((m) => !content.get(MapKind, m).arena), placed = plan.ids(PlaceKind);
  const actOf = (map: string): string | undefined => (placed.includes(map) ? plan.get(PlaceKind, map).act : undefined);
  /** Talk that goes wherever the party goes belongs to no place. */
  const anywhere = new Set(content.ids(CharacterKind).flatMap((c) => { const k = content.get(CharacterKind, c).talk; return k === null ? [] : [`talk:${k}`]; }));
  const mapsOf = (fact: string): string[] => (anywhere.has(fact.replace(/^node:([^/]+)\/.*$/, 'talk:$1')) ? [] : [...(story.seenOn.get(fact) ?? [])]);
  /** The act somebody could first come across a record in. */
  const firstAct = (fact: string): string | undefined => mapsOf(fact).map(actOf).filter((a) => a !== undefined).sort((a, b) => nth(a) - nth(b))[0];

  for (const [i, a] of acts.entries()) if (i > 0 && plan.get(ActKind, a).n === plan.get(ActKind, acts[i - 1]!).n) say('mistake', `act "${a}"`, `it has the same n as act "${acts[i - 1]}"`);

  // --- Plot
  const plotIds = plan.ids(PlotKind), depths = new Map<string, number>();
  const depth = (id: string, path: readonly string[] = []): number => {
    if (path.includes(id)) { if (!depths.has(id)) say('mistake', `plot "${id}"`, `it comes after itself: ${[...path.slice(path.indexOf(id)), id].join(', ')}`); depths.set(id, 0); return 0; }
    const known = depths.get(id);
    if (known !== undefined) return known;
    const n = Math.max(0, ...plan.get(PlotKind, id).after.map((a) => depth(a, [...path, id]) + 1));
    if (!depths.has(id)) depths.set(id, n);
    return depths.get(id)!;
  };
  plotIds.forEach((id) => depth(id));
  const without = new Map(plotIds.filter((id) => stateOf(plan.get(PlotKind, id).doneWhen) === 'built').map((id) => [id, withoutEach(content, plan.get(PlotKind, id).doneWhen)]));
  const plots = plotIds.sort((a, b) => nth(plan.get(PlotKind, a).act) - nth(plan.get(PlotKind, b).act) || depths.get(a)! - depths.get(b)!).map((id): Plan['plots'][number] => {
    const p = plan.get(PlotKind, id), where = `plot "${id}"`, state = stateOf(p.doneWhen), worlds = without.get(id) ?? [];
    const needed = worlds.length > 0 && worlds.every((w) => !endings.some((e) => w.facts.has(e)));
    const missing = state === 'to build' ? partsOf(p.doneWhen).filter((x) => !story.can(x)) : [];
    if (state === 'idea') say('to build', where, 'nothing says when it has happened: give it a done-when once you know');
    if (state === 'to build') say('to build', where, missing.length > 0 ? `nothing in the game makes ${missing.map((x) => `"${x}"`).join(' or ')} so` : `"${p.doneWhen}" can never all be so at once`);
    if (state === 'built' && worlds.length > 0 && endings.some((e) => story.facts.has(e)) && needed === p.optional) say('mistake', where, needed ? 'the plan says optional=#true, and no ending can be reached without it' : 'the game can be finished without it. Close the way round it, or write optional=#true');
    for (const a of p.after) {
      if (nth(plan.get(PlotKind, a).act) > nth(p.act)) say('mistake', where, `it comes after "${a}", which is in a later act`);
      if (state === 'built' && without.get(a)?.some((w) => w.can(p.doneWhen))) say('mistake', where, `it can happen before "${a}", which the plan puts first`);
    }
    // A way to something that does not happen yet is no further along than that is.
    const ways = p.ways.map((w) => ({ name: w.name, about: w.about, state: state !== 'built' || w.when === '' ? state : stateOf(w.when) }));
    if (state === 'built') for (const w of ways) if (w.state === 'to build') say('to build', where, `the way "${w.name}" is not in the game`);
    return { id, title: p.title || id, act: p.act, about: p.about, after: [...p.after], state, optional: p.optional, needed, missing, ways };
  });

  // --- Secrets
  const secrets = plan.ids(SecretKind).map((id): Plan['secrets'][number] => {
    const s = plan.get(SecretKind, id), where = `secret "${id}"`, state = stateOf(s.knownWhen);
    const clues = s.clues.map((c) => ({ at: c.at, about: c.about, built: story.facts.has(factOf(c.at)), places: mapsOf(factOf(c.at)) }));
    for (const c of clues) if (!c.built) say('to build', where, `its clue at "${c.at}" is not in the game`);
    if (new Set(s.clues.map((c) => c.at)).size !== s.clues.length) say('mistake', where, 'two of its clues are in the same place');
    if (s.needed && clues.length < CLUES) say('mistake', where, `the game needs it, and it has ${clues.length} clue${clues.length === 1 ? '' : 's'}. Plan at least ${CLUES}`);
    if (state === 'idea') say('to build', where, 'nothing says when the party knows it: give it a known-when');
    if (state === 'to build') say('to build', where, `nothing in the game makes "${s.knownWhen}" so`);
    const after = state === 'built' ? withoutEach(content, s.knownWhen) : [];
    const opens = Math.max(0, ...after.map((w) => [...story.facts].filter((f) => /^(node|scene|battle|thing|ending):/.test(f) && !w.facts.has(f)).length));
    if (after.length > 0 && opens === 0) say('mistake', where, 'knowing it changes nothing in the game');
    return { id, truth: s.truth, act: s.act, about: s.about, needed: s.needed, state, opens, clues };
  });

  // --- People
  const planned = plan.ids(PersonKind), words = content.ids(WordKind);
  const speakers = content.ids(CharacterKind).filter((c) => story.seenOn.has(`who:${c}`) && !content.ids(BattleKind).some((b) => content.get(BattleKind, b).foes.some((f) => f.character === c)));
  const people = [...planned, ...speakers.filter((c) => !planned.includes(c))].map((id): Plan['people'][number] => {
    const inPlan = planned.includes(id), p = inPlan ? plan.get(PersonKind, id) : undefined, where = `person "${id}"`, built = content.has(CharacterKind, id);
    const speaksIn = new Set([...(story.seenOn.get(`who:${id}`) ?? [])].map(actOf));
    if (!built) say('to build', where, 'there is no character with this id');
    else for (const a of p?.acts ?? []) if (!speaksIn.has(a)) say('to build', where, `they say nothing in act "${a}"`);
    if (!inPlan && planned.length > 0) say('note', `character "${id}"`, 'they speak, and the plan does not mention them');
    // Everything the people of this name can be asked, in any of their conversations.
    const asked = content.ids(TalkKind).map((t) => content.get(TalkKind, t)).filter((t) => t.who === id && t.nodes.some((n) => n.ask));
    return { id, name: built ? content.get(CharacterKind, id).name : id, wants: p?.wants ?? '', hides: p?.hides ?? '', voice: p?.voice ?? '', about: p?.about ?? '', built, planned: inPlan,
      acts: acts.map((a) => ({ id: a, planned: p?.acts.includes(a) ?? false, speaks: speaksIn.has(a) })),
      silentOn: asked.length === 0 ? [] : words.filter((w) => !asked.some((t) => t.topics.some((x) => x.word === w))) };
  });

  // --- Places
  const doors = (id: string): string[] => {
    const m = content.get(MapKind, id), goes = (steps: readonly Step[], seen: Set<string>): string[] => steps.flatMap((s) => {
      if (s.verb === 'go') return [s.a];
      if (s.verb !== 'scene' || seen.has(s.a)) return [];
      seen.add(s.a);
      return goes(content.get(SceneKind, s.a).steps, seen);
    });
    return [...new Set(m.things.flatMap((x) => [x.to, ...goes(x.steps, new Set())]).filter((x) => x !== '' && x !== id))];
  };
  const places = [...placed, ...maps.filter((m) => !placed.includes(m))].map((id): Plan['places'][number] => {
    const inPlan = placed.includes(id), p = inPlan ? plan.get(PlaceKind, id) : undefined, built = maps.includes(id), where = `place "${id}"`, leads = built ? doors(id) : [], want = p?.leads ?? [];
    if (!built) say('to build', where, 'there is no map with this id');
    if (!inPlan && placed.length > 0) say('note', `map "${id}"`, 'the plan does not mention it');
    if (built) for (const to of want) if (!leads.includes(to)) say('to build', where, `nothing here leads to "${to}"`);
    if (inPlan && want.length > 0) for (const to of leads) if (!want.includes(to)) say('note', where, `it leads to "${to}", and the plan does not say so`);
    for (const to of want) if (!placed.includes(to)) say('mistake', where, `it leads to "${to}", and the plan has no such place`);
    const own = [...all].filter(([fact]) => fact.startsWith(`thing:${id}/`) || mapsOf(fact).includes(id));
    return { id, name: built ? content.get(MapKind, id).name : p?.name || id, act: p?.act ?? '', about: p?.about ?? '', built, planned: inPlan,
      leads: [...new Set([...want, ...leads])].map((to) => ({ to, planned: want.includes(to), built: leads.includes(to) })),
      words: own.reduce((n, [, w]) => n + w, 0), people: built ? speakers.filter((c) => content.get(MapKind, id).things.some((x) => x.talk !== '' && content.get(TalkKind, x.talk).who === c)) : [],
      secrets: secrets.reduce((n, s) => n + s.clues.filter((c) => c.places.includes(id)).length, 0) };
  });

  // --- Battles
  const fought = plan.ids(FightKind);
  const battles = [...fought, ...content.ids(BattleKind).filter((b) => !fought.includes(b))].map((id): Plan['battles'][number] => {
    const inPlan = fought.includes(id), p = inPlan ? plan.get(FightKind, id) : undefined, built = content.has(BattleKind, id), where = `battle "${id}"`, is = built ? madeOf(content, id) : [];
    if (!built) say('to build', where, 'there is no battle with this id');
    else for (const part of p?.uses ?? []) if (!is.includes(part)) say('to build', where, `it has no "${part}" yet`);
    if (inPlan && p!.about === '') say('to build', where, 'nothing says what makes it different: give it an about');
    if (!inPlan && fought.length > 0) say('note', where, 'the plan does not mention it');
    if (inPlan && built && story.facts.has(`battle:${id}`) && endings.some((e) => story.facts.has(e))) {
      const without = possible(content, [`won:${id}`]), needed = !endings.some((e) => without.facts.has(e));
      if (needed === p!.optional) say('mistake', where, needed ? 'the plan says optional=#true, and no ending can be reached without winning it' : 'the game can be finished without it. Change the game, or give it optional=#true');
    }
    return { id, name: built ? content.get(BattleKind, id).name : id, act: p?.act ?? firstAct(`battle:${id}`) ?? '', about: p?.about ?? '', teaches: p?.teaches ?? '', optional: p?.optional ?? false, built, planned: inPlan, uses: [...(p?.uses ?? [])], is };
  });
  // Two in a row that come to the same thing are one battle too many.
  for (const a of acts) { const own = battles.filter((b) => b.planned && b.act === a && b.teaches !== ''); for (const [i, b] of own.entries()) if (own.slice(0, i).some((x) => x.teaches === b.teaches)) say('mistake', `battle "${b.id}"`, `another battle of act "${a}" teaches the same`); }

  // --- Choices
  const choices = plan.ids(ChoiceKind).map((id): Plan['choices'][number] => {
    const c = plan.get(ChoiceKind, id), where = `choice "${id}"`;
    if (c.options.length < 2) say('mistake', where, 'it has one option, so it is no choice');
    if (c.options.every((o) => o.laters.length === 0)) say('to build', where, 'nothing comes of it: give an option a `later`');
    const options = c.options.map((o) => {
      const state = stateOf(o.when), worlds = state === 'built' ? withoutEach(content, o.when) : [];
      if (state === 'to build') say('to build', where, `nothing in the game makes the option "${o.name}" so`);
      const laters = o.laters.map((l) => {
        const fact = factOf(l.at), built = story.facts.has(fact);
        if (!built) say('to build', where, `what comes of "${o.name}", at "${l.at}", is not in the game`);
        else if (worlds.length > 0 && worlds.every((w) => w.facts.has(fact))) say('mistake', where, `"${l.at}" can come without "${o.name}"`);
        return { at: l.at, about: l.about, built };
      });
      return { name: o.name, about: o.about, state, laters };
    });
    return { id, title: c.title || id, act: c.act, about: c.about, options };
  });

  // --- Sizes
  const sized = acts.map((id): Plan['acts'][number] => {
    const a = plan.get(ActKind, id);
    return { id, title: a.title || id, about: a.about,
      words: { is: [...all].reduce((n, [fact, w]) => n + ((fact.startsWith('thing:') ? actOf(fact.slice(6).split('/')[0]!) : firstAct(fact)) === id ? w : 0), 0), plan: a.words },
      battles: { is: battles.filter((b) => b.built && b.act === id).length, plan: a.battles },
      places: { is: maps.filter((m) => actOf(m) === id).length, plan: a.places } };
  });
  return { acts: sized, plots, people, places, secrets, battles, choices, findings };
}

/** The plan as lines of text. */
export function tell(p: Plan): string[] {
  const out: string[] = [], size = (s: Sized, what: string): string => `${s.is}${s.plan > 0 ? ` of ${s.plan}` : ''} ${what}`, mark = { built: '[x]', 'to build': '[ ]', idea: '[?]' };
  const built = p.plots.filter((x) => x.state === 'built').length;
  out.push(`${built} of ${p.plots.length} plot points built. ${p.people.filter((x) => x.built && x.planned).length} of ${p.people.filter((x) => x.planned).length} people. ${p.places.filter((x) => x.built && x.planned).length} of ${p.places.filter((x) => x.planned).length} places. ${p.secrets.filter((x) => x.state === 'built').length} of ${p.secrets.length} secrets.`);
  const loose = [...p.plots, ...p.secrets, ...p.battles.filter((x) => x.planned), ...p.choices].some((x) => x.act === '') ? [{ id: '', heading: 'In no act yet' }] : [];
  for (const a of [...p.acts.map((x) => ({ id: x.id, heading: `${x.title}: ${size(x.words, 'words')}, ${size(x.battles, 'battles')}, ${size(x.places, 'places')}` })), ...loose]) {
    out.push('', a.heading);
    for (const x of p.plots.filter((y) => y.act === a.id)) out.push(`  ${mark[x.state]} ${x.title}${x.optional ? ' (optional)' : ''}`, ...x.ways.map((w) => `        ${mark[w.state]} ${w.name}`));
    for (const x of p.secrets.filter((y) => y.act === a.id)) out.push(`  ${mark[x.state]} Secret: ${x.id}, ${x.clues.filter((c) => c.built).length} of ${x.clues.length} clues, opens ${x.opens}`);
    for (const x of p.battles.filter((y) => y.act === a.id && y.planned)) out.push(`  ${mark[x.built ? 'built' : 'to build']} Battle: ${x.name}${x.optional ? ' (optional)' : ''}${x.teaches === '' ? '' : `. Teaches: ${x.teaches}`}`);
    for (const x of p.choices.filter((y) => y.act === a.id)) out.push(`  Choice: ${x.title}`, ...x.options.map((o) => `        ${mark[o.state]} ${o.name}, ${o.laters.filter((l) => l.built).length} of ${o.laters.length} consequences`));
  }
  for (const [level, title] of [['mistake', 'Does not fit the plan'], ['to build', 'Still to build'], ['note', 'Not in the plan']] as const) {
    const some = p.findings.filter((f) => f.level === level);
    if (some.length > 0) out.push('', `${title}:`, ...some.map((f) => `  ${f.where}: ${f.message}`));
  }
  return out;
}

if (process.argv[1]?.endsWith('plan.ts')) {
  const id = process.argv[2] ?? GAME;
  try {
    const plan = loadPlan(id);
    if (plan === undefined) { console.log(`There is no plan for ${id} yet. Write one in plans/${id}/plan.kdl: docs/PLANNING-A-GAME.md shows how.`); process.exit(1); }
    const found = readPlan(loadGame(id), plan);
    console.log(tell(found).join('\n'));
    process.exitCode = found.findings.some((f) => f.level === 'mistake') ? 1 : 0;
  } catch (e) { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; }
}
