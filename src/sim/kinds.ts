// Every record a campaign is written in. This file is the whole vocabulary of a game: if it is not here, a campaign
// cannot say it, and if it is here, no code change is needed to use it. docs/MAKING-A-GAME.md explains it with examples.

import { defineKind, t, type DataOf } from 'display-engine/core';

/**
 * One step of a script: `do "<verb>" "<a>" "<b>" n=1 when="..."`. Things, scenes, talk nodes and battles all hold lists
 * of these, so anything can cause anything. VERBS below says what `a`, `b` and `n` mean for each.
 */
const step = t.struct({
  verb: t.str(),
  a: t.str(),
  b: t.str(),
  n: t.num(1),
  when: t.str(),
}, { args: ['verb', 'a', 'b'] });
export type Step = DataOf<{ s: typeof step }>['s'];
const steps = () => t.list(step, { each: 'do' });

/** What a verb's arguments point at. `tools/lint.ts` checks them, so a mistyped id is an error and not a silence. */
export type ArgKind = 'text' | 'who' | 'flag' | 'item' | 'word' | 'quest' | 'stage' | 'character' | 'battle' | 'map'
| 'clock' | 'faction' | 'weather' | 'spot' | 'talk' | 'scene' | 'cue' | 'music' | 'ability' | 'stat' | 'facing' | 'ending' | 'shop' | 'mentor' | 'foe' | 'tile' | 'harmed' | '';

export const VERBS: Readonly<Record<string, { a: ArgKind; b: ArgKind; says: string }>> = {
  say: { a: 'who', b: 'text', says: 'A character speaks. Who is a character, or a thing on this map.' },
  narrate: { a: 'text', b: '', says: 'The narrator speaks.' },
  set: { a: 'flag', b: '', says: 'Sets a flag.' },
  clear: { a: 'flag', b: '', says: 'Clears a flag.' },
  give: { a: 'item', b: '', says: 'Adds n of an item to the bag.' },
  take: { a: 'item', b: '', says: 'Removes n of an item, from the bag first and then off whoever wears it.' },
  gold: { a: '', b: '', says: 'Adds n gold; n below 0 spends it.' },
  learn: { a: 'word', b: '', says: 'The party learns a word it can ask about.' },
  quest: { a: 'quest', b: 'stage', says: 'Moves a quest to a stage.' },
  join: { a: 'character', b: '', says: 'A character joins the party.' },
  leave: { a: 'character', b: '', says: 'A character leaves the party.' },
  bond: { a: 'character', b: '', says: "Raises a companion's bond by n." },
  standing: { a: 'faction', b: '', says: 'Raises what a faction thinks of the party by n; n below 0 lowers it. Its rivals move the other way.' },
  teach: { a: 'character', b: 'ability', says: 'A character learns an ability.' },
  grow: { a: 'character', b: 'stat', says: 'Raises a stat by n for good.' },
  heal: { a: '', b: '', says: 'The whole party recovers.' },
  battle: { a: 'battle', b: '', says: 'Starts a battle. The script goes on after it is won.' },
  go: { a: 'map', b: 'spot', says: 'Moves the party to a spot on a map.' },
  talk: { a: 'talk', b: '', says: 'Opens a conversation.' },
  scene: { a: 'scene', b: '', says: 'Runs a scene, then goes on.' },
  walk: { a: 'who', b: 'spot', says: 'A thing, or "party", walks to a spot.' },
  face: { a: 'who', b: 'facing', says: 'A thing, or "party", turns.' },
  wait: { a: '', b: '', says: 'Waits n seconds.' },
  fade: { a: '', b: '', says: 'Fades to black (n=1) or back (n=0).' },
  shake: { a: '', b: '', says: 'Shakes the view for n seconds.' },
  cue: { a: 'cue', b: '', says: 'Plays a sound.' },
  music: { a: 'music', b: '', says: 'Changes the music until the next map.' },
  time: { a: 'clock', b: '', says: 'Goes on to the next time the clock says this, such as "07:00".' },
  pass: { a: '', b: '', says: 'Lets n minutes pass.' },
  weather: { a: 'weather', b: '', says: 'Changes the weather for some hours.' },
  camp: { a: '', b: '', says: 'Recovers the party and marks a rest.' },
  hurt: { a: 'harmed', b: '', says: 'A party member, or "party", loses n health, but never the last of it. In a battle: a foe, or "foes", loses n health, and may fall.' },
  shop: { a: 'shop', b: '', says: 'Opens a shop. The script goes on when the party leaves it.' },
  train: { a: 'mentor', b: '', says: 'Opens the lessons somebody gives. The script goes on when the party leaves them.' },
  summon: { a: 'foe', b: '', says: 'In a battle: a foe marked later=#true arrives.' },
  ground: { a: 'spot', b: 'tile', says: 'In a battle: every tile of a spot turns into another kind, such as a hole. Whoever stands there is hurt and scrambles clear.' },
  ending: { a: 'ending', b: '', says: 'Ends the game with an ending.' },
};

