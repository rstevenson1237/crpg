# Making a game

A game is a folder of KDL files in `games/`. The engine knows nothing about bells or marshes: everything about
The Hollow King is in `games/hollow-king/` and a shorter game, The Ninth Bell, in `games/ninth-bell/`. You can change it or start another beside it. No code is needed.

## Start in two commands

```bash
npm run new-game -- my-game "My Game"
```

```bash
GAME=my-game npm run dev
```

Open the address it prints. Save any `.kdl` file and the running game takes the change. When something seems wrong:

```bash
npm run lint:game -- my-game
```

It names the file's record and what is wrong: a word nobody can learn, a talk node nobody reaches, a chest walled into a
corner, an id with a letter missing ("Did you mean ...?"). It also follows the whole story, and says when an ending, a quest, a map or an
item can never be reached, such as a key that is behind the door it opens.

For a game longer than an evening, write its plan first: [PLANNING-A-GAME.md](PLANNING-A-GAME.md).

## Which file holds what

| You want to change | Look in |
|---|---|
| The title, first map, first party, endings | `campaign.kdl` |
| Heroes, townsfolk, classes | `people.kdl` |
| How somebody looks | `looks.kdl` |
| Abilities, statuses, foes, items, battles | `fighting.kdl` |
| Conversations | `talks-*.kdl` |
| Words to ask about, quests | `words.kdl` |
| Cut scenes | `scenes.kdl` |
| Places | `maps/` |
| Colours, light and menu frames | `content/styles/` (shared by every game) |
| Tiles, textures and props | `content/world/` (shared) |
| Interface words, keys, menus | `content/text/`, `content/input.kdl`, `content/ui/` (shared) |

File names are only for you: any record may be in any `.kdl` file of the game. A record in your game with the same kind and
id as a shared one **replaces** it, so a game can have its own `texture "grass"` or its own `style`. Every record and field is listed in
[content-reference.md](../content-reference.md).

## Places

A map is drawn in text. Each `key` says which tile a letter is, and each `spot` is a tile with a name, where things stand and
paths lead.

```kdl
map "meadow" name="Millbrook" {
    key "." "grass"
    key "=" "road"
    key "H" "house"
    spot "1" "start" on="road"
    spot "m" "miller" on="road"
    row "..HHH.."
    row "...m..."
    row "1======"

    thing "miller" look="miller" talk="miller"
}
```

- `lift` rows, one digit for each tile, raise the ground. Height matters in battles.
- A `thing` stands on the spot with its own name, or on `at="..."`. Give it a `look` (a person) or a `prop` (an object), then a
  `talk`, a script of `do` lines, or `to="<map>" spot="<spot>"` to lead somewhere.
- `step=#true` runs it when the party walks onto it. `once=#true` runs it one time, and `after="chest-open"` is what it looks like then.
- Several tiles with the same spot letter make several things, or a wide doorway.
- `mood="#9cb0d8"` tints the light. `indoor=#true` uses indoor light. `hour="19:50"` holds the light at
  that time for good, for a land without a sun.
- `arena=#true` marks a map for battles. It needs a `party` spot with one tile for each member the party may have. A `thing`
  there with a `prop` or a `look` is only seen: put it on a tile with `walk=#false` if nobody should stand on it.

## Open country

A map with `travel=#true` is the country between places. The party walks it as one figure, and a small map in the corner fills in
as they see it, `sight` tiles around them.

```kdl
map "vale" name="The Vale" travel=#true quiet=7 {
    key "=" "road"
    key "P" "pine-floor"
    wild "pine-floor" "wolves" chance=0.12 when="!quest:peace=done"
    thing "town" name="Millbrook" prop="hamlet" to="millbrook" spot="gate"
}
```

- `wild "<tile>" "<battle>"` may start that battle on each step onto that kind of tile. `quiet` steps always pass between two, and
  after arriving. A tile with no `wild` line, like the road here, is safe. Any map may have them, not only travel maps.
