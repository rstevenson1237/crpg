// Ways through The Ninth Bell, as the bot plays them. One line of a route is one thing a player does.

import { type Bot } from './bot.ts';
import { Equip } from './sim/state.ts';

/** Talks to everyone, frees everyone, finds everything. */
export function thorough(b: Bot): Bot {
  b.settle();
  b.go('wick').choose("I'm between roads.").ask('road-wardens').bye();
  b.go('fisher').choose("What's wrong").ask('storm').ask('the gate').bye();
  b.go('tobin').choose('Why a page?').choose('What would it take').ask('ninth bell').bye();
  b.go('blank-grave');
  b.go('inn-door').go('maud').choose('Broth').ask('blank-stone').choose('(Wait.)').bye();
  b.go('chest').go('out');
  b.go('reeve').ask('register').choose('No. But');
  b.go('chapel-door').go('register').go('oda').ask('corin').go('out');
  b.go('smith').choose('Show me').buy('bell-bronze-sword').leaveShop().bye();
  equip(b, 'ines', 'bell-bronze-sword');
  b.go('marsh-road');
  b.words = ['corin', 'let-me-in', 'gate'];
  b.go('ambush').go('camp').choose('Sit with Pell').choose('There was a ford').choose('Sit with Tobin').choose("I don't need to").choose('Sit with Oda').choose('What do you pray').choose('Watch the fire').choose('Get moving');
  b.go('crabs').go('chest');
  equip(b, 'ines', 'roadwarden-mail');
  b.go('drowned-man').go('camp').choose('Get moving').go('door').ask('Corin').go('door-in');
  b.go('hall').go('trap').go('page').go('coffer').go('grate').go('chest').go('lever');
  equip(b, 'oda', 'hour-mace');
  b.go('exit').go('camp').choose('Get moving').go('door-in');
  return b.go('warden').choose('They shut').choose('We will.');
}

/** Straight down the middle with only Pell, the hardest way to finish. */
export function alone(b: Bot): Bot {
  b.settle();
  b.go('fisher').choose('Fair winds').go('fisher').ask('storm').bye();
  b.go('inn-door').go('maud').ask('let me in').choose('Broth').bye().go('out');
  b.go('smith').choose('Show me').buy('bell-bronze-sword').leaveShop().bye();
  equip(b, 'ines', 'bell-bronze-sword');
  b.go('marsh-road');
  b.words = ['corin', 'let-me-in', 'gate'];
  b.go('ambush').go('camp').choose('Sit with Pell').choose("It's nothing").choose('Get moving');
  b.go('chest');
  equip(b, 'ines', 'roadwarden-mail');
  b.go('key').go('camp').choose('Get moving').go('door').ask('Corin').go('door-in');
  b.go('hall').go('exit').go('camp').choose('Get moving').go('door-in');
  b.go('grate').go('lever').go('coffer').go('exit').go('camp').choose('Get moving').go('door-in');
  return b.go('warden').choose('All thirty').choose('Nobody needs');
}

/** The routes written for each game. A game without any is still played by `tools/explore.ts`. */
export const ROUTES: Readonly<Record<string, Readonly<Record<string, (b: Bot) => Bot>>>> = { 'ninth-bell': { thorough, alone } };

function equip(b: Bot, member: string, item: string): void { b.sim.send(Equip, { member, item }); b.sim.tick(1); }
