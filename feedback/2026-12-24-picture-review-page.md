# No review page for pictures, like the listening page for sounds

- Engine version: 0.2.0
- Game: crpg
- Date: 2026-12-24
- Node: v22.24.0
- Issue: https://github.com/rstevenson1237/display_engine/issues/44

## What happened

This is a request, not a bug. The listening page (`/listen/`) lets a person hear each sound, compare it with the version last approved, and approve it or leave a note. Pictures have nothing like it.

This game repainted all of its art over several rounds of review. Each round needed before and after pictures in every style. The game wrote its own contact sheets (`tools/contact.ts`) and its own screenshot tool (`tools/shoot.ts`), and the comparisons were put together by hand.

## What was expected

Two parts, useful separately:

- A page beside `/listen/` that shows each picture the game draws, with the last approved version next to it, and an approval or a note for each. It would need a way for a game to hand over pictures it paints in code, not only artgen packs.
- A `display-engine` command that takes screenshots from saved moments of play. `npm run session -- screenshot` in the engine repo pictures an example's page, but the released package has no such command. This game's tool plays in Node, keeps `sim.snapshot()` at chosen moments, and restores them in the page, so each picture is real play and can be repeated.

## How to see it

`npx display-engine` in a game lists `content`, `art check|sync`, `audio review`, `feedback` and `version`. Nothing shows or compares pictures.

## Where the cause is

engine (a missing feature)

## Work-around in this game

`tools/contact.ts` draws contact sheets and `tools/shoot.ts` takes the screenshots. Before and after pictures are assembled by hand.
