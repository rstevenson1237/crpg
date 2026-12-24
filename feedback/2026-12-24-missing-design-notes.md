# Documents in the npm package point to design notes it does not contain

- Engine version: 0.2.0
- Game: crpg
- Date: 2026-12-24
- Node: v22.24.0
- Issue: https://github.com/rstevenson1237/display_engine/issues/45

## What happened

The package ships `docs/reference/`, `docs/content-reference.md`, `docs/feedback.md` and `docs/artgen-updates.md`, but not `docs/design/` or `docs/findings/`. Three links in the shipped documents lead to missing files:

- `docs/artgen-updates.md` to `design/E19-generated-sound.md`
- `docs/content-reference.md` to `design/E1-E2-data-contract.md`
- `docs/feedback.md` to `findings/artgen-upstream.md`

The shipped pages also name `docs/design/…` notes in plain text many times. A session working in a game looks there for the detail and finds nothing.

## What was expected

The links open. Either ship the two folders, or have `tools/release/pack.ts` rewrite these paths to GitHub addresses at the release's tag.

## How to see it

In a game on 0.2.0: `ls node_modules/display-engine/docs`. There is no `design` or `findings` folder.

## Where the cause is

engine: `tools/release/pack.ts` copies four documents and `docs/reference`, and does not change their links. #40 is a separate packaging gap, in the same file.

## Work-around in this game

None needed. Read the notes in the engine repo.
