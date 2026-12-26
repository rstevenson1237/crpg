# A sound warning when a page opens

- Engine version: 0.4.0 (since 0.3.0)
- Game: crpg
- Date: 2026-12-26

## What happened

Each page load logs the browser warning "The AudioContext was not allowed to start". `npm run try` fails on any warning, so it failed after the update from 0.2.0.
Sound itself works.

## What was expected

No warning before the person's first key or click, as in 0.2.0.

## How to see it

Open the game in Chromium and look at the console before touching anything.

## Where the cause is

engine: the audio plugin starts a silent source as soon as the page opens. The fix is in a pull request of the engine repo and comes with the release after 0.4.0.

## Work-around in this game

`tools/try.ts` ignores that one warning. Remove it, and this file, with the engine release that has the fix.
