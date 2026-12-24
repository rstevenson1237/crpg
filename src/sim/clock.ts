// The time of day and the weather. Both stand still in a game whose campaign has no `clock`.

import { type World } from 'display-engine/core';
import { type Content } from 'display-engine/content';
import { CampaignKind, DaylightKind, MapKind } from './kinds.ts';
import { Clock, contentIn, Field } from './state.ts';

const DAY = 24 * 60;
/** Weather lasts this long, and up to as much again. */
const SPELL = 180;

export const PARTS = ['dawn', 'day', 'dusk', 'night'] as const;
export type Part = (typeof PARTS)[number];

const hasClock = (content: Content): boolean => content.get(CampaignKind, content.ids(CampaignKind)[0]!).clock;
export const ticking = (world: World): boolean => hasClock(contentIn(world));

/** "07:30" as minutes, or undefined when it is not a time. */
export function minutesOf(text: string): number | undefined {
  const m = /^(\d{1,2}):(\d{2})$/.exec(text), h = Number(m?.[1]), min = Number(m?.[2]);
  return m === null || h > 23 || min > 59 ? undefined : h * 60 + min;
}

/** The hour, with its part: 18.5 is half past six in the evening. */
export const hourOf = (world: World): number => (world.resource(Clock).minutes % DAY) / 60;
/** The first day is 1. */
export const dayOf = (world: World): number => Math.floor(world.resource(Clock).minutes / DAY) + 1;

export function partOf(world: World): Part {
  if (!ticking(world)) return 'day';
  const h = hourOf(world), d = contentIn(world).get(DaylightKind, 'day');
  return h < d.dawn || h >= d.night ? 'night' : h >= d.dusk ? 'dusk' : h >= d.day ? 'day' : 'dawn';
}

export function startClock(world: World): void {
  const content = contentIn(world);
  Object.assign(world.resource(Clock), { minutes: hasClock(content) ? minutesOf(content.get(CampaignKind, content.ids(CampaignKind)[0]!).starts) ?? 0 : 0, weather: '', changeAt: 0 });
}

export function setWeather(world: World, weather: string): void {
  const c = world.resource(Clock);
  c.weather = weather;
  c.changeAt = c.minutes + SPELL + world.stream('weather').int(0, SPELL);
}

/** Picks new weather when its time has come, or when what there is does not belong on this map. */
export function turnWeather(world: World, holds: (when: string) => boolean): void {
  const c = world.resource(Clock), map = world.resource(Field).map;
  if (map === '') return;
  const climate = contentIn(world).get(MapKind, map).climate.filter((x) => x.weight > 0 && holds(x.when));
  if (climate.length === 0 || (c.minutes < c.changeAt && climate.some((x) => x.weather === c.weather))) return;
  let left = world.stream('weather').next() * climate.reduce((sum, x) => sum + x.weight, 0);
  setWeather(world, (climate.find((x) => (left -= x.weight) < 0) ?? climate.at(-1)!).weather);
}

export function passTime(world: World, minutes: number): void {
  if (ticking(world)) world.resource(Clock).minutes += Math.max(0, Math.round(minutes));
}

/** Goes on to the next time the clock says this. The same minute is a day away. */
export function goToTime(world: World, text: string): void {
  const at = minutesOf(text);
  if (at === undefined) return;
  passTime(world, ((at - (world.resource(Clock).minutes % DAY) + DAY - 1) % DAY) + 1);
}