- A place's `name` shows when the party stands before it, and it is marked on the small map.
- There is art for open country, drawn smaller than life: the tiles `mountain`, `pine-floor` (a wood) and `town-ground`, and the props
  `hamlet`, `citadel` and `shrine` to mark a place. A marker is about three tiles wide and stands in its thing's own tile, so leave
  `town-ground` for it on both sides and behind.
- `games/wayfarer` is a small game built this way: `GAME=wayfarer npm run dev`.

## Day, night and weather

`clock=#true starts="08:00"` on the campaign makes time pass as the party walks: `minutes=1` for each step, unless the map says more.
The light follows the hour, except where `indoor=#true`.

```kdl
map "vale" name="The Vale" travel=#true minutes=10 {
    climate "clear" 3
    climate "rain" 1
    climate "fog" 1 when="time:dawn"
    wild "grass" "wolves" when="time:night"
    thing "smith" look="smith" talk="smith" {
        stay "inn-table" when="hour>=18" facing="left"
        stay "bed" when="time:night"
    }
}
```

- `climate` lists the weather a map may have and how likely each is. It changes every few hours. A map with none keeps what there was.
- `stay` says where somebody is at other times. They walk to the first whose `when` holds, and back to their own spot when none does.
  Somebody who should not be there at all gets a `when` on the `thing`.
- The kinds of weather and the light of each hour are in `content/world/weather.kdl`. Fog, snow and storms shorten how far the party sees.

## Secrets, traps and locks

```kdl
thing "spikes" prop="grate" step=#true trap=#true hidden=#true notice="class:tinker" disarm="class:tinker" {
    do "hurt" "party" n=6
}
thing "chest" prop="chest" once=#true after="chest-open" lock="class:tinker|item:brass-key" force="smash-chest" { do "give" "tonic" n=2 }
thing "glyph-door" prop="door" to="vault" spot="in" lock="class:hedge-scholar" locked="The letters slide away from your eyes."
```

- `hidden=#true` keeps a thing out of sight, and out of the way, until it is found. The party finds it by searching beside it (F, or the
  Search button), or by coming within three tiles while its `notice` holds.
- `trap=#true` with `step=#true` is a trap, and its `do` lines are what it does. Once found it shows, and whoever faces it makes it safe if
  `disarm` holds. `disarmed="<scene>"` runs then. With `once=#true` it goes off one time.
- `lock` is a condition: the class, item, word or standing that opens it. Without `force`, that is the only way, and `locked` is what
  the party is told. With `force="<scene>"`, anybody may open it the rough way: that scene runs first, so make it cost something.
- `when="found:<map>/<thing>"` and `open:<map>/<thing>` say whether that has happened. The ranges, and the minutes a search takes, are in `rules`.

## Conversations and words

Two things drive talk: **choices**, a tree the author writes, and **words**, which the player collects and may ask anybody about.

```kdl
word "storm" "The Great Storm" about="Forty years ago." { also "flood" }

talk "fisher" who="fisher" unknown="Couldn't tell you. Could tell you about eels." {
    open "again" when="met:fisher"
    open "hello"
    topic "storm" "storm"
    node "hello" ask=#true {
        say "You'll be asking about [storm|that night]. They all do."
        choice "What's wrong with your traps?" "traps" when="!quest:crabs"
        choice "Fair winds." "end"
    }
    node "again" ask=#true { say "Still here." ; choice "Fair winds." "end" }
    node "storm" to="again" { say "Thirty people out on that road." ; say who="ines" "And all came home?" }
    node "traps" to="again" { say "Crabs." ; do "quest" "crabs" "start" }
}
```

