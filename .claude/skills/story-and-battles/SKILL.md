---
name: story-and-battles
description: How to plan and write a game here - plot, people, talk, quests, maps, choices and battles in KDL, in the style its owner likes. Use before writing or changing anything in plans/ or games/.
---

# Writing a game's story and battles

Two guides hold the format: `docs/PLANNING-A-GAME.md` (plans) and `docs/MAKING-A-GAME.md` (games). This page is about what to write, in
what order, and the mistakes that have already been made once.

## What the owner likes

- **Classic fantasy that a player recognises at once:** an undead king, a dwarf who wants the mine back, a dragon with a stolen egg, a
  traitor at home. Look at how well-loved games use a trope before you plan with it.
- **Not quaint, private detail.** The first draft of a story was turned down for loaves of bread, wax on a statue, a surveyor's chain and a
  tally house. If the hook needs explaining, it is the wrong hook.
- A trope earns its place with one turn of its own: the dead king is the fourth hero, and the other three shut the gate on him.
- Jokes belong to people, not to the narrator, and stop when somebody is hurt.
- Battles a beginner can win and a master can win faster. Nuanced, and not fussy.

## The order of work

1. **Plan the act** in `plans/<game>/`: plot points, people, places, secrets with three clues or more, battles and choices. Look at it with
   `npm run plan -- <game>` and at `/plan/` in `npm run dev`. A new story is the owner's to approve before it is built; an act of an approved
   plan is not.
2. **Names first:** words, items, quests, looks and characters. Then maps, then talk and scenes, then battles.
3. `npm run lint:game -- <game>` after each file. It names what is still missing, and its warnings about what can never happen are always real.
4. `npm run shots -- <game> --only=map:<map>` for each new place, and read the sheets. Most mistakes in a map can only be seen.
5. `npm run playtest -- <game> 30` when the act can be finished. Give an unfinished story a placeholder `ending`.
6. `npm run balance -- <battle> 16 <game>` for each battle.
7. The checks in `CLAUDE.md`.

## People and talk

- Every person wants something they say, and hides something they do not. Write both in the plan, and let the voice carry it.
- One idea to a line, 25 words at most. People interrupt, dodge and change the subject. Nobody explains what both of them know.
- The first line says who they are without saying it. ("Halt! Who goes... oh. Cass. Sorry. I've been doing that to everyone. I did it to a goat.")
- A companion speaks in every act, and has something to say about each large thing that happens: lines with `when="party:<id>"`.
- After an event, go back to everybody who would have heard of it and give them a line.
- A node with no `ask` and no `to` goes back to the last node that could be asked. Use `to="end"` when something is settled, such as a fine
  that is paid, or it can be done again.
- Give a choice that is settled a condition that ends it (`!nix-fined`).
- `when` has spaces for "and" and `|` for "or" inside a part: `a|b c` is (a or b) and c. There are no brackets.

## Quests, secrets and choices

- Each plot point has two ways or more, for different people: fight, talk, sneak, look under things.
- Every `choice` in the plan has a `later` that is felt, and one of them in another act. People remember being remembered.
- Clues point the same way and come from different places. Somebody who misses two can still work it out.
- Use what the engine has where it means something: factions for places that hold grudges, the hour for who is where, weather for mood,
  traps and hidden things for the one who looks, mentors for what gold buys, practice for what use teaches.

## Maps

- A screen shows 15 tiles by 11. Something worth walking to is in sight from every doorway.
- Each row is a string. Keep a spot's sign different from every tile's sign, and let the lint count the columns.
- A tree or a wall one row below somebody hides them: keep two rows clear below where people stand and fight, or use bushes.
- Two people at one spot, a door behind a roof and a fire under an eave are only seen in the pictures.
- A place where the sun never rises has `hour="19:50"`. Later than that, people are hard to see away from a lamp.
- A trigger that must not be missed goes across a doorway, not across a room with a way round it.
- Nobody may be shut in: read "the party can never reach it" as a mistake in the map.

## Battles

- One idea each. Say it in the plan's `about`, and what it teaches in `teaches`. The next battle may rely on what the last one taught.
- **Ground first, foes second.** A narrow place, a height that either side can take, a way round that costs something.
- Warn before anything changes: a beat with `after` and `warn` shows a countdown. Three to seven turns is enough to act on and not to forget.
- A boss does one large thing that can be stopped (`build=3`), has poise 5 or 6, and has a word that reaches them.
- Somebody may come with one companion or three: give extra foes a `when`. Two others or more out of three is
  `when="party:a|party:b party:a|party:c party:b|party:c"`.
- In `npm run balance`, for every party and the gear it could have by then: the novice wins 9 of 10 or more, and the clever player wins with more health
  or in fewer turns. 8 to 15 turns for an ordinary battle, and 15 to 30 for a boss. "First gear" late in a game is nobody's real party, so mind it less.
- If the clever player does worse than the novice, the battle punishes good play, or the bot is being foolish: watch a play before you change a number.
- Battles met by chance are short, easy, and not all the same.

- The camera follows whoever's turn it is, and shows about five rows above them: start a large foe that near, or nobody sees it.
- Large scenery, such as a bonfire, hides two rows behind it. Put it behind the party, not between them and the foes.

- A battle need not be a fight to the last: it can be lasted out (`do "hurt" "foes"` after a count), or talked down, with a word for each foe.
- The wall at the bottom of an indoor map hides two rows above it. Put nothing there, or end the map on floor.

## Endings

- Each ending comes from something the player did or understood, and not from a menu at the end: the best one needs what was worked out on the way.
- Somebody from every act gets a line in the last pages, with `page "..." when="..."` for each thing that was decided.
- Bring back the first act in the last battles: who was buried, what was promised, what was asked and never answered.

## Before you call it done

- Nobody is stuck in 30 plays, and what "could happen, and did not" has been looked at line by line.
- Every picture of the new places, people and battles has been looked at.
- New tunes and sounds are named to the owner: only a person can approve them.
- What was learned here that the next writer would want is added to this page.