export const ICONS = ['sword', 'dagger', 'staff', 'spear', 'mace', 'hammer', 'bow', 'shield', 'mail', 'coat', 'ring', 'charm', 'bell', 'potion', 'bowl', 'stone', 'gem', 'key', 'scroll', 'book', 'boot', 'speech', 'bag', 'glass', 'flame', 'heart', 'lantern', 'page'] as const;

export const STATS = ['hp', 'focus', 'might', 'wit', 'guard', 'speed', 'move', 'jump'] as const;
export type Stat = (typeof STATS)[number];
const stats = () => t.struct({
  hp: t.int(0), focus: t.int(0), might: t.int(0), wit: t.int(0), guard: t.int(0), speed: t.int(0), move: t.int(0),
  jump: t.int(0),
});

// --- The game -------------------------------------------------------------------------------------------------------

export const CampaignKind = defineKind('campaign', {
  title: t.str(), tagline: t.str(), startMap: t.ref('map'), startSpot: t.str('start'),
  party: t.list(t.ref('character')), partyMax: t.int(4),
  /** More people may join than can fight. The rest wait at the back, and the Party page brings them forward. */
  bench: t.bool(false), gold: t.int(0), opening: t.ref('scene'),
  /** The look the game starts in. The player may change it in Settings. */
  style: t.ref('style'),
  /** The picture behind the title screen. With none, the view drifts over the first map. */
  titleArt: t.oneOf('none', 'bell-tower'), titleParty: t.list(t.ref('look')),
  /** Said when a spoken word does nothing in battle, and when somebody has no answer of their own. */
  silence: t.str(), unknown: t.str(),
  /** Time passes as the party walks, from this hour of the first day. Without `clock`, it is always day. */
  clock: t.bool(false), starts: t.str('08:00'),
  bag: t.list(t.struct({ item: t.ref('item'), n: t.int(1) }, { args: ['item', 'n'] }), { each: 'carry' }),
});

export const EndingKind = defineKind('ending', {
  title: t.str(), pages: t.list(t.struct({ text: t.str(), when: t.str() }, { args: ['text'] }), { each: 'page' }),
});

// --- Places ---------------------------------------------------------------------------------------------------------

/** What the ground is painted with: a pattern in the painter, and colours by name from the style, or as #rrggbb. */
export const TextureKind = defineKind('texture', {
  pattern: t.oneOf('flat', 'grass', 'earth', 'cobble', 'brick', 'ashlar', 'planks', 'shingle', 'water', 'plaster', 'flag',
    'mud', 'carpet', 'timber', 'sand', 'cracked'),
  color: t.str('stone'), accent: t.str(), image: t.str(),
}, { args: ['pattern', 'color', 'accent'] });

