# CRPG, and The Ninth Bell

A CRPG engine whose games are KDL folders in `games/`, and The Ninth Bell, its first. A browser game on [display-engine](https://github.com/rstevenson1237/display_engine) 0.2.0: three.js drawing,
a fixed-tick simulation that runs the same in Node, and content in KDL. For how to add anything (a system, a prefab, a
level, a menu, a kit, art), load the `game-development` skill.

## Checks

Every change ends with all of these green, locally and in CI:

```bash
npm run check           # strict TypeScript
npm test                # the game played in Node, and its state hash repeats
npm run content:check   # every KDL file, and the generated files are current
```

After changing maps, talk or battles, also run `npm run playtest -- <game>`, `npm run plan -- <game>` to see that the story still fits its plan, and `npm run balance -- <battle>` for a battle. After changing the page, run `npm run try` and look at
`npm run shots` (both need `NODE_PATH=$(npm root -g)` where Playwright is installed globally).

`npm run dev` serves the game with content reload: save a `.kdl` file and the running game takes it. Let the checks
find mistakes instead of re-reading files. After a failure, re-run only what failed.

## Rules for game code

- Game state changes only inside fixed ticks, and only from commands, other state and the seeded random numbers
  (`world.random()`). Code in `src/sim/` uses no `Math.random`, `Date`, `performance`, timers or browser objects.
- Game logic is written as systems (`defineSystem`). There is no second way.
- Tuning numbers, asset names and player-facing text live in KDL under `content/` (shared) or `games/<name>/` (one game), never in TypeScript.
- Angles in `src/sim/`: use `sameSin`, `sameCos`, `sameAtan2`, `sameHypot`, `setYaw` and the other `same*` helpers from
  `display-engine/core`, never `Math.sin`, `Math.atan2`, `**` or three.js angle methods. They round differently in Node
  and the browser, and replays would differ.
- The page (`src/main.ts`, `src/controls.ts`) turns input into commands; it never changes the world itself.
- No binary asset is committed without a recipe that regenerates it. Music files are the one exception.
- A missing asset shows a placeholder and a warning. It never stops the game.

## Where things are

| Path | What it is |
|---|---|
| `games/<name>/` | One game: maps, people, talk, battles, words, scenes, music. `GAME=<name>` picks it; `ninth-bell` is the default |
| `plans/<name>/` | That game's plan: acts, plot, people, places, secrets. Only the tools read it. See `docs/PLANNING-A-GAME.md` |
| `content/` | Shared by every game: tiles, props, sounds, styles, input, menus, interface text, the frame budget |
| `src/sim/kinds.ts` | Every record and script verb a game can use. Add vocabulary here, then its meaning in `src/sim/` |
| `src/sim/` | The rules: field, talk, battle, scripts |
| `src/art/` | The painter: people, creatures, props, ground, icons, effects, all from a `style` record |
| `src/client/`, `src/main.ts` | The page: draws the world, shows the interface, turns input into commands |
| `tools/` | Linter, story checker, plan, playtest bot, screenshots, art intake, new game. `src/bot.ts` plays the game, by `src/routes.ts` or with no plan by `tools/explore.ts` |
| `docs/` | `MAKING-A-GAME.md` (KDL guide), `PLANNING-A-GAME.md` (plans), `ART-PROMPT.md` (art direction), `DESIGN.md` |
| `src/gen/`, `content-reference.md`, `art.gen/` | Generated. Rebuild with `npm run content:build` or `npm run art:sync` |
| `node_modules/display-engine/docs/reference/` | Every engine entry point: what it exports, with signatures and doc comments |
| `node_modules/display-engine/docs/content-reference.md` | Every engine KDL record and component; this game's own are in `content-reference.md` |
| `feedback/` | Reports for the engine (below) |

## Engine problems

The engine is a dependency: never edit it under `node_modules`. When the cause of a problem is in the engine (a bug, a
missing feature you had to work round, a document that was wrong), run `npm run feedback -- "<short title>"`, fill in
the report it writes under `feedback/`, and give the person the issue link it prints. Work round it in the game in the
meantime and say so in the report. If the cause is in artgen's art or maps, say so in "Where the cause is".

## Conventions

- Exact dependency versions (`.npmrc` has `save-exact`). Updating the engine: change the release URL's version in
  `package.json`, install, and read the engine's `CHANGELOG.md`. A new engine release can bring a new artgen: move the
  game's artgen tools to the same version in the same change (the skill's "Update artgen" section).
- npm 10 (Node 22's) fails on this tree with "Cannot read properties of null (reading 'edgesOut')". Add or update
  packages with `npx npm@11 install`. `npm ci` with npm 10 works on the lockfile it writes.
- TypeScript imports name the file with its `.ts` extension.
- artgen's conventions: metres, y up, models face +z, animation states `idle`, `walk`, `attack`, `hurt`.
