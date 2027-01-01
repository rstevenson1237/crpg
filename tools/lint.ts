// Finds the mistakes a schema cannot see: a script that names a flag nobody sets, a line nobody can reach, a chest
// walled into a corner. `npm run lint:game` runs it, and so does `npm test`.

import { existsSync } from 'node:fs';
import { type Content } from 'display-engine/content';
import { CueKind, MusicKind } from 'display-engine/audio';
import { AbilityKind, BattleKind, CampaignKind, CharacterKind, ClassKind, EndingKind, ItemKind, LookKind, MapKind, MentorKind, PropKind, QuestKind, SceneKind, ShopKind, STATS, FactionKind,
  StyleKind, TalkKind, TextureKind, TileKind, VERBS, WeatherKind, WordKind, type ArgKind, type Step } from '../src/sim/kinds.ts';
import { changedGrid, DIRS, gridOf, type Change, type Point } from '../src/sim/map.ts';
import { allSteps, summonedBy } from '../src/sim/fight.ts';
import { minutesOf, PARTS } from '../src/sim/clock.ts';
import { CONDITION_PREFIXES } from '../src/sim/story.ts';
import { Palette } from '../src/art/pix.ts';

export interface Finding { level: 'error' | 'warning'; where: string; message: string }

export function lint(content: Content): Finding[] {
  const out: Finding[] = [];
  const error = (where: string, message: string): void => { out.push({ level: 'error', where, message }); };
  const warn = (where: string, message: string): void => { out.push({ level: 'warning', where, message }); };
  const near = (id: string, all: readonly string[]): string => {
    const best = all.map((x) => ({ x, d: edits(id, x) })).sort((a, b) => a.d - b.d)[0];
    return best !== undefined && best.d <= Math.max(2, id.length / 3) ? ` Did you mean "${best.x}"?` : '';
  };
  const need = (where: string, what: string, id: string, all: readonly string[]): void => { if (!all.includes(id)) error(where, `there is no ${what} called "${id}".${near(id, all)}`); };

  const campaigns = content.ids(CampaignKind);
  if (campaigns.length !== 1) { error('campaign', `a game has one campaign record, and this has ${campaigns.length}`); return out; }
  const campaign = content.get(CampaignKind, campaigns[0]!);
  const maps = content.ids(MapKind), ids = {
    item: content.ids(ItemKind), word: content.ids(WordKind), quest: content.ids(QuestKind), character: content.ids(CharacterKind), battle: content.ids(BattleKind),
    map: maps, talk: content.ids(TalkKind), scene: content.ids(SceneKind), cue: content.ids(CueKind), music: content.ids(MusicKind),
    ability: content.ids(AbilityKind), ending: content.ids(EndingKind), shop: content.ids(ShopKind), mentor: content.ids(MentorKind), faction: content.ids(FactionKind), tile: content.ids(TileKind), foe: content.ids(BattleKind).flatMap((b) => content.get(BattleKind, b).foes.map((f) => f.id)),
  };
  const spotsOf = (map: string): string[] => [...gridOf(content, map).spots.keys()];
  const allSpots = maps.flatMap(spotsOf), allThings = maps.flatMap((m) => content.get(MapKind, m).things.map((x) => x.id));

  const taught = new Set<string>(), joiners = new Set(campaign.party), usedShops = new Set<string>(), usedMentors = new Set<string>();
  const set = new Set<string>(['camped']), read = new Map<string, string>(), usedScenes = new Set<string>([campaign.opening]), usedTalks = new Set<string>(), usedBattles = new Set<string>(), usedMaps = new Set<string>([campaign.startMap]);
  const condition = (where: string, when: string): void => {
    for (const raw of when.split(/[\s|]+/).filter((x) => x !== '')) {
      const part = raw.replace(/^!/, ''), m = /^(.*?)(>=|<|=)(.+)$/.exec(part), name = m?.[1] ?? part, colon = name.indexOf(':'), kind = name.slice(0, Math.max(0, colon)), id = name.slice(colon + 1);
      if ((name === 'gold' || name === 'turn') && m !== null) continue;
      if (((name === 'hour' || name === 'day') && m !== null) || kind === 'time') {
        if (!campaign.clock) error(where, `"${part}" needs clock=#true on the campaign`);
        if (kind === 'time') need(`${where}, when="${when}"`, 'part of the day', id, PARTS);
        continue;
      }
      if (kind === 'weather') { need(`${where}, when="${when}"`, 'weather', id, content.ids(WeatherKind)); continue; }
      if ((CONDITION_PREFIXES as readonly string[]).includes(kind)) {
        const all = kind === 'hp' ? ids.foe : kind === 'standing' ? ids.faction : kind === 'word' ? ids.word : kind === 'item' ? ids.item : kind === 'quest' ? ids.quest : kind === 'class' ? content.ids(ClassKind) : kind === 'knows' ? ids.ability : ids.character;
        need(`${where}, when="${when}"`, kind === 'hp' ? 'foe' : kind === 'party' || kind === 'bond' ? 'character' : kind === 'knows' ? 'ability' : kind, id, all);
        if (kind === 'quest' && m !== null && ids.quest.includes(id)) need(`${where}, when="${when}"`, `stage of quest "${id}"`, m[3]!, content.get(QuestKind, id).stages.map((s) => s.id));
      } else if (kind === 'won' || kind === 'lost') need(where, 'battle', id, ids.battle);
      else if (kind === 'met') need(where, 'talk', id, ids.talk);
      else if (kind === 'been') need(where, 'map', id, maps);
      else if (kind === 'done' || kind === 'found' || kind === 'open') { const [map = '', thing = ''] = id.split('/'); if (!maps.includes(map) || !content.get(MapKind, map).things.some((x) => x.id === thing.split('#')[0])) error(where, `no map has a thing at "${id}"`); }
      else if (kind === 'taught') { const [mentor = '', lesson = ''] = id.split('/'); need(where, 'mentor', mentor, ids.mentor); if (ids.mentor.includes(mentor)) need(where, `lesson of mentor "${mentor}"`, lesson, content.get(MentorKind, mentor).lessons.map((l) => l.id)); }
      else if (kind === 'asked') { const [talk = '', word = ''] = id.split('/'); need(where, 'talk', talk, ids.talk); need(where, 'word', word, ids.word); }
      else if (kind !== 'spoke') read.set(part, where);
    }
  };
  const words = (where: string, text: string): void => {
    for (const m of text.matchAll(/\[([^\]|]+)(?:\|[^\]]*)?\]/g)) { need(where, 'word', m[1]!, ids.word); taught.add(m[1]!); }
    if (/\[[^\]]*$/.test(text)) error(where, `a "[" is never closed: "${text}"`);
  };
  const arg = (where: string, kind: ArgKind, value: string, step: Step, map: string): void => {
    if (kind === '') { if (value !== '') warn(where, `"${step.verb}" takes no "${value}" there`); return; }
    if (value === '' && !(step.verb === 'say' && kind === 'who')) { error(where, `"${step.verb}" needs a ${kind === 'who' ? 'character' : kind}`); return; }
    switch (kind) {
      case 'text': words(where, value); break;
      case 'flag': set.add(value); break;
      case 'who': if (value !== '' && value !== 'party' && !ids.character.includes(value) && !(step.verb !== 'say' && (map === '' ? allThings : content.get(MapKind, map).things.map((x) => x.id)).includes(value))) error(where, `"${value}" is neither a character nor a thing here.${near(value, [...ids.character, ...allThings])}`); break;
      case 'harmed':
        if (value === 'party' || ids.character.includes(value)) break;
        // A foe has a name only inside its battle.
        if (where.startsWith('battle ')) { const b = content.get(BattleKind, where.split('"')[1]!); if (value !== 'foes') need(where, 'foe in this battle', value, b.foes.map((f) => f.id)); } else error(where, `"${value}" is not in the party. Only a battle's own beats and pleas can hurt a foe`);
        break;
      case 'stage': if (ids.quest.includes(step.a)) need(where, `stage of quest "${step.a}"`, value, content.get(QuestKind, step.a).stages.map((s) => s.id)); break;
      case 'spot': need(where, 'spot', value, step.verb === 'go' && maps.includes(step.a) ? spotsOf(step.a) : map === '' ? allSpots : spotsOf(map)); break;
      case 'clock':
        if (minutesOf(value) === undefined) error(where, `"${value}" is not a time. Write it like "07:00"`);
        if (!campaign.clock) error(where, `"${step.verb}" needs clock=#true on the campaign`);
        break;
      case 'weather': need(where, 'weather', value, content.ids(WeatherKind)); break;
      case 'facing': need(where, 'facing', value, Object.keys(DIRS)); break;
      case 'stat': need(where, 'stat', value, STATS); break;
      default:
        need(where, kind, value, ids[kind]);
        if (step.verb === 'learn') taught.add(value); if (step.verb === 'join') joiners.add(value); if (kind === 'shop') usedShops.add(value); if (kind === 'mentor') usedMentors.add(value);
        if (kind === 'scene') usedScenes.add(value); if (kind === 'talk') usedTalks.add(value); if (kind === 'battle') usedBattles.add(value); if (kind === 'map') usedMaps.add(value);
    }
  };
  const steps = (where: string, list: readonly Step[], map = ''): void => list.forEach((s, i) => {
    const at = `${where}, step ${i + 1}`, v = VERBS[s.verb];
    if (v === undefined) { error(at, `"${s.verb}" is not a verb.${near(s.verb, Object.keys(VERBS))}`); return; }
    arg(at, v.a, s.a, s, map); arg(at, v.b, s.b, s, map); condition(at, s.when);
  });

  for (const id of content.ids(MapKind)) { const { hour } = content.get(MapKind, id); if (hour !== '' && minutesOf(hour) === undefined) error(`map ${id}`, `hour="${hour}" is not a time. Write it like "22:00"`); }
  if (campaign.clock && minutesOf(campaign.starts) === undefined) error('campaign', `starts="${campaign.starts}" is not a time. Write it like "08:00"`);
  need('campaign', 'spot', campaign.startSpot, spotsOf(campaign.startMap));
  if (campaign.party.length === 0) error('campaign', 'the party is empty');
  if (content.ids(StyleKind).length === 0) error('style', 'a game needs at least one style');
  if (ids.ending.length === 0) warn('ending', 'this game has no ending');

  for (const id of ids.scene) steps(`scene "${id}"`, content.get(SceneKind, id).steps);
  for (const id of ids.ending) content.get(EndingKind, id).pages.forEach((p, i) => { condition(`ending "${id}", page ${i + 1}`, p.when); words(`ending "${id}"`, p.text); });
  for (const id of ids.word) for (const other of ids.word) if (other > id) {
    const names = (w: string): string[] => [w, content.get(WordKind, w).name, ...content.get(WordKind, w).also].map((x) => x.toLowerCase().replace(/^the /, ''));
    const both = names(id).find((n) => names(other).includes(n));
    if (both !== undefined) error(`word "${id}"`, `"${both}" also means "${other}", so a player who types it gets only one of them`);
  }

  for (const id of maps) {
    const m = content.get(MapKind, id), g = gridOf(content, id), where = `map "${id}"`;
    if (m.arrive !== '') usedScenes.add(m.arrive);
    const known = new Set([...m.keys.map((k) => k.char), ...m.spots.map((s) => s.char), ' ']);
    m.rows.forEach((r, y) => {
      if (r.line.length !== g.width) warn(where, `row ${y + 1} is ${r.line.length} characters and the longest is ${g.width}`);
      for (const c of new Set(r.line)) if (!known.has(c)) error(where, `row ${y + 1} uses "${c}", which has no key and no spot`);
    });
    const seen = new Set<string>();
    for (const c of [...m.keys, ...m.spots].map((k) => k.char)) { if (c.length !== 1) error(where, `"${c}" must be one character`); if (seen.has(c)) error(where, `"${c}" is given twice`); seen.add(c); }
    for (const t of m.things) {
      const at = `${where}, thing "${t.id}"`;
      if (!g.spots.has(t.at || t.id)) { error(at, `there is no spot called "${t.at || t.id}" in this map.${near(t.at || t.id, spotsOf(id))}`); continue; }
      condition(at, t.when); steps(at, t.steps, id);
      condition(at, t.notice); condition(at, t.disarm); condition(at, t.lock); words(at, t.locked);
      if (t.disarmed !== '') usedScenes.add(t.disarmed); if (t.force !== '') usedScenes.add(t.force);
      if (t.trap && !t.step) error(at, 'a trap needs step=#true');
      if (t.trap && t.steps.length === 0) error(at, 'a trap needs do lines, for what it does');
      if (!t.trap && (t.disarm !== '' || t.disarmed !== '')) warn(at, 'only a thing with trap=#true can be disarmed');
      if (!t.hidden && t.notice !== '') warn(at, 'it has a notice, and it is not hidden=#true');
      if (t.lock === '' && (t.locked !== '' || t.force !== '')) warn(at, 'it has no lock, so nothing is locked or forced');
      t.stays.forEach((s) => { condition(at, s.when); need(at, 'spot', s.spot, spotsOf(id)); });
      if (t.talk !== '') usedTalks.add(t.talk);
      if (t.to !== '') { usedMaps.add(t.to); need(at, `spot of map "${t.to}"`, t.spot, spotsOf(t.to)); }
      if (t.look === '' && t.prop === '' && !t.step) warn(at, 'it has no look and no prop, so nobody will see it');
    }
    m.climate.forEach((c) => condition(`${where}, climate "${c.weather}"`, c.when));
    if (m.climate.length > 0 && !campaign.clock) warn(where, 'it has a climate, and weather only changes in a game with clock=#true');
    m.wilds.forEach((w) => {
      usedBattles.add(w.battle); condition(`${where}, wild "${w.battle}"`, w.when);
      if (!g.tiles.includes(w.tile)) warn(where, `wild "${w.battle}" waits on "${w.tile}", and this map has none`);
    });
    if (!m.arena) reachable(content, id, warn);
    else if ((g.spots.get('party')?.length ?? 0) < campaign.partyMax) error(where, `a battle map needs ${campaign.partyMax} "party" tiles`);
  }

  for (const id of ids.talk) {
    const k = content.get(TalkKind, id), nodes = k.nodes.map((n) => n.id), where = `talk "${id}"`, went = new Set<string>();
    const goes = (at: string, to: string): void => { if (to !== '' && to !== 'end') { need(at, 'node in this talk', to, nodes); went.add(to); } };
    if (k.opens.length === 0 && nodes[0] !== undefined) went.add(nodes[0]);
    k.opens.forEach((o) => { goes(where, o.node); condition(where, o.when); });
    if (k.opens.length > 0 && k.opens.at(-1)!.when !== '') warn(where, 'the last `open` has a condition, so there may be nothing to say');
    k.topics.forEach((x) => { goes(where, x.node); condition(where, x.when); });
    if (new Set(nodes).size !== nodes.length) error(where, 'two nodes have the same name');
    if (campaign.unknown === '' && (k.nodes.some((n) => n.ask) && k.unknown === '')) warn(where, 'it can be asked about words and has no `unknown` answer');
    if (k.topics.length > 0 && !k.nodes.some((n) => n.ask)) error(where, 'it has topics, and no node with ask=#true to ask from');
    for (const n of k.nodes) {
      const at = `${where}, node "${n.id}"`;
      n.says.forEach((s) => { words(at, s.text); condition(at, s.when); if (s.who !== '') need(at, 'character', s.who, ids.character); });
      steps(at, n.steps); goes(at, n.to);
      n.choices.forEach((c) => { goes(at, c.to); condition(at, c.when); steps(`${at}, choice "${c.text}"`, c.steps); });
      if (n.choices.length > 0 && !n.ask && n.choices.every((c) => c.when !== '') && n.to === '') warn(at, 'every choice has a condition, so the conversation may close here');
    }
    for (const n of nodes) if (!went.has(n)) warn(`${where}, node "${n}"`, 'nothing leads here');
  }

  // A word somebody could answer, and nobody ever says.
  const answered = new Map<string, string>();
  for (const id of ids.talk) {
    const k = content.get(TalkKind, id);
    for (const x of k.topics) answered.set(x.word, id);
    if (!k.nodes.some((n) => n.ask)) continue;
    for (const n of k.nodes) for (const s of n.says) if (s.who === '' || s.who === k.who) for (const m of s.text.matchAll(/\[([^\]|]+)/g)) if (ids.word.includes(m[1]!) && !k.topics.some((x) => x.word === m[1])) warn(`talk "${id}", node "${n.id}"`, `it teaches "${m[1]}", and then has nothing to say about it. Give it a topic`);
  }
  for (const id of ids.word) {
    if (!taught.has(id)) warn(`word "${id}"`, `nothing teaches it: put [${id}] in a line, or do "learn"${answered.has(id) ? `. Talk "${answered.get(id)}" has an answer nobody will think to ask for` : ''}`);
    else if (!answered.has(id) && !ids.battle.some((b) => content.get(BattleKind, b).pleas.some((p) => p.word === id))) warn(`word "${id}"`, 'nobody has anything to say about it');
  }
  for (const id of ids.character) { const k = content.get(CharacterKind, id).talk; if (k !== null) usedTalks.add(k); }
  if (!campaign.bench && joiners.size > campaign.partyMax) warn('campaign', `${joiners.size} people can join and party-max is ${campaign.partyMax}, so some will wait at the back. Write bench=#true if that is meant`);
  for (const id of ids.faction) {
    const f = content.get(FactionKind, id), where = `faction "${id}"`;
    if (f.starts < 0 || f.starts > 100 || f.ranks.some((r) => r.at < 0 || r.at > 100)) error(where, 'standing goes from 0 to 100');
    if (f.ranks.length > 0 && !f.ranks.some((r) => r.at === 0)) warn(where, 'no rank begins at 0, so a low standing has no name');
    if (f.rivals.some((r) => r.faction === id)) error(where, 'it is its own rival');
  }
  for (const id of ids.shop) {
    const s = content.get(ShopKind, id), where = `shop "${id}"`;
    if (!usedShops.has(id)) warn(where, 'nothing opens it: do "shop"');
    for (const x of s.sells) { condition(where, x.when); if (x.price === 0 && content.get(ItemKind, x.item).price === 0) error(where, `"${x.item}" has no price here or on the item`); }
  }
  for (const id of ids.mentor) {
    const m = content.get(MentorKind, id), where = `mentor "${id}"`, names = m.lessons.map((l) => l.id);
    if (!usedMentors.has(id)) warn(where, 'nothing opens the lessons: do "train"');
    if (names.length === 0) error(where, 'there are no lessons');
    if (new Set(names).size !== names.length) error(where, 'two lessons have the same name');
    for (const l of m.lessons) {
      const at = `${where}, lesson "${l.id}"`;
      condition(at, l.when); steps(at, l.steps);
      if (l.ability === null && STATS.every((k) => l.stats[k] === 0)) error(at, 'it teaches nothing: give it an ability or stats');
      if (l.why !== '' && l.when === '') warn(at, 'it has a why, and no when to explain');
      if (l.minutes > 0 && !campaign.clock) warn(at, 'it takes minutes, and time only passes in a game with clock=#true');
    }
  }
  for (const id of ids.ability) {
    const a = content.get(AbilityKind, id), at = `ability "${id}"`, uses = a.practice.map((p) => p.uses);
    if (a.time < 1 || a.build < 0) error(at, 'time is at least 1 segment, and build at least 0');
    if (a.charge > 0 && (a.kind !== 'strike' || a.minRange < 2 || a.shape !== 'blast' || a.area > 0 || a.build > 0)) error(at, 'a charge is a strike with min-range=2 or more, on one target, that does not build up');
    if (a.shape === 'arc' && a.range !== 1) error(at, 'an arc is at arm\'s length: range is 1');
    if (a.build > 0 && a.partner !== null) error(at, 'a duet cannot build up: the partner could be gone before it lands');
    if (uses.some((n) => n < 1)) error(at, 'practice counts from 1 use');
    if (new Set(uses).size !== uses.length) error(at, 'two practice lines have the same number of uses');
  }
  for (const id of ids.character) { const n = content.get(CharacterKind, id).poise; if (n < 1 || n > 6) error(`character "${id}"`, 'poise is 1 to 6'); }
  for (const id of ids.item) {
    const it = content.get(ItemKind, id), at = `item "${id}"`, learns = it.teaches.length > 0 || STATS.some((k) => it.grows[k] !== 0);
    if (it.grants.length > 0 && (it.kind === 'use' || it.kind === 'key')) error(at, 'grants is for something worn. For something used, write teaches');
    if (learns && it.kind === 'key') error(at, 'a key item is never used or worn, so it teaches nobody');
    if (!learns && it.classes.length > 0) warn(at, 'classes says who learns from it, and it teaches nothing');
  }

  for (const id of ids.battle) {
    const b = content.get(BattleKind, id), where = `battle "${id}"`, spots = spotsOf(b.map);
    if (b.before !== '') usedScenes.add(b.before); if (b.win !== '') usedScenes.add(b.win); if (b.lose !== '') usedScenes.add(b.lose);
    b.beats.forEach((x, i) => { if (x.when === '') error(where, `beat ${i + 1} needs a when`); condition(where, x.when); steps(`${where}, beat ${i + 1}`, x.steps, b.map);
      if (x.after < 0) error(where, `beat ${i + 1}: after is 0 turns or more`);
      if (x.warn !== '' && x.after === 0) warn(where, `beat ${i + 1} has a warn and no after, so nobody sees it`);
      if (x.warn === '' && x.after > 0) warn(where, `beat ${i + 1} happens later and has no warn, so the player cannot tell what the marks mean`); });
    if (b.foes.length === 0) error(where, 'it has no foes');
    if (b.foes.every((f) => f.when !== '')) error(where, 'every foe has a condition, so there may be nobody to fight');
    b.foes.forEach((f) => { need(where, `spot of map "${b.map}"`, f.at, spots); condition(where, f.when); if (content.get(CharacterKind, f.character).stats.hp <= 0 && content.get(CharacterKind, f.character).class === null) error(where, `"${f.character}" has no health`); });
    for (const l of b.loot) condition(`${where}, loot "${l.item}"`, l.when);
    const summoned = new Set([...b.beats, ...b.pleas].flatMap((x) => summonedBy(content, x.steps)));
    for (const f of b.foes) if (f.later && !summoned.has(f.id)) error(where, `"${f.id}" waits with later=#true, and no beat or plea does "summon" "${f.id}"${f.id === b.target ? ', so the battle can never be won' : ''}`);
    for (const f of b.foes) if (f.rises && (!f.later || f.id === b.target)) error(where, `"${f.id}" rises, so it needs later=#true, and it cannot be the target: somebody may stand on its spot`);
    footing(content, id, (m) => error(where, m));
    const twice = b.foes.map((f) => f.at).find((s, i, all) => all.indexOf(s) !== i);
    if (twice !== undefined) error(where, `two foes start on "${twice}"`);
    if (b.target !== '') need(where, 'foe in this battle', b.target, b.foes.map((f) => f.id));
    b.pleas.forEach((p) => { if (p.foe !== '') need(where, 'foe in this battle', p.foe, b.foes.map((f) => f.id)); condition(where, p.when); steps(`${where}, plea "${p.word}"`, p.steps); });
  }

  // Colours, in every style.
  for (const style of content.ids(StyleKind)) {
    const pal = new Palette(content.get(StyleKind, style)), missing = new Set<string>();
    const color = (c: string): void => { if (c !== '' && !pal.has(c)) missing.add(c); };
    for (const id of content.ids(TextureKind)) { const x = content.get(TextureKind, id); color(x.color); color(x.accent); }
    for (const id of content.ids(PropKind)) { const x = content.get(PropKind, id); color(x.color); if (x.accent !== 'blank') color(x.accent); color(x.light); }
    for (const id of content.ids(LookKind)) { const x = content.get(LookKind, id); [x.skin, x.hair, x.eyes, x.color, x.accent, x.legs, x.hatColor, x.cape].forEach(color); }
    if (missing.size > 0) error(`style "${style}"`, `it has no colour called ${[...missing].map((c) => `"${c}"`).join(', ')}`);
  }
  for (const id of content.ids(TileKind)) if (content.get(TileKind, id).top === '') error(`tile "${id}"`, 'it needs a top texture');

  for (const [flag, where] of read) if (!set.has(flag)) error(where, `it waits for the flag "${flag}", and nothing sets it.${near(flag, [...set])}`);
  for (const flag of set) if (flag !== 'camped' && !read.has(flag) && !flag.includes(':')) warn('flags', `"${flag}" is set and never read`);
  for (const id of ids.scene) if (!usedScenes.has(id)) warn(`scene "${id}"`, 'nothing plays it');
  for (const id of ids.talk) if (!usedTalks.has(id)) warn(`talk "${id}"`, 'nobody has it');
  for (const id of ids.battle) if (!usedBattles.has(id)) warn(`battle "${id}"`, 'nothing starts it');
  for (const id of maps) if (!usedMaps.has(id) && !content.get(MapKind, id).arena) warn(`map "${id}"`, 'nothing leads to it');
  // Pictures brought in with art:intake.
  const file = (where: string, name: string): void => { if (name !== '' && !existsSync(new URL(`../public/assets/${name}`, import.meta.url))) error(where, `public/assets/${name} does not exist. Make it with npm run art:intake, or take the field out`); };
  for (const id of content.ids(LookKind)) { const l = content.get(LookKind, id); file(`look "${id}"`, l.sheet); file(`look "${id}"`, l.portrait); }
  for (const id of content.ids(PropKind)) file(`prop "${id}"`, content.get(PropKind, id).image);
  for (const id of content.ids(TextureKind)) file(`texture "${id}"`, content.get(TextureKind, id).image);
  return out;
}