export const TileKind = defineKind('tile', {
  top: t.ref('texture'), side: t.ref('texture'), height: t.int(0), walk: t.bool(true), cost: t.int(1),
  prop: t.ref('prop'), water: t.bool(false),
  /** In a battle, what it turns into once somebody has crossed it. Whoever stops on it, or is pushed onto it, falls. */
  becomes: t.ref('tile'),
  /** A hole. Whoever is pushed in climbs out hurt. */
  pit: t.bool(false),
});

export const PropKind = defineKind('prop', {
  shape: t.oneOf('tree', 'pine', 'bush', 'reeds', 'flowers', 'lamp', 'brazier', 'barrel', 'crate', 'sign', 'grave', 'well',
    'stocks', 'bell', 'chest', 'chest-open', 'lever', 'lever-down', 'door', 'door-open', 'statue', 'plinth', 'boat', 'altar', 'bed',
    'table', 'candles', 'bookcase', 'campfire', 'stall', 'fence', 'pillar', 'grate', 'rubble', 'mark', 'deadtree', 'counter',
    'pew', 'hearth', 'window', 'anvil',
    // For open country, drawn smaller than life: a mountain, a clump of firs, and the places a road leads to.
    'peak', 'grove', 'hamlet', 'citadel', 'shrine', 'none',
    'bonfire', 'nest', 'hoard', 'throne', 'banner', 'chains', 'goose'),
  color: t.str(), accent: t.str(), image: t.str(),
  light: t.str(), lightSize: t.num(4), solid: t.bool(true),
});

/**
 * A place, drawn in text. Each `row` is a line of characters, and the `key` says which tile each character is. A
 * `spot` character is a tile with a name, where a thing stands or a path leads. `lift` rows, if there are any, raise the
 * ground by one step for each unit.
 */
export const MapKind = defineKind('map', {
  name: t.str(), music: t.ref('music'), sky: t.str(), indoor: t.bool(false), arena: t.bool(false),
  /** Multiplies the light: the time of day, or the feel of the place. */
  mood: t.color('#ffffff'),
  keys: t.list(t.struct({ char: t.str(), tile: t.ref('tile') }, { args: ['char', 'tile'] }), { each: 'key' }),
  spots: t.list(t.struct({ char: t.str(), name: t.str(), on: t.ref('tile') }, { args: ['char', 'name', 'on'] }), { each: 'spot' }),
  rows: t.list(t.struct({ line: t.str() }, { args: ['line'] }), { each: 'row' }),
  lifts: t.list(t.struct({ line: t.str() }, { args: ['line'] }), { each: 'lift' }),
  /** The light never changes here: it is always as it would be at this time, such as "22:00", whatever the clock says. */
  hour: t.str(),
  /** Minutes that pass with each step, in a game with a clock. */
  minutes: t.int(1),
  /** The weather there may be here. A `weight` of 2 is twice as likely as 1. With none, the weather stays as it was. */
  climate: t.list(t.struct({ weather: t.ref('weather'), weight: t.num(1), when: t.str() }, { args: ['weather', 'weight'] }), { each: 'climate' }),
  /** Open country between places: the party walks as one figure, and a small map fills in as they go. */
  travel: t.bool(false),
  /** How many tiles away the party sees, for the small map. */
  sight: t.int(5),
  /** Battles that may start on a step onto a tile of this kind. `quiet` steps always pass between two of them. */
  wilds: t.list(t.struct({ tile: t.ref('tile'), battle: t.ref('battle'), chance: t.num(0.08), when: t.str() }, { args: ['tile', 'battle'] }), { each: 'wild' }),
  quiet: t.int(6),
  /** Runs each time the party arrives. */
  arrive: t.ref('scene'),
  things: t.list(t.struct({
    id: t.str(), at: t.str(), name: t.str(), look: t.ref('look'), prop: t.ref('prop'), facing: t.oneOf('down', 'up', 'left', 'right'),
    talk: t.ref('talk'), when: t.str(), once: t.bool(false), after: t.ref('prop'), step: t.bool(false), wander: t.bool(false),
    to: t.ref('map'), spot: t.str(), solid: t.bool(true),
    /** Not seen, and not in the way, until somebody searches beside it or the party comes near while `notice` holds. */
    hidden: t.bool(false), notice: t.str(),
    /** With `step`, a trap: its `do` lines are what it does. Whoever faces it once it is found makes it safe if `disarm` holds. */
    trap: t.bool(false), disarm: t.str(), disarmed: t.ref('scene'),
    /** Opens only when this holds, and stays open after. If not, `force` is the rough way in, or `locked` is said. */
    lock: t.str(), locked: t.str(), force: t.ref('scene'),
    /** Where somebody is at other times: they walk to the first `stay` whose `when` holds, and back when none does. */
    stays: t.list(t.struct({ spot: t.str(), when: t.str(), facing: t.oneOf('', 'down', 'up', 'left', 'right') }, { args: ['spot'] }), { each: 'stay' }),
    steps: steps(),
  }, { args: ['id'] }), { each: 'thing' }),
});

