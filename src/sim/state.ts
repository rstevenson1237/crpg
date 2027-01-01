// Everything that changes while the game runs, and the commands that change it. All of it is saved.

import { defineCommand, defineResource, t, type DataOf, type World } from 'display-engine/core';
import { contentOf, type Content } from 'display-engine/content';

const member = t.struct({
  id: t.str(), hp: t.int(), bond: t.int(), weapon: t.str(), armour: t.str(), charm: t.str(),
  learned: t.list(t.str()), grown: t.list(t.struct({ stat: t.str(), n: t.int() })),
  /** Lessons and items learned from already: `<mentor>/<lesson>` and `item/<id>`. */
  lessons: t.list(t.str()),
  /** Times each ability has done something, for those that get better with practice. */
  used: t.list(t.struct({ ability: t.str(), n: t.int() })),
});
export type Member = DataOf<{ m: typeof member }>['m'];

export const Story = defineResource('Story', {
  begun: t.bool(), flags: t.list(t.str()), words: t.list(t.str()),
  quests: t.list(t.struct({ id: t.str(), stage: t.str() })),
  party: t.list(member), bag: t.list(t.struct({ item: t.str(), n: t.int() })), gold: t.int(),
  /** What each faction the party has dealt with thinks of it. */
  standing: t.list(t.struct({ id: t.str(), n: t.int() })),
  /** Companions' bonds are kept while they are away. */
  away: t.list(member),
  ending: t.str(),
  /** What the party just gained, for the page to announce: `item:rope`, `word:ninth-bell`, `bond:pell`… */
  news: t.list(t.struct({ what: t.str(), id: t.str(), n: t.int(), tick: t.int() })),
});

/** The scripts running now, innermost last. `src` names a list of steps in the content: see `stepsOf`. */
export const Script = defineResource('Script', {
  stack: t.list(t.struct({ src: t.str(), at: t.int() })),
  waitUntil: t.int(), fade: t.num(), fadeFrom: t.num(), fadeAt: t.int(), shakeUntil: t.int(),
  cues: t.list(t.struct({ id: t.str(), tick: t.int() })), music: t.str(),
  /** The line on screen, waiting for the player. */
  line: t.maybe(t.struct({ who: t.str(), text: t.str(), serial: t.int() })), serial: t.int(),
});

export const Talk = defineResource('Talk', {
  id: t.str(), thing: t.str(), node: t.str(), said: t.int(), hub: t.str(),
  phase: t.oneOf('say', 'do', 'choose'), depth: t.int(),
  /** `talk/word` for every word already asked. */
  asked: t.list(t.str()),
});

/** A walker on the map: where it is, where it came from, and when it left. */
const walker = {
  x: t.int(), y: t.int(), fromX: t.int(), fromY: t.int(), since: t.int(-999), facing: t.str('down'),
};
export const Field = defineResource('Field', {
  map: t.str(), ...walker, heldDir: t.str(), arrived: t.bool(),
  trail: t.list(t.struct(walker)),
  /** `homeX` and `homeY` are where the map puts it, so an edited map moves it. */
  things: t.list(t.struct({ id: t.str(), path: t.list(t.int()), homeX: t.int(), homeY: t.int(), ...walker })),
  partyPath: t.list(t.int()), steps: t.int(),
  /** Steps since the last battle in the wilds, or since arriving. */
  calm: t.int(),
});
export type Walker = Pick<DataOf<typeof walker>, keyof typeof walker>;

const unit = t.struct({
  id: t.str(), character: t.str(), foe: t.bool(), hp: t.int(), focus: t.int(), ct: t.int(),
  ...walker, path: t.list(t.int()), moved: t.bool(), acted: t.bool(), backX: t.int(), backY: t.int(),
  statuses: t.list(t.struct({ id: t.str(), turns: t.int() })), down: t.bool(), poseUntil: t.int(), pose: t.str(),
  /** What is left of a foe's poise. With none it is `open` until its next turn begins. */
  poise: t.int(), open: t.bool(),
  /** Segments this turn has taken so far, which say how soon the next one comes. */
  spent: t.int(),
  /** What it is building up, and at whom (`on`, a unit's id) or where. A blow before it lands spoils it. */
  cast: t.maybe(t.struct({ ability: t.str(), x: t.int(), y: t.int(), on: t.str() })),
});
export type Unit = DataOf<{ u: typeof unit }>['u'];