/** Whether everybody could still get to each other once all the ground that can go is gone. */
function footing(content: Content, id: string, error: (message: string) => void): void {
  const b = content.get(BattleKind, id), base = gridOf(content, b.map), { spots } = base, changes: Change[] = [];
  const begin = ['party', ...b.foes.map((f) => f.at)].flatMap((s) => (s === 'party' ? spots.get(s) ?? [] : (spots.get(s) ?? []).slice(0, 1)));
  for (const p of begin) if (base.tile(p.x, p.y).becomes !== '') error(`somebody starts on ground that gives way, at ${p.x},${p.y} of map "${b.map}"`);
  for (let y = 0; y < base.height; y++) for (let x = 0; x < base.width; x++) { const { becomes } = base.tile(x, y); if (becomes !== '') changes.push({ x, y, tile: becomes }); }
  for (const s of allSteps(content, [...b.beats, ...b.pleas].flatMap((x) => x.steps))) if (s.verb === 'ground' && content.has(TileKind, s.b)) for (const p of spots.get(s.a) ?? []) changes.push({ ...p, tile: content.get(TileKind, s.b).becomes || s.b });
  if (changes.length === 0) return;
  const g = changedGrid(content, base, changes), left = begin.filter((p) => g.open(p.x, p.y)), seen = new Set<string>(), queue = left.slice(0, 1);
  for (let i = 0; i < queue.length; i++) { const p = queue[i]!; for (const d of Object.values(DIRS)) { const x = p.x + d.x, y = p.y + d.y; if (!seen.has(`${x},${y}`) && g.open(x, y) && Math.abs(g.ground(x, y) - g.ground(p.x, p.y)) <= 1) { seen.add(`${x},${y}`); queue.push({ x, y }); } } }
  const cut = left.find((p, i) => i > 0 && !seen.has(`${p.x},${p.y}`));
  if (cut !== undefined) error(`once the ground has given way, nobody can get from the party to ${cut.x},${cut.y} of map "${b.map}", and the battle may never end`);
}