/** A kind of weather: what falls, how it changes the light, and how far it lets the party see over open country. */
export const WeatherKind = defineKind('weather', {
  name: t.str(), fall: t.oneOf('none', 'rain', 'snow'), amount: t.num(1), fallColor: t.color('#ffffff'),
  light: t.color('#ffffff'), power: t.num(1), fog: t.num(0), fogColor: t.color('#c8d0d8'),
  /** The most tiles seen on a `travel` map, or 0 for no change. */
  sight: t.int(0),
});

/** The light through a day, for games with a clock. One record, "day": the light between two hours is a mix of them. */
export const DaylightKind = defineKind('daylight', {
  hours: t.list(t.struct({ hour: t.num(0), light: t.color('#ffffff'), power: t.num(1) }, { args: ['hour', 'light', 'power'] }), { each: 'at' }),
  /** The hours each part of the day begins, for `time:dawn` and the rest. */
  dawn: t.num(5), day: t.num(7), dusk: t.num(18), night: t.num(20),
});

// --- People ---------------------------------------------------------------------------------------------------------

/** How somebody is drawn, on the map and as a portrait. Colours are names from the style, or #rrggbb. */
export const LookKind = defineKind('look', {
  body: t.oneOf('person', 'drowned', 'skeleton', 'goblin', 'warden', 'leech', 'crab', 'wisp', 'hound', 'slime', 'bat', 'dragon', 'wraith'),
  build: t.oneOf('slim', 'broad', 'small', 'old'),
  skin: t.str('skin-2'), hair: t.str('hair-brown'), eyes: t.str('#2a3448'),
  hairStyle: t.oneOf('short', 'long', 'bun', 'bald', 'shaggy', 'braid', 'ponytail', 'curly'),
  beard: t.bool(false), glasses: t.bool(false),
  /** The bones of the face, in the portrait and, more faintly, on the map. */
  face: t.oneOf('oval', 'round', 'square', 'long', 'heart', 'gaunt'), nose: t.oneOf('straight', 'small', 'broad', 'hooked', 'long'),
  gaze: t.oneOf('open', 'round', 'narrow', 'heavy'), brows: t.num(1), mark: t.oneOf('none', 'scar', 'freckles', 'mole', 'stubble', 'burn', 'mask'),
  /** The body, in pixels of the map sprite, over what `build` gives: taller, wider at the shoulder, heavier at the waist, bent forward. */
  tall: t.num(0), shoulders: t.num(0), girth: t.num(0), stoop: t.num(0),
  /** The set of the face in a portrait. */
  manner: t.oneOf('calm', 'stern', 'kind', 'nervous', 'grin', 'sad'),
  outfit: t.oneOf('tunic', 'coat', 'robe', 'armour', 'dress', 'rags'),
  color: t.str('cloth-blue'), accent: t.str('cloth-gold'), legs: t.str('leather'),
  /** What armour and helms are made of: a colour, such as "metal" or "#4a4858". */
  plate: t.str('metal'),
  hat: t.oneOf('none', 'hood', 'wide', 'cap', 'helm', 'circlet', 'veil', 'pointed'), hatColor: t.str(),
  cape: t.str(), weapon: t.oneOf('none', 'sword', 'staff', 'dagger', 'mace', 'spear', 'lantern', 'bow', 'hammer'), shield: t.bool(false),
  scale: t.num(1),
  /** Image files in public/assets, in place of the painter: `npm run art:intake` makes them. */
  sheet: t.str(), portrait: t.str(),
});

