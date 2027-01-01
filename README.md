# CRPG

An old-school CRPG engine whose games are written in plain text, and **The Hollow King**, the game being made with it. Grid battles
with height and facing, conversations with choices and keywords, and companions who come to trust you.

![Oakhollow, where The Hollow King begins](docs/art/oakhollow.png)

Built on [display-engine](https://github.com/rstevenson1237/display_engine) 0.4.0. Needs Node 22.18 or later.

```bash
npm ci
```

```bash
npm run dev
```

Then open <http://localhost:5173>. The whole story can be played, in four acts with three endings.

**Keys:** arrows or WASD to walk, Enter or Space to talk and choose, Tab for the party, Escape to pause. A mouse or a gamepad does
everything too.

[Play it in the browser](https://rstevenson1237.github.io/crpg/). A shorter game, whole from start to finish, is
[The Ninth Bell](https://rstevenson1237.github.io/crpg/ninth-bell/): `GAME=ninth-bell npm run dev`. A small one, `GAME=wayfarer npm run dev`,
shows open country, chance battles and loot.

## Read next

| Document | For |
|---|---|
| [docs/MAKING-A-GAME.md](docs/MAKING-A-GAME.md) | Changing this game, or making your own. No code |
| [docs/PLANNING-A-GAME.md](docs/PLANNING-A-GAME.md) | Planning a full game: plot, people, places and secrets |
| [docs/ART-PROMPT.md](docs/ART-PROMPT.md) | The art direction, and prompts for an image tool |
| [docs/DESIGN.md](docs/DESIGN.md) | What the game is trying to be, and how it is built |

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Serves the game; saving a `.kdl` file updates the running game |
| `npm run build` | Builds the game into `dist/` |
| `npm run check` | Type checks under strict TypeScript |
| `npm test` | Plays the game in Node and checks it repeats |
| `npm run new-game -- <folder> "<Title>"` | Starts a new game as a copy of `games/starter` |
| `npm run plan -- <game>` | Compares a game with its plan: what is built, what is missing, what does not fit. `npm run dev` draws it at `/plan/` |
| `npm run lint:game` | Finds story mistakes: dead ends, missing ids, endings and places nobody can ever reach |
| `npm run balance -- <battle>` | Fights one battle with every party that could turn up by then, many times over |
| `npm run playtest -- <game>` | A bot plays the whole game many times over, and reports where it got stuck, what never happened and how close each battle was |
| `npm run art:contact` | Paints every person, prop and texture on one sheet for each style |
| `npm run art:intake -- <picture.png> --look <id>` | Turns an image tool's picture into game art |
| `npm run shots -- <game>` | Takes pictures of every place, battle and speaker into `shots/<game>/`. `--only=map:fernmill,battle:mine` picks some (needs Playwright) |
| `npm run try` | Plays the first minutes in a real browser with real keys (needs Playwright) |
| `npm run content:check` | Checks every KDL file and that the generated files are current |
| `npm run content:build` | Writes the generated content files |
| `npm run art:sync` | Runs artgen's export (when installed) and writes the generated art layer |
| `npm run review -- <file>` | Saves the answers copied from a published review page (`npm run dev` has the page at `/review/`) |
| `npm run contract -- list` | Lists the engine's contracts and the ones this game follows; `add <name>` takes one |
| `npm run feedback -- "<title>"` | Writes a report for the engine and prints the issue link |

`GAME=<folder>` before a command picks another game: `GAME=starter npm run dev`. Add `?style=lanternfall` to the address for
another look, or choose one in Settings.

Add `?debug=1` to the address for the frame budget and the replay panel.

## Publishing

`.github/workflows/deploy.yml` publishes the game from `main` to GitHub Pages once Settings > Pages > Source is set to
"GitHub Actions". The Hollow King is at the site's address, and The Ninth Bell is under it at `ninth-bell/`. `.github/workflows/ci.yml` runs the checks on every push and pull request.
