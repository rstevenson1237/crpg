# Art direction, and prompts for an image tool

**The approved direction is [art/theme-board.jpg](art/theme-board.jpg).** The game already paints everything in it from code
(`content/styles/crown-crystal.kdl` holds the board's colours), so no picture is *needed*. Use these prompts to replace painted
art with drawn art, one piece at a time. The game takes a mix.

## How to use this

1. Give the image tool the theme board as a reference picture.
2. Paste **the style block**, then one of the pieces below it.
3. Bring the picture in. The tool cuts it out, sizes it, and snaps it to the game's colours:

   ```bash
   npm run art:intake -- ~/Downloads/picture.png --look ines
   ```

4. Add the one field it prints, such as `sheet="look/ines.png"`, to that record. Leave the field out to go back to painted art.

Your original is kept in `art/source/`, and `npm run art:intake -- --all` makes every file again.

## The style block

> Match the attached reference board exactly in style. Classic 32-bit console JRPG pixel art, high fantasy by daylight. Crisp,
> hand-placed pixels with a clean one-pixel near-black navy outline (#1a1a26), never pure black. Three to four flat shades per
> material plus sparse ordered dithering; shadows lean blue (#17233c), highlights lean warm cream (#fff0b8). Light comes from the
> upper left. View is three-quarter top-down, as in a 16-bit JRPG. Palette: leaf green #6f9440, sandy road #c8a468, earth
> #8a6440, stone grey #8a8a84, timber #9d6a38, bright water blue, roof red, royal blue, gold #f8c641, silver #a6abb4.
> Heroic proportions of about three and a half heads tall, readable silhouettes, one bold colour for each person.
> No anti-aliased blur, no gradients, no text, no watermark, no frame, no drop shadow.

## Pieces

### A character sheet (`--look <id>`)

> A sprite sheet of one character on a flat, pure magenta #FF00FF background. Exactly 6 columns and 3 rows, evenly spaced, image
> proportions 288 by 168 (for example 2016 by 1176 pixels), no grid lines and no labels. The same character, same size, same
> clothes and same colours in every cell, feet on the same line, centred in the cell with empty space on each side.
> Row 1 faces the viewer. Row 2 faces away. Row 3 faces RIGHT.
> Columns, left to right: 1 standing still; 2 walking, left leg forward; 3 walking, right leg forward; 4 ready to strike, weapon
> raised; 5 striking, weapon arm extended; 6 hurt, flinching, eyes shut.
> The character: **[description]**

| Person | Description to paste |
|---|---|
| `ines` | A road warden in her thirties with a red ponytail. Silver plate over royal blue, short blue cape, gold shield with a silver cross, straight sword. Steady and tired. |
| `pell` | A slight young scholar with brown skin, black curls and round glasses. Violet robe with gold trim, a tall pointed violet hat, a staff with a brass knob. Curious and nervous. |
| `tobin` | A small, quick tinker with shaggy blond hair. Green coat, leather apron, dark trousers, a short dagger. Grinning. |
| `oda` | A broad older chapel keeper with brown skin. Long white robe and veil, red stole, a lit brass lantern in hand. Calm. |
| `maud` | An innkeeper, seventy, white hair in a bun, red dress, white apron. Kind, holding something back. |
| `reeve` | A heavy town official with a grey beard, black coat, red sash and a flat black cap. Stern. |
| `wick` | A child of nine with black shaggy hair, a mustard tunic with a red collar. |
| `drowned` | A drowned walker: green-grey skin, long wet black hair, rags, glowing pale eyes. Sad, not gory. |
| `skeleton` | Bare bone in rags or armour: deep sockets with a pale light in them, ribs, too many teeth. |
| `goblin` | Green, small and quick: ears wider than its shoulders, yellow eyes, two lower teeth that will not stay in. |
| `leech` | A marsh leech as tall as a waist, banded green and grey, round toothed mouth. |
| `crab` | An orange crab as big as a stool, with small bells grown into its shell. |

### A portrait (`--portrait <id>`)

> One head-and-shoulders portrait on a flat, pure magenta #FF00FF background, square image, facing the viewer and turned very
> slightly to the right, shoulders cut off by the bottom edge. Pixel art drawn at 72 by 72 pixels and enlarged evenly.
> The character: **[description]**

### A thing in the world (`--prop <id>`, and `--height=<pixels>` for its size)

> One object on a flat, pure magenta #FF00FF background, centred, seen from the front and slightly above, its base on a level
> line. Pixel art drawn at about **[height]** pixels tall and enlarged evenly. The object: **[a stone well with a red tiled roof]**

A person is 45 pixels tall and a tile is 32 wide by 24 deep. A barrel is about 28, a door 46, a tree 86.

### Ground (`--texture <id>`)

> A seamless repeating ground texture, 4:3 image, filling the whole picture edge to edge and tiling on all four sides, seen from
> above. Pixel art drawn at 128 by 96 pixels and enlarged evenly. Even brightness, no single feature that stands out, no
> objects. The ground: **[short lush grass with small tufts]**

### A new theme board

To look for another direction, ask for a board and then make a new `style` from its swatches:

> An art direction board for a 32-bit console JRPG: top-down tileset sample, three heroes with walking frames, a battle on a
> tiled grid with height, a dialogue box with a portrait, an item icon grid, and a row of 12 labelled palette swatches with hex
> codes. The mood: **[one sentence: place, time of day, feeling, two reference colours]**

## When a picture goes wrong

| What you see | What to do |
|---|---|
| "nothing is drawn in row ..., pose ..." | The sheet is not 6 by 3. Ask again with "exactly 6 columns and 3 rows". |
| Bits of background left | Add `--background=#ff00ff`, or the colour that is really there. |
| Colours look wrong | Add `--colors=free` to keep the picture's own colours. |
| A person's size jumps between poses | Ask again with "same size in every cell, feet on the same line". |

## The looks that come with the game

The board's look, **Crown and Crystal**, is the default. Three alternates are in Settings: **Lanternfall** (dusk and lamplight),
**The Painted Vale** (soft storybook daylight) and **Ashen Codex** (an old woodcut in few colours).
