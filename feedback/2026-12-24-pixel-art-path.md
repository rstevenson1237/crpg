# Starter documents do not show the path for a 2D pixel-art game

- Engine version: 0.2.0
- Game: crpg
- Date: 2026-12-24
- Node: v22.24.0
- Issue: https://github.com/rstevenson1237/display_engine/issues/46

## What happened

The starter's `game-development` skill describes artgen only as a source of models: `art-model` in a prefab, and "use a model in a prefab" in its Art section. It never mentions sprites, though the engine has them (`art-sprite`, the `sprite` and `pack` kinds, `internalHeight` in `display`, `palette` and `recolor`), and artgen makes pixel-art sprites.

This game is a 2D pixel-art role-playing game. It never took that path: it has about 1,900 lines of its own painting code in `src/art/` and its own sprite stage in `src/client/stage.ts`. Better documents might not have changed that choice, but the choice was not visible.

## What was expected

A short "pixel-art game" section in the starter skill that covers:

- making sprites with artgen and drawing them with `art-sprite`
- which display and camera settings give whole, even pixels
- what to do about depth when wide upright sprites overlap. In this game, two in the same row showed through each other in strips, and each needed a small depth offset.

It should also say when a game is better off with a painter of its own.

## How to see it

Search the starter for `sprite`: `grep -rn sprite packages/create-game/template` finds nothing.

## Where the cause is

engine: `packages/create-game/template/_claude/skills/game-development/SKILL.md`

## Work-around in this game

The game paints and draws its own sprites. It does not use the engine's sprite path, so nothing here is a report of a fault in it.