- `[storm|that night]` in any line shows "that night" lit up, and the party learns the word.
- `ask=#true` lets the player ask at that node. `topic` sends a word to a node; `unknown` answers everything else.
- The first `open` whose `when` holds is where the talk begins. `"end"` closes it. `to` goes on to another node.
- A choice whose `when` fails is not shown.
- `*word*` in any text is emphasis.
- A choice's own `do` lines run **before** the node it leads to. To have somebody speak first, put the `do` lines in that node.
- A companion with `talk="with-pell"` on their `character` can be talked to anywhere, from the Party page.

## Shops

```kdl
shop "smith" name="Brannoch's Anvil" who="smith" say="Bring it back in one piece." {
    sell "bell-bronze-sword" once=#true
    sell "tonic" price=8 when="met:maud"
}
```

`do "shop" "smith"` opens it, from a talk node, a choice or a thing. The price is the item's own unless the shop gives one.

## Factions

A faction is people who think of the party as one: a guild, a garrison, a town. Its standing goes from 0 to 100.

```kdl
faction "post" name="The Post Riders" starts=50 about="They carry things, and remember who helped." {
    rank 0 "Unwelcome"
    rank 40 "A stranger"
    rank 70 "One of ours"
    rival "smugglers" 0.5
}
```

- `do "standing" "post" n=10` raises it, and `n=-10` lowers it. A `rival` moves the other way by its share, here half.
- `when="standing:post>=70"` opens a choice, a door, something in a shop, or anything else with a `when`.
- `shop "stable" faction="post"` charges friends less and others more. How much is `standing-price` in the `rules` record.
- The Journal shows each faction once its standing has moved.

## Growth

There are no experience points. People get better because something taught them: a mentor, an item, the story, or doing a thing often.

```kdl
mentor "mirela" name="Lessons from Mirela" who="mirela" say="Show me your feet." {
    lesson "bash" ability="shield-bash" price=20 minutes=60 { classes "knight" }
    lesson "stance" when="standing:post>=70" why="She only shows this to friends of the riders." {
        stats guard=1
        do "say" "mirela" "Better."
    }
}
ability "cut" name="Cut" kind="strike" power=5 {
    practice 10 power=1
    practice 25 cost=-1 { teaches "wide-cut" }
}
item "warden-sword" name="The Warden's Sword" kind="weapon" type="sword" { stats might=5; grants "command" }
item "black-tome" name="A Black Tome" kind="use" { teaches "void-step"; grows hp=-3; classes "mage" }
```

- **Mentors.** `do "train" "mirela"` opens the lessons. Each person takes each lesson once, if `classes` lists theirs or is left out.
  A lesson whose `when` does not hold is not listed, or is listed with its `why`. Its `do` lines play when it is over.
  `when="!taught:mirela/bash"` on another lesson makes the two a choice between paths.
- **Items.** `grants` lends abilities to whoever wears it. `teaches` and `grows` last: they come the first time somebody wears it, or when they
  use it, once each. A book with `keep=#true` is not used up, so everybody can read it.
- **Practice.** Each `practice` line says what an ability gains, for good, once somebody has used it that many times. A miss, a cure for
  nobody hurt, and a battle tried again do not count. The Party page shows how far along each is.
- **The story.** `do "teach"` and `do "grow"` in any script, for surviving something or being shown something.

## Conditions

`when` is a list of things that must all be true. `!` means not, and `|` means or: `when="party:oda !won:warden"`.

| Write | True when |
|---|---|
| `any-name` | a script did `do "set" "any-name"` |
| `word:storm` | the party knows the word |
| `item:rope`, `item:tonic>=2` | the party has it, in the bag or worn |
| `gold>=30` | there is that much gold |
| `party:oda`, `class:tinker` | that person, or somebody of that class, is in the party |
| `knows:lockpick`, `taught:mirela/bash` | somebody in the party has that ability, or has taken that lesson |
| `bond:pell>=2` | the bond is that strong |
| `quest:crabs`, `quest:crabs=done` | the quest has begun, or is at that stage |
| `met:fisher`, `asked:maud/corin` | that talk has happened, or that word was asked in it |
| `won:warden`, `lost:warden`, `been:saltmarsh` | the battle is won or lost, the map was visited |
| `found:barrow/spikes`, `open:barrow/chest`, `done:barrow/chest` | that hidden thing is found, that lock is open, that thing is used up |
| `standing:post>=70` | that faction thinks at least that well of the party |
| `time:night`, `hour>=18`, `day>=3` | it is that part of the day (`dawn`, `day`, `dusk`, `night`), that hour, that day |
| `weather:rain` | that is the weather |
| `hp:warden<50`, `turn>=12` | in a battle: a foe's health out of 100, and turns taken so far |

