// The records a plan is written in. A plan is a folder of KDL in plans/, beside the game's own in games/, and only the
// tools read it: no page and no published game ever holds one. docs/PLANNING-A-GAME.md explains it with examples.

import { existsSync, readdirSync } from 'node:fs';
import { defineKind, t, type DataOf, type Plugin } from 'display-engine/core';
import { loadContent, type Content } from 'display-engine/content';
import { compileGame } from 'display-engine/content/node';
import { ROOT } from './load.ts';

/** A stretch of the game, and how much is meant to be in it. A size of 0 is one nobody has decided. */
export const ActKind = defineKind('act', {
  /** Its place in the order of acts. */
  n: t.int(1), title: t.str(), about: t.str(),
  /** Words of dialogue and narration, battles, and places. */
  words: t.int(0), battles: t.int(0), places: t.int(0),
});

/** Something that happens in the story. It can be written down long before anything in the game makes it happen. */
export const PlotKind = defineKind('plot', {
  title: t.str(), act: t.ref('act'), about: t.str(),
  /** Plot points that must have happened first. */
  after: t.list(t.ref('plot')),
  /** What is true in the game once it has happened, as in any `when`. Empty while it is only an idea. */
  doneWhen: t.str(),
  /** The game can be finished without it. */
  optional: t.bool(false),
  /** The ways a player may bring it about: by fighting, by talking, with the right class. */
  ways: t.list(t.struct({ name: t.str(), when: t.str(), about: t.str() }, { args: ['name'] }), { each: 'way' }),
});

/** Somebody in the story, by the id of their character. */
export const PersonKind = defineKind('person', {
  wants: t.str(), hides: t.str(), voice: t.str(), about: t.str(),
  /** The acts they have something to say in. */
  acts: t.list(t.ref('act')),
});

/** Somewhere in the story, by the id of its map. */
export const PlaceKind = defineKind('place', {
  name: t.str(), act: t.ref('act'), about: t.str(),
  /** The places its doors and roads lead to. */
  leads: t.list(t.str()),
});

/** Something true that the player has to work out. */
export const SecretKind = defineKind('secret', {
  truth: t.str(), act: t.ref('act'), about: t.str(),
  /** Nobody can finish the game without it, so it needs enough clues. */
  needed: t.bool(false),
  /** What is true in the game once the party knows it. */
  knownWhen: t.str(),
  /** Where it shows: `talk:<talk>/<node>`, `thing:<map>/<thing>`, `scene:<scene>`, `battle:<battle>` or `item:<item>`. */
  clues: t.list(t.struct({ at: t.str(), about: t.str() }, { args: ['at'] }), { each: 'clue' }),
});

/** What a battle can be made of, each of which the tool finds in the battle itself. */
export const PARTS = ['target', 'late', 'rising', 'warned', 'crumbling', 'holes', 'heights', 'build-up', 'stances', 'charge', 'ranged', 'words'] as const;

/** A fight, by the id of its battle: why it is not like the others. */
export const FightKind = defineKind('battle', {
  act: t.ref('act'),
  /** Its one idea, as you would tell it to a friend. */
  about: t.str(),
  /** What somebody learns by winning it. */
  teaches: t.str(),
  /** What it is made of. */
  uses: t.list(t.oneOf(...PARTS)),
  /** The game can be finished without it. */
  optional: t.bool(false),
});

/** Something the player decides, and what comes of it. */
export const ChoiceKind = defineKind('choice', {
  title: t.str(), act: t.ref('act'), about: t.str(),
  options: t.list(t.struct({ name: t.str(),
    /** What is true once it is taken. */ when: t.str(), about: t.str(),
    /** What happens later because of it, and where: as for a clue, or `ending:<ending>`. */
    laters: t.list(t.struct({ at: t.str(), about: t.str() }, { args: ['at'] }), { each: 'later' }) }, { args: ['name'] }), { each: 'option' }),
});

export type Act = DataOf<typeof ActKind.schema>;
export type Plot = DataOf<typeof PlotKind.schema>;

const planRecords: Plugin = { name: 'plan', kinds: [ActKind, PlotKind, PersonKind, PlaceKind, SecretKind, FightKind, ChoiceKind] };

export const PLANS = existsSync(`${ROOT}plans`) ? readdirSync(`${ROOT}plans`).sort() : [];

/** An empty plan, to look at a game that has none. */
export function noPlan(): Content {
  const { content } = compileGame(ROOT, { title: 'plan', layers: [], plugins: [planRecords], out: 'src/gen/.plan' });
  return loadContent(content!);
}

/** A game's plan, or undefined when nobody has written one. */
export function loadPlan(id: string): Content | undefined {
  if (!existsSync(`${ROOT}plans/${id}`)) return undefined;
  const { content, errors } = compileGame(ROOT, { title: 'plan', layers: [`plans/${id}`], plugins: [planRecords], out: `src/gen/.plan-${id}` });
  if (content === undefined) throw new Error(`plans/${id} does not compile:\n${errors.map((e) => `  ${e.file}:${e.line}:${e.column} ${e.message}`).join('\n')}`);
  return loadContent(content);
}