export const ClassKind = defineKind('class', {
  name: t.str(), about: t.str(), stats: stats(), abilities: t.list(t.ref('ability')),
  wields: t.list(t.str()),
});

export const CharacterKind = defineKind('character', {
  name: t.str(), title: t.str(), about: t.str(), look: t.ref('look'), class: t.maybe(t.ref('class')), stats: stats(),
  abilities: t.list(t.ref('ability')), weapon: t.maybe(t.ref('item')), armour: t.maybe(t.ref('item')), charm: t.maybe(t.ref('item')),
  /** What each level of bond is called, from 1. */
  bonds: t.list(t.str()), big: t.bool(false),
  /** As a foe: how much it takes to throw them off balance, from 1 for the weak to 6 for the last of them. */
  poise: t.int(1),
  /** What they say when the party talks to them from the book, once they have joined. */
  talk: t.maybe(t.ref('talk')),
});

export const AbilityKind = defineKind('ability', {
  name: t.str(), about: t.str(), kind: t.oneOf('strike', 'spell', 'mend', 'aid'), power: t.int(0), range: t.int(1), minRange: t.int(1),
  /** What is hit: everything within `area` of the tile aimed at, everything on a straight line out to `range`, or the tile ahead and the two
   *  beside it. */
  shape: t.oneOf('blast', 'line', 'arc'),
  /** More ground its owner holds by knowing it: the second tile ahead, or the two corners ahead. */
  controls: t.oneOf('', 'ahead', 'corners'),
  /** A charge: runs at a target in a straight line, with this much more power for each tile run. It takes the place of the move. */
  charge: t.int(0),
  /** After the blow, back to where the turn began, if the way is clear. */
  returns: t.bool(false),
  /** Tiles around the target that are hit as well. */
  area: t.int(0), cost: t.int(0), climb: t.int(2), status: t.maybe(t.ref('status')), chance: t.num(1), push: t.int(0),
  /** How many segments it takes: the next turn comes that much later. A dagger is 3, a sword 5, a great blow 8. */
  time: t.int(5),
  /** Segments it builds up for before it lands. A blow on whoever is building it spoils it, and it costs no focus then. */
  build: t.int(0),
  /** A duet: needs this companion within 2 tiles, with at least this bond. */
  partner: t.maybe(t.ref('character')), bond: t.int(1),
  fx: t.oneOf('slash', 'fire', 'light', 'water', 'arrow', 'shade', 'ward', 'smash'), cue: t.ref('cue'),
  /** A drawing from src/art/icons.ts for the battle menu; `auto` goes by the kind, the effect and the weapon in hand. */
  icon: t.oneOf('auto', ...ICONS),
  /** Gets better with use. From this many uses that did something, each line adds its numbers for good; `cost=-1` makes it cheaper. */
  practice: t.list(t.struct({ uses: t.int(1), power: t.int(0), range: t.int(0), area: t.int(0), cost: t.int(0), chance: t.num(0), push: t.int(0), teaches: t.list(t.ref('ability')) }, { args: ['uses'] }), { each: 'practice' }),
});