/** Things on a map the party can never get to, with every door and gate taken as open. */
function reachable(content: Content, id: string, warn: (where: string, message: string) => void): void {
  const g = gridOf(content, id);
  // Start from wherever other maps drop the party.
  const starts = content.ids(MapKind).flatMap((m) => content.get(MapKind, m).things.filter((x) => x.to === id).map((x) => x.spot));
  const c = content.get(CampaignKind, content.ids(CampaignKind)[0]!);
  if (c.startMap === id) starts.push(c.startSpot);
  for (const s of content.ids(SceneKind)) for (const d of content.get(SceneKind, s).steps) if (d.verb === 'go' && d.a === id) starts.push(d.b);
  const seen = new Set<string>(), queue: Point[] = starts.flatMap((s) => g.spots.get(s)?.slice(0, 1) ?? []);
  for (const q of queue) seen.add(`${q.x},${q.y}`);
  for (let i = 0; i < queue.length; i++) for (const d of Object.values(DIRS)) {
    const p = queue[i]!, x = p.x + d.x, y = p.y + d.y;
    if (seen.has(`${x},${y}`) || !g.open(x, y) || Math.abs(g.ground(x, y) - g.ground(p.x, p.y)) > 1) continue;
    seen.add(`${x},${y}`); queue.push({ x, y });
  }
  for (const t of g.things) {
    if (t.def.talk === '' && t.def.steps.length === 0 && t.def.to === '') continue;
    const by = [{ x: 0, y: 0 }, ...Object.values(DIRS), ...Object.values(DIRS).map((d) => ({ x: d.x * 2, y: d.y * 2 }))];
    if (!(t.def.step ? by.slice(0, 1) : by).some((d) => seen.has(`${t.x + d.x},${t.y + d.y}`))) warn(`map "${id}", thing "${t.id}"`, 'the party can never reach it');
  }
}

function edits(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; }
  return row[b.length]!;
}
