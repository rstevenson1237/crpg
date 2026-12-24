# Generated content file conflicts in every merge that changes content

- Engine version: 0.2.0
- Game: crpg
- Date: 2026-12-24
- Node: v22.24.0
- Issue: https://github.com/rstevenson1237/display_engine/issues/43

## What happened

`content build` writes the content hash on the third line of `content.gen.json`, and the file is committed. Any two branches that both change content therefore write different values on the same line, so git reports a conflict even when the records they changed are far apart.

Four merges in this game on one day (`50d519a`, `59b10b5`, `30543ae`, `2d2dbed`) were checked by replaying them with `git show --remerge-diff <merge> -- src/gen`. Each had exactly one conflict in the generated files, and it was the `hash` line. The rest of the file merged cleanly every time.

## What was expected

Branches that change unrelated content merge without a conflict in a generated file. Two ways that might work:

- Leave the hash out of the committed file, and work it out when the content is built, checked or loaded. `Content.hash` still has to exist, because saves, replays and caches use it.
- Keep the file as it is, and have the starter set up a merge rule that rebuilds it. A merge driver has to be configured in each clone and GitHub's own merge does not run it, so this helps less.

At the least, the starter's `CLAUDE.md` could give the recipe below.

## How to see it

In a game with committed content, make two branches from the same commit. Change one record on each, in different files, run `npm run content:build` and commit. Merge one into the other: `content.gen.json` conflicts on `"hash"`.

## Where the cause is

engine: `packages/engine/src/content/compile.ts` puts `hash` in the compiled content, and `content/dev/node.ts` writes it to the committed file.

## Work-around in this game

Take either side of `content.gen.json`, run `npm run content:build`, and commit the result.