export const Fight = defineResource('Fight', {
  id: t.str(), units: t.list(unit), turn: t.int(-1), phase: t.oneOf('clock', 'command', 'moving', 'acting', 'thinking', 'won', 'lost'),
  until: t.int(), rounds: t.int(), /** Scripts above this many belong to the battle, and hold its clock. */ depth: t.int(), spoken: t.list(t.str()), banner: t.str(), bannerUntil: t.int(),
  fx: t.list(t.struct({ kind: t.str(), x: t.int(), y: t.int(), text: t.str(), tick: t.int(), fromX: t.int(), fromY: t.int() })),
  /** Beats that have happened, and what was in the bag at the start, for another try. */
  beats: t.list(t.int()),
  /** Beats that have been announced, and the turn each happens after. */
  pending: t.list(t.struct({ beat: t.int(), turn: t.int() })),
  /** Tiles that have changed since the battle began. */
  ground: t.list(t.struct({ x: t.int(), y: t.int(), tile: t.str() })), bag: t.list(t.struct({ item: t.str(), n: t.int() })),
  /** Abilities that did something for somebody of ours, counted as practice when the battle ends. */
  practised: t.list(t.struct({ id: t.str(), ability: t.str() })),
  /** What was built up is landing now, out of its owner's turn. */
  landing: t.bool(),
  /** Whoever has just struck goes back to where they came from. */
  returning: t.bool(),
  /** Foe turns: what to do once the walk is over. */
  plan: t.maybe(t.struct({ ability: t.str(), x: t.int(), y: t.int() })),
});

/** What the party has seen of each `travel` map: a character for each tile, row by row, "1" once seen. */
export const Atlas = defineResource('Atlas', { maps: t.list(t.struct({ map: t.str(), seen: t.str() })) });

/** The time since midnight before the first day, and the weather until `changeAt`. */
export const Clock = defineResource('Clock', { minutes: t.int(), weather: t.str(), changeAt: t.int() });

/** The shop that is open, or the mentor who is teaching, or neither. */
export const Shop = defineResource('Shop', { id: t.str(), mentor: t.str() });

// --- Commands -------------------------------------------------------------------------------------------------------

/** The direction held on the map, or "" for none. Sent when it changes. */
export const Hold = defineCommand('hold', { dir: t.str() });
/** Interact, or go on past the line on screen. */
export const Act = defineCommand('act', {});
/** Take a choice in a conversation. */
export const Choose = defineCommand('choose', { index: t.int() });
/** Ask about a word, by its id or typed. */
export const Ask = defineCommand('ask', { word: t.str() });
export const Farewell = defineCommand('farewell', {});
export const UseItem = defineCommand('use-item', { item: t.str(), member: t.str() });
export const Equip = defineCommand('equip', { item: t.str(), member: t.str() });
export const Buy = defineCommand('buy', { item: t.str() });
export const Sell = defineCommand('sell', { item: t.str() });
export const LeaveShop = defineCommand('leave-shop', {});
/** Somebody in the party takes a lesson from the mentor who is teaching. */
export const Train = defineCommand('train', { lesson: t.str(), member: t.str() });
/** Talk to somebody in the party. */
export const Converse = defineCommand('converse', { member: t.str() });
/** Bring somebody forward in the marching order. Those at the front fight, up to the campaign's party-max. */
export const Forward = defineCommand('forward', { member: t.str() });
/** Look for hidden things close by. */
export const Search = defineCommand('search', {});
export const FightMove = defineCommand('fight-move', { x: t.int(), y: t.int() });
export const FightBack = defineCommand('fight-back', {});
export const FightAct = defineCommand('fight-act', { ability: t.str(), x: t.int(), y: t.int() });
export const FightItem = defineCommand('fight-item', { item: t.str(), x: t.int(), y: t.int() });
export const FightSpeak = defineCommand('fight-speak', { word: t.str() });
export const FightWait = defineCommand('fight-wait', { facing: t.str() });
export const FightRetry = defineCommand('fight-retry', {});

export const COMMANDS = [Hold, Act, Choose, Ask, Farewell, UseItem, Equip, Buy, Sell, LeaveShop, Train, Converse, Forward, Search, FightMove, FightBack, FightAct, FightItem, FightSpeak,
  FightWait, FightRetry];
export const RESOURCES = [Story, Script, Talk, Field, Fight, Shop, Atlas, Clock];

export const contentIn = (world: World): Content => contentOf(world).content;

/** What the player is doing now. Each mode answers to different commands. */
export type Mode = 'field' | 'line' | 'talk' | 'script' | 'battle' | 'shop' | 'lessons' | 'ending';
export function modeOf(world: World): Mode {
  if (world.resource(Story).ending !== '') return 'ending';
  if (world.resource(Script).line !== null) return 'line';
  const fight = world.resource(Fight);
  if (fight.id !== '') return world.resource(Script).stack.length > fight.depth ? 'script' : 'battle';
  if (world.resource(Shop).id !== '') return 'shop';
  if (world.resource(Shop).mentor !== '') return 'lessons';
  if (world.resource(Talk).id !== '' && world.resource(Talk).phase === 'choose') return 'talk';
  if (world.resource(Script).stack.length > 0 || world.resource(Talk).id !== '') return 'script';
  return 'field';
}
