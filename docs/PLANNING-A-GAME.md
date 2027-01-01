# Planning a game

A short game fits in your head. A full one does not. A plan writes the story down before it is built, and the tools compare it with the
game: what is there, what is missing, and what no longer fits.

A plan is a folder of KDL in `plans/`, with the same name as the game in `games/`. Only the tools read it, so its spoilers are never in a
published game. `npm run new-game` starts one for you. [The Hollow King's](../plans/hollow-king/plan.kdl) is a full one, and [The Ninth Bell's](../plans/ninth-bell/plan.kdl) a short
one. Both spoil their games.

```bash
npm run plan -- my-game
```

You never mark anything as done. The answers are worked out from the game each time.

To see the plan drawn, run `npm run dev` and open `/plan/`. It has the plot act by act, the places and the roads between them, who speaks in
which act, each secret with its clues, and what is left to do. It follows your files: save a plan or a map and the page changes. It is only
on your own machine, and a published game does not have it.

## Start rough

Only a title is needed to begin with. Write the acts, then the plot points you know of, and leave the rest out. Each thing you leave out is
listed under "Still to build", which is your list of what to do next. File names are only for you: split a long plan by act or by subject.

## Acts

```kdl
act "road" n=1 title="The road north" words=6000 battles=4 places=5 about="Leave home, and find out why nobody comes back."
```

`n` is the order. `words`, `battles` and `places` are the sizes you want, and the report shows how close each act is. They are there so
that one act does not quietly swallow the game. Words are counted from dialogue and narration, in the first act a player could meet them.
Talk with companions that goes wherever the party goes is not counted in any act.

## Plot

```kdl
plot "bridge-crossed" title="The party gets over the river" act="road" done-when="been:far-bank" {
    after "letter-read"
    way "Pay the toll" when="gold>=10"
    way "Know the password" when="word:heron"
    way "Swim it by night"
}
```

- `done-when` is a condition like any `when` in the game. Leave it out while the point is only an idea.
- `after` names what must have happened first. The report says when the game lets it happen too early.
- `way` is one way for a player to bring it about. Plan one for each kind of player: the fighter, the talker, the one who looks under things.
  A way with no `when` counts as built once the plot point is.
- `optional=#true` says that the game can be finished without it. The report says when that is not so, in either direction.

## People

```kdl
person "maud" wants="To be asked, by somebody who will wait." hides="She had hold of the bar." voice="Warm, and changes the subject." { acts "road" "home" }
```

The id is their `character` in the game. `wants`, `hides` and `voice` are for whoever writes their lines. `acts` are those they have
something to say in, and the report lists an act where they say nothing.

## Places

```kdl
place "millbrook" act="road" about="A mill, a road and a pond." { leads "vale" "mill" }
```

The id is the `map` in the game. `leads` are the places its doors and roads go to. A town that the story comes back to belongs to the act
the party first sees it in.

## Secrets

```kdl
secret "the-gate" truth="The town heard him, and kept the gate shut." act="road" needed=#true known-when="word:gate" {
    clue "talk:fisher/gate" about="There was knocking, and in the morning there wasn't."
    clue "thing:merrow/old-lock" about="Scratches, on the outside. Low down."
    clue "item:gate-order" about="The order itself."
}
```

- A `clue` says where the truth shows: `talk:<talk>/<node>`, `thing:<map>/<thing>`, `scene:<scene>`, `battle:<battle>` or `item:<item>`.
- `needed=#true` is for a secret that nobody can finish the game without. It should have at least three clues, because a player will miss one
  and misread another.
- `known-when` is what is true once the party knows it. The report counts what that opens, and says when it opens nothing.

## Battles

```kdl
battle "bridge" act="road" about="Three of them hold the bridge, and the planks are rotten." teaches="Two people can hold a narrow place." {
    uses "crumbling" "ranged"
}
```

The id is the `battle` in the game. `about` is its one idea: if you cannot say it in a sentence, or it is the same as the last one, it is
not worth fighting. `teaches` is what somebody knows after winning it, and no two battles of an act may teach the same. `uses` is checked
against the battle itself:

| `uses` | The battle has |
|---|---|
| `target`, `words` | one foe whose fall wins it, a word that changes it |
| `late`, `rising`, `warned` | a foe that arrives later, one that comes out of the ground, a countdown on screen |
| `crumbling`, `holes`, `heights` | ground that gives way, holes to push somebody into, high ground |
| `build-up`, `stances`, `charge`, `ranged` | a foe that builds up a blow, one that parries or braces, one that charges, one that strikes from afar |

`optional=#true` says that the game can be finished without winning it, and is checked as it is for a plot point.

## Choices

```kdl
choice "the-toll" title="Does Maud get paid?" act="road" about="She has been robbed once today." {
    option "Pay her" when="toll-paid" { later "talk:maud/thanks" about="She lies to the guards for you." }
    option "Walk past" when="toll-skipped" { later "scene:guards-wait" about="She does not." }
}
```

`later` says what comes of an option and where: a name as for a clue, or `ending:<ending>`. The report lists what is not in the game yet, and
says when a consequence comes whatever was chosen. Give every choice one that is felt in a later act.

## How the story is followed

The tool starts with what is true when the game begins, and keeps adding what that makes possible until nothing new turns up. It walks the
maps, opens the doors it can, wins every battle and takes every choice. `npm run lint:game` uses the same tool to find endings, quests, maps,
talk and items that nobody can ever reach.

It is generous, so what it calls impossible is a mistake. It can miss some: it does not see that one choice closes off another, or that two
things are never true at the same moment. Playing the game finds those. It takes a word to be asked only once somebody has said it, though a player may type one they guessed.

## Playing it

```bash
npm run playtest -- my-game 30
```

This plays the game 30 times with no plan, trying whatever has been tried least, until it gets to an ending or nothing new will happen. After a while
with nothing new, it goes back for something it saw and never did. It says:

- which endings came up, and how often
- where a play **got stuck**, the last things that changed anything, and what was still left to do. This is a real mistake: a player can get
  there too, so the command fails
- what the story checker says could happen and no play did. Try more plays first. If it still never happens, look at what it asks for
- how hard each battle was, for the parties that really came to it

A play that could not win a battle is reported but is not a failure, because the bot is no master. While a story has no last act yet, give
what you have a rough `ending`, or every play will count as stuck.