export const StatusKind = defineKind('status', {
  name: t.str(), about: t.str(), turns: t.int(2), good: t.bool(false), might: t.int(0), wit: t.int(0), guard: t.int(0), speed: t.int(0),
  move: t.int(0), hurt: t.int(0), stun: t.bool(false),
  /** Stances, each good for one use: turns aside a blow from the front at arm's length and answers it, or strikes whoever steps onto held ground. */
  parry: t.bool(false), brace: t.bool(false),
  color: t.str('#ffffff'),
});

export const ItemKind = defineKind('item', {
  name: t.str(), about: t.str(), kind: t.oneOf('use', 'weapon', 'armour', 'charm', 'key'), type: t.str(), price: t.int(0),
  heal: t.int(0), focus: t.int(0), cures: t.bool(false), revive: t.bool(false), stats: stats(),
  /** A drawing from src/art/icons.ts; `auto` goes by the kind and type. */
  icon: t.oneOf('auto', ...ICONS), iconColor: t.str(),
  /** Abilities whoever wears it has, for as long as they wear it. */
  grants: t.list(t.ref('ability')),
  /** What it leaves somebody with for good, once each: the first time they wear it, or when they use it. */
  teaches: t.list(t.ref('ability')), grows: stats(),
  /** Who can learn from it, or empty for anybody. `keep` is for a book that is not used up. */
  classes: t.list(t.ref('class')), keep: t.bool(false),
});

// --- Talk, words and quests -----------------------------------------------------------------------------------------

/** Something worth asking about. `[ninth-bell]` or `[ninth-bell|the ninth bell]` in any text teaches it. */
export const WordKind = defineKind('word', { name: t.str(), about: t.str(), also: t.list(t.str()) }, { args: ['name'] });

/**
 * A conversation. The first `open` whose `when` holds picks the node it starts on. A node with `ask=#true` lets the
 * player ask about any word they know: `topic` sends a word to a node, and `unknown` answers the rest.
 */
export const TalkKind = defineKind('talk', {
  who: t.ref('character'),
  opens: t.list(t.struct({ node: t.str(), when: t.str() }, { args: ['node'] }), { each: 'open' }),
  topics: t.list(t.struct({ word: t.ref('word'), node: t.str(), when: t.str() }, { args: ['word', 'node'] }), { each: 'topic' }),
  unknown: t.str(),
  nodes: t.list(t.struct({
    id: t.str(),
    says: t.list(t.struct({ text: t.str(), who: t.str(), when: t.str() }, { args: ['text'] }), { each: 'say' }),
    steps: steps(),
    choices: t.list(t.struct({
      text: t.str(), to: t.str(), when: t.str(), steps: steps(),
    }, { args: ['text', 'to'] }), { each: 'choice' }),
    ask: t.bool(false), to: t.str(),
  }, { args: ['id'] }), { each: 'node' }),
});

/** Somewhere to buy and sell. `price` is the item's own unless the shop says otherwise; `once` sells it one time. */
export const ShopKind = defineKind('shop', {
  name: t.str(), who: t.ref('character'), say: t.str(), buys: t.bool(true),
  /** Whose shop it is: their standing moves the prices. */
  faction: t.maybe(t.ref('faction')),
  sells: t.list(t.struct({ item: t.ref('item'), price: t.int(0), once: t.bool(false), when: t.str() }, { args: ['item'] }), { each: 'sell' }),
});

/** Somebody who trains the party. Each lesson is learned once by each person who can. */
export const MentorKind = defineKind('mentor', {
  name: t.str(), who: t.ref('character'), say: t.str(),
  lessons: t.list(t.struct({
    id: t.str(),
    /** What it gives: an ability, or points on stats, or both. */
    ability: t.maybe(t.ref('ability')), stats: stats(),
    price: t.int(0), /** How long it takes, in a game with a clock. */ minutes: t.int(0),
    classes: t.list(t.ref('class')),
    /** Taught only when this holds. Until then it is not listed, or, with a `why`, listed with the reason. */
    when: t.str(), why: t.str(),
    steps: steps(),
  }, { args: ['id'] }), { each: 'lesson' }),
});