## Scripts

Things, scenes, talk nodes, choices and battle words all hold `do` lines, which run in order. Each may have a `when`.

| Line | What it does |
|---|---|
| `do "say" "<who>" "<text>"` | A character speaks. Who is a character, or a thing on this map. |
| `do "narrate" "<text>"` | The narrator speaks. |
| `do "set" "<flag>"` | Sets a flag. |
| `do "clear" "<flag>"` | Clears a flag. |
| `do "give" "<item>" n=1` | Adds n of an item to the bag. |
| `do "take" "<item>" n=1` | Removes n of an item, from the bag first and then off whoever wears it. |
| `do "gold" n=1` | Adds n gold; n below 0 spends it. |
| `do "learn" "<word>"` | The party learns a word it can ask about. |
| `do "quest" "<quest>" "<stage>"` | Moves a quest to a stage. |
| `do "join" "<character>"` | A character joins the party. |
| `do "leave" "<character>"` | A character leaves the party. |
| `do "bond" "<character>" n=1` | Raises a companion's bond by n. |
| `do "standing" "<faction>" n=5` | Raises what a faction thinks of the party by n; n below 0 lowers it. Its rivals move the other way. |
| `do "teach" "<character>" "<ability>"` | A character learns an ability. |
| `do "grow" "<character>" "<stat>" n=1` | Raises a stat by n for good. |
| `do "heal"` | The whole party recovers. |
| `do "battle" "<battle>"` | Starts a battle. The script goes on after it is won. |
| `do "go" "<map>" "<spot>"` | Moves the party to a spot on a map. |
| `do "talk" "<talk>"` | Opens a conversation. |
| `do "scene" "<scene>"` | Runs a scene, then goes on. |
| `do "walk" "<who>" "<spot>"` | A thing, or "party", walks to a spot. |
| `do "face" "<who>" "<facing>"` | A thing, or "party", turns. |
| `do "wait" n=1` | Waits n seconds. |
| `do "fade" n=1` | Fades to black (n=1) or back (n=0). |
| `do "shake" n=1` | Shakes the view for n seconds. |
| `do "cue" "<cue>"` | Plays a sound. |
| `do "music" "<music>"` | Changes the music until the next map. |
| `do "time" "<clock>"` | Goes on to the next time the clock says this, such as `"07:00"`. |
| `do "pass" n=1` | Lets n minutes pass. |
| `do "weather" "<weather>"` | Changes the weather for some hours. |
| `do "camp"` | Recovers the party and marks a rest. |
| `do "hurt" "<who>"` | A party member, or "party", loses n health, but never the last of it. |
| `do "shop" "<shop>"` | Opens a shop. The script goes on when the party leaves it. |
| `do "train" "<mentor>"` | Opens the lessons somebody gives. The script goes on when the party leaves them. |
| `do "summon" "<foe>"` | In a battle: a foe marked later=#true arrives. |
| `do "ground" "<spot>" "<tile>"` | In a battle: every tile of a spot turns into another kind, such as a hole. Whoever stands there is hurt and scrambles clear. |
| `do "ending" "<ending>"` | Ends the game with an ending. |

Where a line says a number, `n` is it: `do "give" "tonic" n=2`, `do "gold" n=-30`.

## Battles

