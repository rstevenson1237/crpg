// The game's one plugin: it turns commands into calls on the rules, and runs the rules each tick. Which commands count
// depends on what the player is doing (`modeOf`), so a late key press can never do something behind a menu.

import { defineSystem, type Plugin, type World } from 'display-engine/core';
import { LevelLoaded } from 'display-engine/content';
import { RPG_KINDS } from './kinds.ts';
import { Act, Ask, Choose, COMMANDS, Equip, Farewell, Field, Fight, FightAct, FightBack, FightItem, FightMove, FightRetry, FightSpeak,
  FightWait, Hold, modeOf, RESOURCES, Script, Story, UseItem } from './state.ts';
import { ask, asking, choose, closeTalk, newGame, runScripts, useOn, wear } from './story.ts';
import { interact, walkField, walkPaths } from './field.ts';
import { act, currentUnit, endTurn, fightTick, moveBack, moveUnit, retryFight, speak, throwItem } from './fight.ts';

function obey(world: World): void {
  const f = world.resource(Field);
  for (const c of world.commands(Hold)) f.heldDir = c.data.dir;
  for (const _ of world.commands(Act)) {
    if (modeOf(world) === 'line') world.resource(Script).line = null;
    else if (modeOf(world) === 'field') interact(world);
  }
  for (const c of world.commands(Choose)) if (modeOf(world) === 'talk') choose(world, c.data.index);
  for (const c of world.commands(Ask)) if (modeOf(world) === 'talk') ask(world, c.data.word);
  for (const _ of world.commands(Farewell)) if (modeOf(world) === 'talk' && asking(world)) closeTalk(world);
  if (modeOf(world) === 'field') {
    const party = world.resource(Story).party;
    for (const c of world.commands(UseItem)) { const m = party.find((x) => x.id === c.data.member); if (m !== undefined) useOn(world, c.data.item, m); }
    for (const c of world.commands(Equip)) wear(world, c.data.member, c.data.item);
  }
  if (modeOf(world) !== 'battle') return;
  for (const _ of world.commands(FightRetry)) retryFight(world);
  const mine = () => { const u = currentUnit(world); return world.resource(Fight).phase === 'command' && u !== undefined && !u.foe ? u : undefined; };
  for (const c of world.commands(FightMove)) if (mine() !== undefined) moveUnit(world, c.data.x, c.data.y);
  for (const _ of world.commands(FightBack)) if (mine() !== undefined) moveBack(world);
  for (const c of world.commands(FightAct)) { const u = mine(); if (u !== undefined) act(world, u, c.data.ability, c.data.x, c.data.y); }
  for (const c of world.commands(FightItem)) { const u = mine(); if (u !== undefined) throwItem(world, u, c.data.item, c.data.x, c.data.y); }
  for (const c of world.commands(FightSpeak)) { const u = mine(); if (u !== undefined) speak(world, u, c.data.word); }
  for (const c of world.commands(FightWait)) if (mine() !== undefined) endTurn(world, c.data.facing);
}

export const rpgSystem = defineSystem({
  name: 'rpg',
  stage: 'step',
  run(world) {
    // Loading the stage is how the page says "new game". A loaded save never raises this.
    if (world.events(LevelLoaded).length > 0 || !world.resource(Story).begun) newGame(world);
    obey(world);
    walkPaths(world);
    runScripts(world);
    const mode = modeOf(world);
    if (mode === 'battle') fightTick(world);
    if (mode === 'field') walkField(world);
  },
});

export const game: Plugin = {
  name: 'rpg',
  requires: ['scene'],
  kinds: RPG_KINDS,
  commands: COMMANDS,
  resources: RESOURCES,
  systems: [rpgSystem],
};