/** People who think of the party as one. Standing goes from 0 to 100. */
export const FactionKind = defineKind('faction', {
  name: t.str(), about: t.str(), starts: t.int(50),
  /** What each standing is called, from the standing it begins at. */
  ranks: t.list(t.struct({ at: t.int(0), name: t.str() }, { args: ['at', 'name'] }), { each: 'rank' }),
  /** Who minds: they move the other way by this share. */
  rivals: t.list(t.struct({ faction: t.ref('faction'), share: t.num(0.5) }, { args: ['faction', 'share'] }), { each: 'rival' }),
});

export const QuestKind = defineKind('quest', {
  name: t.str(), stages: t.list(t.struct({ id: t.str(), text: t.str(), done: t.bool(false) }, { args: ['id', 'text'] }), { each: 'stage' }),
});

export const SceneKind = defineKind('scene', { steps: steps() });

// --- Battles --------------------------------------------------------------------------------------------------------

export const BattleKind = defineKind('battle', {
  name: t.str(), map: t.ref('map'), music: t.ref('music'), goal: t.str(),
  /** The foe whose fall wins it, or empty for all of them. */
  target: t.str(),
  foes: t.list(t.struct({ id: t.str(), character: t.ref('character'), at: t.str(), when: t.str(), later: t.bool(false),
    /** Comes up out of the ground, unless one of the party is standing there. */ rises: t.bool(false) }, { args: ['id', 'character', 'at'] }), { each: 'foe' }),
  /** `lose` makes a defeat part of the story: the scene runs and the game goes on. Without it, the player may try again. */
  before: t.ref('scene'), win: t.ref('scene'), lose: t.ref('scene'),
  /** Things that happen once, between turns, when their `when` first holds: `when="hp:warden<50"`, `when="turn>=12"`.
   *  With `after`, they happen that many turns later, and until then `warn` is on screen and the tiles they change are marked. */
  beats: t.list(t.struct({ when: t.str(), after: t.int(0), warn: t.str(), steps: steps() }, { args: ['when'] }), { each: 'beat' }),
  /** What a word does when somebody speaks it in this battle. */
  pleas: t.list(t.struct({
    word: t.ref('word'), text: t.str(), foe: t.str(), status: t.maybe(t.ref('status')), hurt: t.int(0), when: t.str(), steps: steps(),
  }, { args: ['word'] }), { each: 'plea' }),
  silence: t.str(),
  /** What winning gives: this much gold, up to `goldMore` on top, and each `loot` by its own chance. */
  gold: t.int(0), goldMore: t.int(0),
  loot: t.list(t.struct({ item: t.ref('item'), n: t.int(1), chance: t.num(1), when: t.str() }, { args: ['item'] }), { each: 'loot' }),
});