```kdl
battle "pond" name="The Millpond" map="pond" goal="Defeat every foe" win="after-pond" {
    foe "a" "slime" "north"
    foe "b" "bat" "far" when="party:oda"
    plea "corin" foe="warden" status="remembered" text="The bell stops, for a moment."
    foe "c" "slime" "east" later=#true
    beat "hp:a<50" { do "summon" "c"; do "narrate" "The pond is not finished." }
}
```

- On a turn somebody may move and do one thing, in any order, and then choose which way to face.
- **Time.** There are no rounds. A turn takes segments, and the next one comes sooner after a short turn: some to rest, one for every two
  tiles walked, and the ability's `time`. A dagger is 3, a sword 5 (the default) and a great blow 8. Speed is how fast segments go by. The
  turn order on screen shows where a choice would put its owner.
- **Building up.** An ability with `build=3` begins now and lands three segments later, on whoever it was aimed at, wherever they have got
  to. A blow on its owner before then spoils it, and it costs no focus. Give it more power than a quick one, since it may come to nothing.
- **Held ground.** Everybody holds the tile ahead and one at each side, and none behind. A foe's walk ends on the first such tile. From there it
  may leave freely, or go round one tile a turn. So two fighters with two tiles between them close a passage six tiles wide, for a turn.
  Somebody stunned, or building up a spell, holds nothing. An ability with `controls="ahead"` or `controls="corners"` holds more for whoever knows it.
- **High ground.** Each step up adds to the blow and, for anything with `range` above 1, a tile of range, up to two. A height also holds the second
  tile ahead. Give arenas ledges, steps and narrow places that either side can take. Steps of 1 can be climbed by everybody.
- **Skills.** `shape="line"` strikes everybody out to `range` in a straight line, and `shape="arc"` the three tiles ahead. `charge=1` runs at
  a foe (`min-range=2`) with 1 more power for each tile, in place of the move. `returns=#true` walks back after the blow.
- **Stances** are an `aid` on oneself with a status of `turns=1`. `parry=#true` turns aside the first blow from the front and answers it.
  `brace=#true` strikes whoever steps onto held ground, and stops a charge. Any status with `guard` makes a plain defensive stance.
- **Poise.** A foe has `poise`, 1 to 6, shown as pips over it. A blow from the front or a spell takes 1, from the side 2, from behind 3, and a
  push into something 2 more. A word that answers takes it all. With none left the foe is **open** until its next turn: every blow lands as if from
  behind, friends beside it join in, it holds no ground, and it loses its spell, its stance and its place in the turn order.
  Give ordinary foes 1 or 2, guards 3, and only the last of them 5 or 6.
- Blows from the side do 1.2 times, and from behind 1.5 times, the damage. Higher ground helps. The forecast on screen is exact.
- An ability's `kind` is `strike` (might against guard), `spell` (wit), `mend` or `aid`. `push` knocks a foe back, into water or
  off a ledge if the arena has them.
- An ability with `partner` and `bond` is a **duet**: that companion must be within two tiles, and trust the hero enough.
- `plea` says what a **word** does when somebody speaks it aloud in this battle. `target` names the one foe whose fall wins.
- `gold=5 gold-more=3` gives 5 to 8 gold for winning, and `loot "tonic" n=1 chance=0.3 when="..."` gives an item by its own chance.
- A `beat` happens once, between turns, when its condition first holds. `later=#true` keeps a foe back until `do "summon"`.
  A beat that summons somebody as the last foe falls keeps the battle going, and a `target` who is still to come has not been beaten.
- **Warnings.** With `after=6 warn="The graves are opening."` a beat happens six turns after its condition first holds. Until then the warning counts
  down on screen and the tiles it touches are marked. A turn is one character's turn, so with three on each side six turns is once round. A battle
  that is won first is over, and nothing comes. To start the count with the battle, use `when="turn>=0"`.
