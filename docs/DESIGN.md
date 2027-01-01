# Design

## What the game is

A narrative CRPG of small places. Three things share the time, and each feeds the others:

- **Exploring** finds words, items and ways round.
- **Talking** turns words into quests, companions and trust. A word heard in one place can be asked anywhere.
- **Fighting** is on a grid with height, facing and pushing, and every action takes its own time. What the party learned and who trusts whom change it.

The joints between them are the point of the slice:

| From | To | How |
|---|---|---|
| Exploring | Talking | A cut page, a blank grave and a tide table each teach a word. |
| Talking | Fighting | A word spoken aloud can stop a foe, or weaken the last one. |
| Talking | Team | Companions join for reasons. Asking the right thing is worth thirty gold. |
| Team | Fighting | Bonds unlock joined blows, then duets, which need two people to stand close. |
| Fighting | Exploring | Clearing the crabs opens a way and pays a debt in town. |

## Rules of thumb for content

- Every person can be asked anything, and has their own way of not knowing.
- No choice is a trick, and none is simply the good one. The ending says back to the player what they did.
- Numbers shown before a blow are the numbers it does.
- Losing a battle offers it again from its start, with nothing lost.

## How it is built

```
games/<name>/*.kdl   a game: its places, people, talk, battles and story
plans/<name>/*.kdl   its plan: acts, plot, people, places and secrets. Only the tools read it
content/             shared: tiles, props, sounds, styles, menus, keys, interface words
        |
src/sim/             the rules, in fixed ticks. Runs the same in Node and the browser
src/art/             paints every picture from a look, a prop or a texture, and a style
src/client/          the page: draws the world, shows the menus, turns input into commands
tools/               linter, story checker, plan, playtest, balance, screenshots, art intake, new game
```

`src/sim/kinds.ts` is the whole vocabulary of a game. Adding a field or a verb there, and its meaning in `src/sim/`, gives it to
every game.

## Built, and not yet

The slice has: one town, a marsh, an undercroft, four companions, four battles, fourteen words, two endings, a shop, talk with
companions anywhere, battles with scripted turns, saves, keyboard, mouse, touch and gamepad.

The engine also has open country with a small map, chance battles, loot, day and night, weather, people who keep hours, factions, traps, hidden things, locks, and growth
through mentors, items and practice.
`games/wayfarer` shows them all.

Not yet: foes larger than one tile, spoken lines, and an editor other than your text editor.