/** The numbers battles and shops are reckoned with. One record, "rules": a game may replace it whole. */
export const RulesKind = defineKind('rules', {
  /** What a blow is multiplied by, and how likely it is to land, by where the target is looking. */
  sideBlow: t.num(1.2), backBlow: t.num(1.5), frontChance: t.num(0.88), sideChance: t.num(0.95), backChance: t.num(1),
  /** Each point of speed the target has over the attacker takes this much off the chance. */
  speedChance: t.num(0.01),
  /** A step of height adds this share of the damage, up to the most. */
  heightBlow: t.num(0.1), heightMost: t.num(0.3),
  /** The most tiles of range that high ground adds to shots and spells, one for each step. */
  heightRange: t.int(2),
  /** The power of the answer to a parried blow, and of a braced one. */
  answerPower: t.int(4),
  /** A friend beside an open target joins in from this bond, with this power and share of a full blow, and more at the top bond. */
  assistBond: t.int(1), assistPower: t.int(3), assistShare: t.num(0.7), assistTopBond: t.int(3), assistTopShare: t.num(1),
  /** Poise a blow takes from the front (and any spell), the side and behind, and a push into something on top. */
  frontPoise: t.int(1), sidePoise: t.int(2), backPoise: t.int(3), pushPoise: t.int(2),
  duetReach: t.int(2), throwReach: t.int(2),
  /** Being pushed: against something, into water, and off a drop of `fallFrom` steps or more, for each step. */
  pushWall: t.int(3), pushWater: t.int(8), fallFrom: t.int(2), pushFall: t.int(3),
  /** The harm of falling into a hole, pushed or when the ground gives way. */
  pitFall: t.int(6),
  /** Segments a turn takes: some before anybody is ready again, some for each point of ground walked (rounded up), and some for what was
   *  done. Nobody is ready sooner than `leastTime`. `usualTime` is what the turn order guesses for somebody who has yet to choose. */
  restTime: t.int(3), walkTime: t.num(0.5), itemTime: t.int(4), wordTime: t.int(5), leastTime: t.int(6), usualTime: t.int(5),
  focusBack: t.int(1),
  /** The share of an item's price a shop gives for it. */
  sellShare: t.num(0.5),
  /** The most a faction's shop takes off its prices at standing 100, and puts on at 0, as a share. */
  standingPrice: t.num(0.2),
  /** How many tiles away a hidden thing is noticed, and found by searching, and the minutes a search takes. */
  noticeRange: t.int(3), searchRange: t.int(1), searchMinutes: t.int(10),
});

// --- Looks of the whole game ----------------------------------------------------------------------------------------

/** An art direction: every colour the painter uses, the light, and the look of the menus. */
export const StyleKind = defineKind('style', {
  name: t.str(), about: t.str(),
  colors: t.list(t.struct({ name: t.str(), value: t.color() }, { args: ['name', 'value'] }), { each: 'color' }),
  /** Pulls every shadow toward one colour and every highlight toward another, which is what makes a palette one palette. */
  shadow: t.color('#1a1a40'), highlight: t.color('#fff4d0'), shadowPull: t.num(0.35), highlightPull: t.num(0.25),
  outline: t.color('#1a1420'), contrast: t.num(1), saturation: t.num(1),
  ambient: t.color('#8090c0'), ambientPower: t.num(1), sun: t.color('#fff0d0'), sunPower: t.num(1.6), sunFrom: t.vec3(-0.5, 1, 0.6),
  indoor: t.color('#5a5070'), indoorPower: t.num(1), lampPower: t.num(1),
  /** How strongly a map's `mood` tints the light: 0 not at all, 1 fully. A look that is dark already wants less. */
  mood: t.num(1),
  haze: t.color('#203040'), hazePower: t.num(0), vignette: t.num(0.3), dither: t.num(1), levels: t.int(32), motes: t.color('#ffe0a0'), moteCount: t.int(0),
  /** The panels: a colour at the top falling to one at the bottom, and a frame round them. */
  panel: t.color('#1c2438'), panelLow: t.color('#1c2438'), frame: t.oneOf('plain', 'filigree'), panelEdge: t.color('#c8a860'), text: t.color('#f4ecd8'), muted: t.color('#a8a8b8'), accent: t.color('#ffcf6a'),
  font: t.str('VT323'), titleFont: t.str('Jersey 15'), fontScale: t.num(1),
});

export const RPG_KINDS = [CampaignKind, EndingKind, TextureKind, TileKind, PropKind, MapKind, LookKind, ClassKind, CharacterKind,
  AbilityKind, StatusKind, ItemKind, WordKind, TalkKind, ShopKind, QuestKind, RulesKind, SceneKind, BattleKind, StyleKind, WeatherKind, DaylightKind, FactionKind, MentorKind];