- **Rising foes.** A foe with `later=#true rises=#true` comes up out of its spot, unless one of the party is standing there: that keeps it down for good.
- **Ground that gives way.** A tile with `becomes="hole"`, such as `cracked`, holds for one crossing and then falls in. Whoever ends a turn on it, or is
  pushed onto it, falls for `pit-fall` damage and climbs out beside it. `do "ground" "floor" "hole"` changes every tile of a spot at once. Leave a way round:
  `npm run lint:game` says when a battle could end with the two sides cut off.

```kdl
battle "yard" name="The Graves Open" map="yard" goal="Defeat every foe" {
    foe "a" "skeleton" "north"
    foe "b" "skeleton" "grave-1" later=#true rises=#true
    foe "c" "skeleton" "grave-2" later=#true rises=#true
    beat "turn>=0" after=6 warn="The graves are opening." { do "summon" "b"; do "summon" "c" }
    beat "hp:a<50" after=4 warn="The floor is cracking." { do "ground" "floor" "hole" }
}
```
- **Holding out.** In a beat or a plea, `do "hurt" "king" n=30` hurts a foe, and `"foes"` all of them. So a battle can be won by lasting:
  `beat "turn>=0" after=24 warn="Hold them off." { do "hurt" "foes" n=999 }`, with more of them on the way from other beats.
- `lose="<scene>"` makes a defeat part of the story: that scene runs, and the script that started the battle stops there.
  Without it the player may try again, rested and with the bag as it was.
- What a side blow, a drop, a push into water or a friend's help is worth is in the `rules` record, `content/world/rules.kdl`.
- Try your numbers without playing. `npm run balance -- <battle> 24 my-game` fights one battle three ways (as a novice, plainly and cleverly) with every party that could turn up by
  then: once with what they start in, and once with the best that can be had before it. A real party is somewhere between.
- `npm run playtest -- my-game` plays the whole game many times over with no plan, and shows how hard each battle was for the parties that
  really came to it. It also says where a play got stuck: see [Playing it](PLANNING-A-GAME.md#playing-it).

## Looks and styles

A person is a list of choices, and the game paints the map sprite, the battle poses and the portrait from it:

```kdl
look "ines" build="slim" skin="skin-2" hair="hair-red" hair-style="ponytail" outfit="armour" color="cloth-blue" accent="cloth-gold" cape="cloth-blue" weapon="sword" shield=#true
```

To make someone look like nobody else, give them bones and a body of their own. `face` is `oval`, `round`, `square`, `long`, `heart`
or `gaunt`; `nose` is `straight`, `small`, `broad`, `hooked` or `long`; `gaze` is `open`, `round`, `narrow` or `heavy`; `brows=1.5`
thickens the brows; and `mark` is `scar`, `freckles`, `mole`, `stubble`, `burn` or `mask`. `tall`, `shoulders`, `girth` and `stoop` change
the body by that many pixels of the map picture: keep them between -3 and 3. `plate="#54506a"` is the colour of armour and helms. For example, `face="square" nose="hooked" girth=3`.

`manner` sets the face in the portrait: `calm`, `stern`, `kind`, `nervous`, `grin` or `sad`. In a campaign, `title-art="bell-tower"`
paints a picture behind the title screen, with the looks in `title-party` standing in front of it.

Colours are names from the style, or `#rrggbb`. Because every colour comes from one `style` record, copying
`content/styles/crown-crystal.kdl` and changing its values gives the whole game a new look. To see everything at once, run
`npm run art:contact` and open `docs/art/contact/`.

To use drawn art instead of painted art, see [ART-PROMPT.md](ART-PROMPT.md).

An item or a skill picks its own picture. Name another with `icon`, such as `icon="shield"`, from the list under `item` in
`content-reference.md`. For an item, `icon-color="cloth-green"` changes the main colour.

## Sound

Every sound and tune is written in KDL too, as chords and patterns: see `games/hollow-king/audio.kdl` and
`content/world/sounds.kdl`. `npm run dev` serves a page at `/review/` that plays them all.
