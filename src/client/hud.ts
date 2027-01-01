// The interface: talk, the party's book, battle commands, news and endings, as HTML over the picture. It reads the
// world and sends commands. What it remembers itself (an open page, a chosen tile) is never game state.

import { type World } from 'display-engine/core';
import { type Content } from 'display-engine/content';
import { AbilityKind, BattleKind, CampaignKind, CharacterKind, EndingKind, FactionKind, ItemKind, LookKind, MapKind, MentorKind, QuestKind, PropKind, ShopKind, STATS, StatusKind, TextureKind, WeatherKind, WordKind, type Stat } from '../sim/kinds.ts';
import { type Point } from '../sim/map.ts';
import { iconOf, skillIconOf, type IconShape } from '../art/icons.ts';
import { Act, Ask, Atlas, Buy, Choose, Clock, Converse, Equip, Farewell, Field, Fight, FightAct, FightBack, FightItem, FightMove, FightRetry, FightSpeak, FightWait, Forward, LeaveShop, modeOf, Script, Search, Sell, Shop, Story, Talk, Train, UseItem, type Unit } from '../sim/state.ts';
import { abilitiesOf, asking, canLearnFrom, canWear, carried, choicesNow, holds, lessonBar, lessonsNow, nextPractice, rankOf, rulesOf, statsOf, usesOf, wares, worth } from '../sim/story.ts';
import { facingThing, thingsHere, walking } from '../sim/field.ts';
import { canGoBack, catcher, currentUnit, distance, fightGrid, fightStats, forecast, heldAgainst, heldBy, isHeld, order, reach, skillOf, soon, struck, targetsFrom, throwable, tilesHit, unitAbilities, unitAt, whyNot } from '../sim/fight.ts';
import { dayOf, ticking } from '../sim/clock.ts';
import { gridOf } from '../sim/map.ts';
import { type Mark, type Stage } from './stage.ts';
import { type Art } from './art.ts';
import { escape, letters, rich } from './text.ts';

export interface HudHost {
  root: HTMLElement;
  world(): World;
  content(): Content;
  send: import('display-engine/core').Sim['send'];
  art(): Art;
  stage: Stage;
  text(id: string, extra?: Record<string, string | number>): string;
  setting(id: string): number;
  cue(id: string): void;
  /** Back to the title, and to the last save. */
  leave(): void;
  pause(): void;
  reload(): void;
  canReload(): boolean;
}

type FightMode = 'menu' | 'move' | 'aim' | 'item' | 'throw' | 'speak' | 'face';
type Tab = 'party' | 'bag' | 'journal' | 'words';
export interface Keys { x: number; y: number; accept: boolean; cancel: boolean; book: boolean; search: boolean; pointer: Point | null }

const el = (cls: string, html = '', tag = 'div'): HTMLElement => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; };

export class Hud {
  readonly #h: HudHost;
  readonly #root: HTMLElement;
  readonly #line = el('line box');
  readonly #talk = el('talk');
  readonly #toasts = el('toasts');
  readonly #hint = el('hint');
  readonly #corner = el('corner');
  readonly #places = el('places');
  readonly #pops = el('pops');
  readonly #fight = el('fight');
  readonly #over = el('overlay');
  readonly #clock = el('clock');
  readonly #atlas = document.createElement('canvas');
  readonly #keys = new Map<HTMLElement, string>();
  #serial = -1;
  #unit = 0;
  #letters: HTMLElement[] = [];
  #shown = 0;
  #news = 0;
  #seen = 0;
  #tick = 0;
  #map = '';
  // Battle choices.
  #mode: FightMode = 'menu';
  #turn = '';
  #ability = '';
  #item = '';
  #cursor: Point = { x: 0, y: 0 };
  #hover: Point | undefined;
  #tiles: Point[] = [];
  // The book.
  book: Tab | undefined;
  #pick = '';
  #page = 0;

  constructor(host: HudHost) {
    this.#h = host;
    this.#root = el('rpg');
    this.#root.append(this.#corner, this.#places, this.#hint, this.#pops, this.#fight, this.#talk, this.#line, this.#toasts, this.#over);
    this.#atlas.className = 'atlas'; this.#atlas.hidden = true; this.#root.append(this.#atlas, this.#clock);
    host.root.append(this.#root);
    this.#line.addEventListener('click', () => this.#advance());
    // Typing a word must not walk the party about.
    for (const type of ['keydown', 'keyup'] as const) this.#root.addEventListener(type, (e) => {
      if (!(e.target instanceof HTMLInputElement)) { if (e.key === 'Enter' || e.key === ' ' || e.key === 'Tab') e.preventDefault(); return; }
      e.stopPropagation();
      if (type !== 'keydown') return;
      if (e.key === 'Enter') { const word = e.target.value; e.target.value = ''; e.target.blur(); if (word.trim() !== '') this.#h.send(Ask, { word }); }
      if (e.key === 'Escape' || e.key === 'ArrowUp' || e.key === 'Tab') { e.preventDefault(); e.target.blur(); this.#focusFirst(); }
    });
  }

  /** True while the book or an ending is over the game, so nobody walks about behind it. */
  get covering(): boolean { return this.book !== undefined; }
  get fightMode(): string { return this.#mode; }

  dress(): void {
    const s = this.#h.art().palette.style, hex = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;
    const frame = this.#h.art().frame();
    const vars = { '--panel': hex(s.panel), '--panel-low': hex(s.panelLow), '--frame': frame === undefined ? 'none' : `url(${frame.url})`, '--edge': hex(s.panelEdge), '--line': hex(s.outline), '--text': hex(s.text), '--muted': hex(s.muted), '--accent': hex(s.accent), '--font': `"${s.font}"`, '--title': `"${s.titleFont}"`, '--fs': String(s.fontScale) };
    for (const e of [this.#root, this.#h.root]) e.classList.toggle('framed', frame !== undefined);
    for (const [k, v] of Object.entries(vars)) this.#root.style.setProperty(k, v);
    const ui = this.#h.root.querySelector<HTMLElement>('.de-ui') ?? this.#h.root;
    for (const [k, v] of Object.entries({ ...vars, '--ui-panel': vars['--panel'], '--ui-background': hex(s.outline), '--ui-text': vars['--text'], '--ui-muted': vars['--muted'], '--ui-accent': vars['--accent'], '--ui-accent-text': hex(s.outline), '--ui-focus': vars['--accent'], '--ui-font': `${vars['--font']}, monospace` })) ui.style.setProperty(k, v);
    this.#keys.clear(); this.#serial = -1;
  }

  /** Forgets what it has shown, after a load or a new game. */
  reset(): void {
    const w = this.#h.world();
    this.#news = this.#seen = this.#tick = w.tick; this.#serial = -1; this.#map = ''; this.book = undefined; this.#mode = 'menu'; this.#turn = ''; this.#page = 0;
    this.#toasts.replaceChildren(); this.#pops.replaceChildren(); this.#places.replaceChildren(); this.#keys.clear();
  }
  show(on: boolean): void { this.#root.hidden = !on; }

  /** Replaces an element's content only when what it says has changed, so focus and scrolling stay. */
  #fill(e: HTMLElement, key: string, make: () => (HTMLElement | string)[] | undefined): boolean {
    if (this.#keys.get(e) === key) return false;
    this.#keys.set(e, key);
    const parts = make();
    e.hidden = parts === undefined;
    e.replaceChildren(...(parts ?? []));
    return true;
  }
  #button(label: string, act: () => void, options: { cls?: string; off?: string; key?: string } = {}): HTMLButtonElement {
    const b = document.createElement('button');
    b.innerHTML = label;
    b.className = options.cls ?? '';
    b.type = 'button';
    if (options.key !== undefined) b.dataset['key'] = options.key;
    if (options.off !== undefined && options.off !== '') { b.setAttribute('aria-disabled', 'true'); b.title = options.off; }
    b.addEventListener('mouseenter', () => { if (document.activeElement?.tagName !== 'INPUT') b.focus({ preventScroll: true }); });
    b.addEventListener('click', () => { if (options.off) { this.#h.cue('bump'); return; } this.#h.cue('ui-accept'); act(); });
    return b;
  }
  #name(id: string): string { const c = this.#h.content(); return c.has(CharacterKind, id) ? c.get(CharacterKind, id).name : ''; }
  #rich(s: string): string { const c = this.#h.content(); return rich(s, (w) => (c.has(WordKind, w) ? c.get(WordKind, w).name : w)); }
  #face(character: string): string { const c = this.#h.content(), look = c.get(CharacterKind, character).look; return look === '' ? '' : `<img class="face${['person', 'drowned'].includes(c.get(LookKind, look).body) ? '' : ' beast'}" alt="" src="${this.#h.art().portraitUrl(look)}">`; }

  #icon(shape: IconShape, color = ''): string { return `<img class="icon" alt="" src="${this.#h.art().iconUrl(shape, color)}">`; }
  #itemIcon(id: string): string { const it = this.#h.content().get(ItemKind, id); return this.#icon(iconOf(it), it.iconColor); }
  /** A rounded bar with its worth beside it. */
  #bar(kind: string, now: number, most: number): string { return `<div class="bar ${kind} ${kind === 'hp' && now < most * 0.35 ? 'low' : ''}"><i style="width:${(100 * Math.max(0, now)) / Math.max(1, most)}%"></i></div>`; }

  // --- Moving through menus -----------------------------------------------------------------------------------------

  #active(): HTMLElement | undefined {
    if (!this.#over.hidden && this.#over.childElementCount > 0) return this.#over;
    if (!this.#talk.hidden && this.#talk.childElementCount > 0) return this.#talk;
    if (!this.#fight.hidden && this.#fight.childElementCount > 0) return this.#fight;
    return undefined;
  }
  #buttons(): HTMLElement[] { return [...(this.#active()?.querySelectorAll<HTMLElement>('button') ?? [])]; }
  #focusFirst(): void { this.#buttons()[0]?.focus({ preventScroll: true }); }
  #focused(): HTMLElement | undefined { return this.#buttons().find((b) => b === document.activeElement); }
  #steer(x: number, y: number): void {
    const all = this.#buttons(), now = this.#focused();
    if (now === undefined) { this.#focusFirst(); return; }
    const a = now.getBoundingClientRect(), at = { x: a.left + Math.min(a.width / 2, 60), y: a.top + a.height / 2 };
    const best = all.filter((b) => b !== now).map((b) => {
      const r = b.getBoundingClientRect(), dx = r.left + Math.min(r.width / 2, 60) - at.x, dy = r.top + r.height / 2 - at.y;
      const along = dx * x + dy * y, off = Math.abs(dx * y) + Math.abs(dy * x);
      return { b, along, cost: along + off * 2.5 };
    }).filter((c) => c.along > 4).sort((p, q) => p.cost - q.cost)[0];
    const last = this.#talk.contains(now) ? this.#talk.querySelector('input') : null;
    if (best !== undefined) { best.b.focus(); best.b.scrollIntoView({ block: 'nearest' }); this.#h.cue('ui-move'); }
    else if (y > 0 && last !== null) last.focus();
    else if (y !== 0 && x === 0) { (y > 0 ? all[0] : all.at(-1))?.focus(); }
  }

  /** The frame's keys. True when they were for the interface and not for walking. */
  keys(k: Keys): void {
    const mode = modeOf(this.#h.world());
    if (document.activeElement instanceof HTMLInputElement && this.#root.contains(document.activeElement)) return;
    if (this.book !== undefined) {
      if (k.cancel || k.book) { this.book = undefined; this.#h.cue('ui-back'); return; }
      if (k.accept) this.#focused()?.click(); else if (k.x !== 0 || k.y !== 0) this.#steer(k.x, k.y);
      return;
    }
    switch (mode) {
      case 'line': if (k.accept || k.cancel) this.#advance(); return;
      case 'ending': if (k.accept) (this.#focused() ?? this.#buttons()[0])?.click(); return;
      case 'talk':
        if (k.accept) (this.#focused() ?? this.#buttons()[0])?.click();
        else if (k.cancel && asking(this.#h.world())) this.#h.send(Farewell, {});
        else if (k.x !== 0 || k.y !== 0) this.#steer(k.x, k.y);
        return;
      case 'shop': case 'lessons':
        if (k.accept) this.#focused()?.click();
        else if (k.cancel) { this.#h.send(LeaveShop, {}); this.#h.cue('ui-back'); }
        else if (k.x !== 0 || k.y !== 0) this.#steer(k.x, k.y);
        return;
      case 'field': if (k.search && this.#secrets()) this.#h.send(Search, {}); if (k.book) { this.book = 'party'; this.#pick = ''; this.#h.cue('ui-accept'); } return;
      case 'battle': this.#fightKeys(k); return;
      default:
    }
  }

  #advance(): void {
    if (modeOf(this.#h.world()) !== 'line') return;
    if (this.#shown < this.#letters.length) { this.#shown = this.#letters.length; this.#letters.forEach((c) => c.classList.add('s')); return; }
    this.#h.send(Act, {});
  }

  // --- Each frame ---------------------------------------------------------------------------------------------------

  frame(dt: number, unit: number, playing: boolean): void {
    const h = this.#h, world = h.world(), mode = modeOf(world);
    if (world.tick < this.#tick) this.reset();
    this.#tick = world.tick;
    if (unit !== this.#unit) { this.#unit = unit; for (const e of [this.#root, this.#h.root]) e.style.setProperty('--u', `${unit}px`); }
    this.#root.classList.toggle('still', h.setting('reduced-motion') === 1);
    this.#root.classList.toggle('asking', mode === 'talk');
    this.#lineBox(world, mode, dt);
    this.#talkBox(world, mode);
    this.#cornerBox(mode);
    this.#hintBox(world, mode);
    this.#atlasBox(world, mode);
    this.#clockBox(world, mode);
    this.#newsBox(world);
    this.#popups(world);
    this.#fightBox(world, mode);
    this.#overlay(world, mode);
    const map = world.resource(Fight).id === '' ? world.resource(Field).map : '';
    if (map !== '' && map !== this.#map && (mode === 'field' || mode === 'line') && world.resource(Script).fade < 0.5) {
      this.#map = map;
      const p = el('place', escape(h.content().get(MapKind, map).name));
      this.#places.replaceChildren(p); setTimeout(() => p.remove(), 3000);
    }
    // Something is always in focus, so a key does what the picture shows. Text boxes keep theirs.
    if (playing && this.#active() !== undefined && this.#focused() === undefined && !(document.activeElement instanceof HTMLInputElement)) this.#focusFirst();
  }

  #lineBox(world: World, mode: string, dt: number): void {
    const line = world.resource(Script).line, h = this.#h;
    if (line === null) {
      if (mode !== 'talk') { this.#line.hidden = true; this.#serial = -1; return; }
      if (this.#serial === -1) {
        // A conversation with nothing said yet, or one loaded from a save.
        this.#line.hidden = true;
      } else for (const m of this.#line.querySelectorAll('.more')) m.remove();
      return;
    }
    if (line.serial !== this.#serial) {
      this.#serial = line.serial;
      this.#line.hidden = false;
      const name = this.#name(line.who), told = name === '';
      this.#line.classList.toggle('told', told);
      this.#line.innerHTML = `${told ? '' : `${this.#face(line.who)}<span class="name">${escape(name)}</span>`}<div class="body"><div>${this.#rich(line.text)}</div></div>`;
      this.#letters = letters(this.#line.querySelector('.body')!);
      this.#shown = 0;
    }
    if (this.#shown < this.#letters.length) {
      const speed = h.setting('text-speed'), before = Math.floor(this.#shown);
      this.#shown = speed >= 4 ? this.#letters.length : Math.min(this.#letters.length, this.#shown + dt * 32 * speed);
      for (let i = before; i < Math.floor(this.#shown); i++) this.#letters[i]!.classList.add('s');
      if (Math.floor(this.#shown / 3) > Math.floor(before / 3) && !this.#line.classList.contains('told')) h.cue('blip');
    } else if (this.#line.querySelector('.more') === null) this.#line.append(el('more', '▼'));
  }

  #talkBox(world: World, mode: string): void {
    const talk = world.resource(Talk), story = world.resource(Story), h = this.#h, content = h.content();
    const on = mode === 'talk', choices = on ? choicesNow(world) : [], ask = on && asking(world);
    this.#fill(this.#talk, on ? `${talk.id}/${talk.node}/${choices.map((c) => c.index).join()}/${ask ? story.words.join() + talk.asked.length : ''}/${world.resource(Script).serial}` : '', () => {
      if (!on) return undefined;
      const out: HTMLElement[] = [];
      if (ask) {
        const box = el('ask box', `<h3>${escape(h.text('talk-ask'))}</h3>`), chips = el('chips');
        for (const w of story.words) chips.append(this.#button(escape(content.get(WordKind, w).name), () => h.send(Ask, { word: w }), { cls: talk.asked.includes(`${talk.id}/${w}`) ? 'asked' : '' }));
        const input = document.createElement('input');
        input.placeholder = h.text('talk-type'); input.maxLength = 40; input.setAttribute('aria-label', h.text('talk-type'));
        box.append(chips, input);
        out.push(box);
      }
      const list = el('choices box');
      for (const c of choices) list.append(this.#button(this.#rich(c.text), () => h.send(Choose, { index: c.index })));
      if (choices.length === 0) list.append(this.#button(escape(h.text('talk-leave')), () => h.send(Farewell, {})));
      out.push(list);
      // The first choice is the one in focus, so it is found first.
      queueMicrotask(() => (list.querySelector('button') as HTMLElement | null)?.focus({ preventScroll: true }));
      return out;
    });
  }

  /** Whether this game hides anything. One that does not has no need of a button for it. */
  #secrets(): boolean { const c = this.#h.content(); return c.ids(MapKind).some((m) => c.get(MapKind, m).things.some((x) => x.hidden)); }

  /** What a mouse or a finger needs that a key would do. */
  #cornerBox(mode: string): void {
    const on = mode === 'field' || mode === 'battle' || mode === 'talk' || mode === 'line';
    this.#corner.classList.toggle('low', mode === 'battle');
    this.#fill(this.#corner, on ? (mode === 'field' ? 'both' : 'menu') : '', () => (!on ? undefined : [
      ...(mode === 'field' ? [this.#button(escape(this.#h.text('book-party')), () => { this.book = 'party'; this.#pick = ''; })] : []),
      ...(mode === 'field' && this.#secrets() ? [this.#button(escape(this.#h.text('menu-search')), () => this.#h.send(Search, {}))] : []),
      this.#button(escape(this.#h.text('menu-open')), () => this.#h.pause()),
    ]));
  }

  /** The day, the time to the nearest ten minutes, and the weather. */
  #clockBox(world: World, mode: string): void {
    const c = world.resource(Clock), h = this.#h, on = mode === 'field' && !this.covering && ticking(world);
    this.#clock.hidden = !on;
    if (!on) return;
    const m = Math.floor(c.minutes / 10) * 10, two = (n: number): string => String(n).padStart(2, '0');
    const text = h.text('clock', { day: dayOf(world), time: `${two(Math.floor(m / 60) % 24)}:${two(m % 60)}` }), weather = c.weather === '' ? '' : h.content().get(WeatherKind, c.weather).name;
    const all = weather === '' ? text : `${text} · ${weather}`;
    if (this.#clock.textContent !== all) this.#clock.textContent = all;
  }

  /** The small map of open country: what has been seen, the places on it, and the party. */
  #atlasBox(world: World, mode: string): void {
    const f = world.resource(Field), content = this.#h.content(), c = this.#atlas;
    const page = mode === 'field' && !this.covering && f.map !== '' && content.get(MapKind, f.map).travel ? world.resource(Atlas).maps.find((m) => m.map === f.map) : undefined;
    c.hidden = page === undefined;
    if (page === undefined) { this.#keys.delete(c); return; }
    const pal = this.#h.art().palette, key = `${f.map}/${f.x},${f.y}/${page.seen}/${pal.style.name}`;
    if (this.#keys.get(c) === key) return;
    this.#keys.set(c, key);
    const grid = gridOf(content, f.map);
    c.width = grid.width; c.height = grid.height;
    const g = c.getContext('2d')!, img = g.createImageData(c.width, c.height);
    const dot = (x: number, y: number, rgb: readonly number[]): void => img.data.set([rgb[0]!, rgb[1]!, rgb[2]!, 255], (y * c.width + x) * 4);
    const seen = (x: number, y: number): boolean => page.seen[y * c.width + x] === '1';
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
      const t = grid.tile(x, y);
      if (!seen(x, y) || t.top === '') continue;
      const prop = t.prop === '' || t.walk && !content.get(PropKind, t.prop).solid ? '' : content.get(PropKind, t.prop).color || 'foliage';
      dot(x, y, pal.ramp(prop || content.get(TextureKind, t.top).color)[2]!);
    }
    const rgb = (n: number): number[] => [n >> 16, (n >> 8) & 255, n & 255];
    for (const p of thingsHere(world)) if (p.def.to !== '' && seen(p.x, p.y)) dot(p.x, p.y, rgb(pal.style.accent));
    dot(f.x, f.y, [255, 255, 255]);
    g.putImageData(img, 0, 0);
  }

  #hintBox(world: World, mode: string): void {
    const thing = mode === 'field' && !this.covering && !walking(world, world.resource(Field)) ? facingThing(world) : undefined;
    this.#hint.hidden = thing === undefined;
    if (thing === undefined) return;
    this.#hint.textContent = thing.def.trap ? this.#h.text('hint-trap') : thing.def.name || this.#h.text(thing.def.look !== '' && thing.def.talk !== '' ? 'hint-talk' : thing.def.to !== '' || thing.def.after !== '' ? 'hint-use' : 'hint-look');
    const grid = gridOf(this.#h.content(), world.resource(Field).map), at = this.#h.stage.screenOf(thing.x + 0.5, grid.ground(thing.x, thing.y) / 2 + (thing.def.look !== '' ? 2.05 : 1.7), thing.y + 0.5);
    this.#hint.style.left = `${at.x}px`; this.#hint.style.top = `${at.y}px`;
  }

  #newsBox(world: World): void {
    const h = this.#h, content = h.content();
    for (const n of world.resource(Story).news) {
      if (n.tick <= this.#news) continue;
      const name = (kind: Parameters<Content['get']>[0]): string => (content.get(kind as typeof ItemKind, n.id) as { name: string }).name;
      let text = '', cue = 'gain';
      switch (n.what) {
        case 'item': text = h.text('news-item', { name: name(ItemKind), n: n.n }); break;
        case 'gold': text = h.text('news-gold', { n: n.n > 0 ? `+${n.n}` : n.n }); break;
        case 'word': text = h.text('news-word', { name: name(WordKind) }); cue = 'word'; break;
        case 'quest': text = h.text('news-quest', { name: name(QuestKind) }); break;
        case 'join': text = h.text('news-join', { name: this.#name(n.id) }); cue = 'duet'; break;
        case 'bond': text = h.text('news-bond', { name: this.#name(n.id), bond: content.get(CharacterKind, n.id).bonds[n.n - 1] ?? n.n }); cue = 'word'; break;
        case 'standing': text = h.text(n.n > 0 ? 'news-standing-up' : 'news-standing-down', { name: name(FactionKind), n: Math.abs(n.n) }); cue = 'word'; break;
        case 'found': text = h.text('news-found'); break;
        case 'nothing': text = h.text('news-nothing'); cue = 'bump'; break;
        case 'trap': text = h.text('news-trap'); cue = 'bump'; break;
        case 'disarmed': text = h.text('news-disarmed'); break;
        case 'locked': text = h.text('news-locked'); cue = 'bump'; break;
        case 'teach': text = h.text('news-teach', { name: name(AbilityKind) }); cue = 'duet'; break;
        case 'grow': { const [who = '', stat = ''] = n.id.split('/'); text = h.text('news-grow', { name: this.#name(who), stat: h.text(`stat-${stat}`), n: n.n > 0 ? `+${n.n}` : n.n }); break; }
        case 'practice': { const [who = '', ability = ''] = n.id.split('/'); text = h.text('news-practice', { name: this.#name(who), skill: content.get(AbilityKind, ability).name }); cue = 'duet'; break; }
        default: continue;
      }
      const t = el('box', escape(text));
      this.#toasts.append(t); h.cue(cue); setTimeout(() => t.remove(), 4200);
    }
    this.#news = Math.max(this.#news, ...world.resource(Story).news.map((n) => n.tick));
  }

  #popups(world: World): void {
    const fight = world.resource(Fight), content = this.#h.content();
    if (fight.id === '') { if (this.#pops.childElementCount > 0) this.#pops.replaceChildren(); this.#seen = Math.max(this.#seen, world.tick - 1); return; }
    const grid = fightGrid(world);
    let late = 0;
    for (const f of fight.fx) {
      if (f.tick <= this.#seen) continue;
      const text = f.kind === 'number' ? f.text : f.kind === 'mend' ? `+${f.text}` : f.kind === 'miss' ? this.#h.text('fight-miss') : f.kind === 'word' ? `“${f.text}”`
        : f.kind === 'status' ? content.get(StatusKind, f.text).name : f.kind === 'assist' ? '!' : ['cast', 'spoiled', 'parry', 'brace', 'open', 'kept'].includes(f.kind) ? this.#h.text(`fight-${f.kind}`) : '';
      if (text === '') continue;
      const at = this.#h.stage.screenOf(f.x + 0.5, grid.ground(f.x, f.y) / 2 + 1.5 + late * 0.5, f.y + 0.5), p = el(`pop ${f.kind}`, escape(text));
      if (f.kind === 'status') p.style.color = `#${content.get(StatusKind, f.text).color.replace('#', '')}`;
      p.style.left = `${at.x + (f.kind === 'number' ? 0 : late * 6)}px`; p.style.top = `${at.y}px`;
      const wait = f.kind === 'number' || f.kind === 'miss' || f.kind === 'mend' ? 160 : f.kind === 'status' ? 380 : 0;
      setTimeout(() => this.#pops.append(p), wait); setTimeout(() => p.remove(), wait + (f.kind === 'word' ? 1900 : f.kind === 'status' ? 1500 : 1000));
      if (f.kind === 'status') late++;
    }
    this.#seen = Math.max(this.#seen, ...fight.fx.map((f) => f.tick));
  }

  // --- Battle -------------------------------------------------------------------------------------------------------

  /** The player's unit, while it is theirs to command. */
  #mine(world: World): Unit | undefined { const f = world.resource(Fight), u = currentUnit(world); return modeOf(world) === 'battle' && f.phase === 'command' && u !== undefined && !u.foe ? u : undefined; }

  #to(mode: FightMode): void {
    const world = this.#h.world(), u = this.#mine(world);
    this.#mode = mode;
    if (u === undefined) return;
    this.#cursor = { x: u.x, y: u.y };
    if (mode === 'move') this.#tiles = reach(world, u).filter((r) => r.x !== u.x || r.y !== u.y);
    else if (mode === 'aim') this.#tiles = targetsFrom(world, u, this.#ability);
    else if (mode === 'throw') { this.#tiles = world.resource(Fight).units.filter((t) => distance(t, u) <= rulesOf(this.#h.content()).throwReach && catcher(world, this.#item, t.x, t.y) === t).map((t) => ({ x: t.x, y: t.y })); }
    else this.#tiles = [];
    if (mode === 'aim' || mode === 'throw') {
      // Starts on whoever it would do the most to.
      const score = (p: Point): number => (mode === 'throw' ? fightStats(world, unitAt(world, p.x, p.y) ?? u).hp - (unitAt(world, p.x, p.y)?.hp ?? 0) : struck(world, u, this.#ability, p.x, p.y).reduce((n, t) => { const c = forecast(world, u, this.#ability, t); return n + 1 + c.amount * c.chance; }, 0) - distance(u, p) * 0.01);
      const best = this.#tiles.map((p) => ({ p, n: score(p) })).sort((a, b) => b.n - a.n)[0];
      if (best !== undefined) this.#cursor = { ...best.p };
    }
  }

  marks(): { marks: Mark[]; focus: Point | undefined } {
    const world = this.#h.world(), u = this.#mine(world);
    const marks: Mark[] = this.#building(world), at = this.#cursor;
    if (u === undefined) return { marks, focus: undefined };
    switch (this.#mode) {
      case 'move': { const held = heldAgainst(world, u); for (const t of this.#tiles) marks.push({ kind: fightGrid(world).tile(t.x, t.y).becomes !== '' ? 'danger' : isHeld(held, t) ? 'held' : 'move', x: t.x, y: t.y }); break; }
      case 'aim': {
        const a = skillOf(world, u, this.#ability), kind = a.kind === 'mend' || a.kind === 'aid' ? 'help' : 'range';
        const aimed = this.#tiles.some((t) => t.x === at.x && t.y === at.y), area = aimed ? tilesHit(world, u, this.#ability, at.x, at.y) : [];
        for (const t of this.#tiles) if (!area.some((p) => p.x === t.x && p.y === t.y)) marks.push({ kind, x: t.x, y: t.y });
        const grid = fightGrid(world);
        for (const p of area) if (grid.open(p.x, p.y)) marks.push({ kind: kind === 'help' ? 'help' : 'hit', x: p.x, y: p.y });
        break;
      }
      case 'throw': for (const t of this.#tiles) marks.push({ kind: 'help', x: t.x, y: t.y }); break;
      default: {
        // The ground this unit holds, or what a foe under the pointer could strike on its turn.
        const over = this.#hover === undefined ? undefined : unitAt(world, this.#hover.x, this.#hover.y);
        if (this.#mode !== 'face' && over !== undefined && over.foe) for (const p of this.#danger(world, over)) marks.push({ kind: 'danger', x: p.x, y: p.y });
        else for (const p of heldBy(world, u, this.#mode === 'face' ? this.#toFace(u) : u.facing)) marks.push({ kind: 'hold', x: p.x, y: p.y });
        marks.push({ kind: 'here', x: u.x, y: u.y });
        return { marks, focus: undefined };
      }
    }
    marks.push({ kind: 'cursor', x: at.x, y: at.y });
    return { marks, focus: this.#mode === 'move' ? undefined : at };
  }

  #dangerKey = '';
  #dangerTiles: Point[] = [];
  /** Every tile a foe could strike on its next turn. Worked out again only when somebody has moved. */
  #danger(world: World, foe: Unit): Point[] {
    const f = world.resource(Fight), key = `${f.id}/${f.rounds}/${foe.id}/${f.units.map((o) => `${o.x},${o.y},${o.facing},${o.down},${o.focus}`).join()}`;
    if (key === this.#dangerKey) return this.#dangerTiles;
    const out = new Map<string, Point>();
    for (const to of reach(world, foe)) for (const id of unitAbilities(world, foe)) {
      const a = skillOf(world, foe, id);
      if (a.kind === 'mend' || a.kind === 'aid' || whyNot(world, foe, id) !== '' || (a.charge > 0 && to.from !== undefined)) continue;
      for (const p of targetsFrom(world, foe, id, to)) out.set(`${p.x},${p.y}`, p);
    }
    this.#dangerKey = key;
    return (this.#dangerTiles = [...out.values()]);
  }
  /** The way the player is about to face: toward the pointer, or the direction button in hand. */
  #toFace(u: Unit): string {
    const key = this.#fight.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset['key'] ?? '' : '';
    return ['up', 'down', 'left', 'right'].includes(key) ? key : u.facing;
  }

  /** Where the foes' spells will land, and what has been announced will happen. */
  #building(world: World): Mark[] {
    const f = world.resource(Fight);
    if (f.id === '') return [];
    const grid = fightGrid(world), out = new Map<string, Mark>();
    for (const u of f.units) {
      if (!u.foe || u.down || u.cast === null) continue;
      const { on, ability } = u.cast, at = f.units.find((t) => t.id === on) ?? u.cast, n = skillOf(world, u, ability).area;
      for (let y = at.y - n; y <= at.y + n; y++) for (let x = at.x - n; x <= at.x + n; x++) if (Math.abs(x - at.x) + Math.abs(y - at.y) <= n && grid.open(x, y)) out.set(`${x},${y}`, { kind: 'cast', x, y });
    }
    for (const s of soon(world)) for (const { x, y } of s.tiles) out.set(`soon/${x},${y}`, { kind: 'soon', x, y });
    return [...out.values()];
  }

  /** What the player is thinking of doing, for the turn order to show. */
  #choice(): { ability?: string; walk?: number } {
    const c = this.#cursor;
    const u = currentUnit(this.#h.world()), charge = this.#mode === 'aim' && u !== undefined && skillOf(this.#h.world(), u, this.#ability).charge > 0;
    return this.#mode === 'aim' ? { ability: this.#ability, walk: charge ? Math.max(0, distance(u!, c) - 1) : 0 } : this.#mode === 'move' ? { walk: (this.#tiles.find((t) => t.x === c.x && t.y === c.y) as { cost?: number } | undefined)?.cost ?? 0 } : {};
  }

  /** How long an ability takes, in words. */
  #pace(a: { time: number; build: number }): string {
    return this.#h.text(a.build > 0 ? 'fight-builds' : a.time <= 3 ? 'fight-quick' : a.time >= 7 ? 'fight-heavy' : 'fight-steady', { n: a.time, build: a.build });
  }

  #fightKeys(k: Keys): void {
    const world = this.#h.world(), u = this.#mine(world);
    this.#hover = k.pointer === null ? undefined : this.#h.stage.tileAt(k.pointer.x, k.pointer.y);
    if (u === undefined) { if (world.resource(Fight).phase === 'lost') { if (k.accept) (this.#focused() ?? this.#buttons()[0])?.click(); else if (k.y !== 0) this.#steer(k.x, k.y); } return; }
    switch (this.#mode) {
      case 'menu': case 'item': case 'speak':
        if (k.accept) (this.#focused() ?? this.#buttons()[0])?.click();
        else if (k.cancel) { if (this.#mode !== 'menu') { this.#to('menu'); this.#h.cue('ui-back'); } else if (canGoBack(u)) { this.#h.send(FightBack, {}); this.#h.cue('ui-back'); } }
        else if (k.x !== 0 || k.y !== 0) this.#steer(k.x, k.y);
        return;
      case 'face': {
        if (k.cancel) { if (!(u.moved && u.acted)) this.#to('menu'); return; }
        if (k.x !== 0 || k.y !== 0) this.#end(k.x > 0 ? 'right' : k.x < 0 ? 'left' : k.y > 0 ? 'down' : 'up'); else if (k.accept) this.#end(u.facing);
        return;
      }
      default:
        if (k.cancel) { this.#to('menu'); this.#h.cue('ui-back'); return; }
        if (k.x !== 0 || k.y !== 0) { this.#nudge(k.x, k.y); return; }
        if (k.accept) this.#confirm();
    }
  }
  /** Moves the cursor: freely over nearby tiles when walking, from target to target when aiming at few. */
  #nudge(dx: number, dy: number): void {
    const c = this.#cursor;
    const next = this.#tiles.filter((t) => t.x !== c.x || t.y !== c.y).map((t) => ({ t, along: (t.x - c.x) * dx + (t.y - c.y) * dy, off: Math.abs((t.x - c.x) * dy) + Math.abs((t.y - c.y) * dx) })).filter((x) => x.along > 0).sort((a, b) => a.along + a.off * 2 - b.along - b.off * 2)[0];
    if (next !== undefined) { this.#cursor = { ...next.t }; this.#h.cue('ui-move'); }
  }
  #confirm(): void {
    const world = this.#h.world(), u = this.#mine(world), c = this.#cursor, h = this.#h;
    if (u === undefined || !this.#tiles.some((t) => t.x === c.x && t.y === c.y)) { h.cue('bump'); return; }
    if (this.#mode === 'move') h.send(FightMove, { ...c });
    else if (this.#mode === 'aim') { if (struck(world, u, this.#ability, c.x, c.y).length === 0) { h.cue('bump'); return; } h.send(FightAct, { ability: this.#ability, ...c }); }
    else h.send(FightItem, { item: this.#item, ...c });
    h.cue('ui-accept');
    this.#mode = 'menu';
  }
  #end(facing: string): void { this.#h.send(FightWait, { facing }); this.#h.cue('ui-accept'); this.#mode = 'menu'; }

  /** A click on the picture. True when the battle used it. */
  click(p: Point): boolean {
    const world = this.#h.world();
    if (modeOf(world) !== 'battle') return false;
    const u = this.#mine(world), t = this.#h.stage.tileAt(p.x, p.y);
    if (u === undefined || t === undefined) return true;
    if (this.#mode === 'face') { this.#end(Math.abs(t.x - u.x) > Math.abs(t.y - u.y) ? (t.x > u.x ? 'right' : 'left') : t.y < u.y ? 'up' : 'down'); return true; }
    if (!['move', 'aim', 'throw'].includes(this.#mode)) return true;
    if (this.#tiles.some((q) => q.x === t.x && q.y === t.y)) {
      // The first tap aims and shows what would happen; the second does it.
      const sure = this.#mode === 'move' || (this.#cursor.x === t.x && this.#cursor.y === t.y);
      this.#cursor = t;
      if (sure) this.#confirm();
    } else { this.#to('menu'); }
    return true;
  }

  #unitBox(world: World, u: Unit, cls: string): HTMLElement {
    const c = this.#h.content(), who = c.get(CharacterKind, u.character), s = fightStats(world, u);
    const tags = u.statuses.map((x) => { const st = c.get(StatusKind, x.id); return `<span style="color:#${st.color.replace('#', '')}" title="${escape(st.about)}">${escape(st.name)}</span>`; }).join('') + (u.open ? `<span class="open">${escape(this.#h.text('fight-is-open'))}</span>` : u.foe && u.poise > 0 ? `<span>${escape(this.#h.text('fight-poise', { n: u.poise }))}</span>` : '') + (u.cast === null ? '' : `<span>${escape(this.#h.text('fight-casting', { name: c.get(AbilityKind, u.cast.ability).name }))}</span>`);
    return el(`unit box ${cls} ${u.foe ? 'foe' : ''}`, `${this.#face(u.character)}<div><h3>${escape(who.name)}</h3><div class="meter"><small>${escape(this.#h.text('short-hp'))}</small>${this.#bar('hp', u.hp, s.hp)}<small>${u.hp}/${s.hp}</small></div>`
      + `${s.focus > 0 ? `<div class="meter"><small>${escape(this.#h.text('short-focus'))}</small>${this.#bar('focus', u.focus, s.focus)}<small>${u.focus}/${s.focus}</small></div>` : ''}<div class="tags">${tags}</div></div>`);
  }

  #fightBox(world: World, mode: string): void {
    const f = world.resource(Fight), h = this.#h, content = h.content(), u = this.#mine(world);
    const turn = u === undefined ? '' : `${f.rounds}`;
    if (turn !== this.#turn) { this.#turn = turn; this.#mode = 'menu'; }
    if (f.id === '') { this.#fill(this.#fight, '', () => undefined); return; }
    // With the move and the action spent, the way to face is all that is left.
    if (u !== undefined && u.moved && u.acted && this.#mode === 'menu') this.#to('face');
    if (this.#hover !== undefined && this.#tiles.some((t) => t.x === this.#hover!.x && t.y === this.#hover!.y) && ['move', 'aim', 'throw'].includes(this.#mode) && this.#moved()) this.#cursor = { ...this.#hover };
    const over = this.#hover === undefined ? undefined : f.units.find((x) => !x.down && x.x === this.#hover!.x && x.y === this.#hover!.y);
    const about = this.#mode === 'aim' && u !== undefined ? struck(world, u, this.#ability, this.#cursor.x, this.#cursor.y)[0] : over;
    const show = world.tick < f.bannerUntil && f.banner !== '';
    const state = f.units.map((x) => `${x.hp}.${x.focus}.${x.down}.${x.cast?.ability}.${x.poise}${x.open}.${x.statuses.map((s) => s.id + s.turns).join('+')}`).join();
    const focus = (this.#fight.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset['key'] : undefined) ?? '';
    const changed = this.#fill(this.#fight, `${f.id}/${f.turn}/${f.phase}/${mode}/${state}/${this.#mode}/${this.#ability}/${this.#cursor.x},${this.#cursor.y}/${about?.id}/${show ? f.banner : ''}/${u?.moved}${u?.acted}/${u?.x},${u?.y}`, () => {
      const out: HTMLElement[] = [], b = content.get(BattleKind, f.id);
      const strip = el('order');
      if (f.phase !== 'won' && f.phase !== 'lost') for (const o of order(world, u === undefined ? {} : this.#choice())) strip.append(el(`${o.unit.foe ? 'foe' : ''} ${o.cast ? 'cast' : ''}`, this.#face(o.unit.character), 'span'));
      out.push(strip, el('goal box', [escape(b.goal), ...soon(world).filter((s) => s.text !== '').map((s) => `<div class="soon">${escape(s.text)} <b>${escape(h.text(s.left === 0 ? 'fight-soon-now' : s.left === 1 ? 'fight-soon-one' : 'fight-soon', { n: s.left }))}</b></div>`)].join('')));
      if (show) out.push(el('banner box', escape(f.banner)));
      const active = currentUnit(world);
      if (active !== undefined && !active.down) out.push(this.#unitBox(world, active, ''));
      if (about !== undefined && about !== active) out.push(this.#unitBox(world, about, 'other'));
      if (f.phase === 'won') out.push(el('banner box', escape(h.text('fight-won'))));
      if (f.phase === 'lost' && b.lose === '') {
        const o = el('over', `<h1>${escape(h.text('fight-lost'))}</h1>`);
        o.append(this.#button(escape(h.text('fight-retry')), () => h.send(FightRetry, {})));
        if (h.canReload()) o.append(this.#button(escape(h.text('fight-load')), () => h.reload()));
        return [o];
      }
      if (u !== undefined) out.push(...this.#commands(world, u));
      return out;
    });
    if (changed && u !== undefined) {
      // After a move, the first thing that can be done from here, or the end of the turn. Never the way back.
      const can = (sel: string): HTMLElement | null => this.#fight.querySelector<HTMLElement>(`.cmd button${sel}:not([aria-disabled="true"])`);
      const next = this.#mode !== 'menu' ? null : u.moved && !u.acted ? can('[data-act]') ?? can('[data-key="wait"]') : u.acted ? can('[data-key="move"]') ?? can('[data-key="wait"]') : can('[data-key="move"]');
      (this.#mode === 'face' ? can(`[data-key="${u.facing}"]`) : (focus === '' ? null : can(`[data-key="${CSS.escape(focus)}"]`)) ?? next)?.focus({ preventScroll: true });
    }
  }
  #lastHover = '';
  /** Whether the pointer went to another tile since the last look, so a resting mouse does not fight the keys. */
  #moved(): boolean { const k = `${this.#hover?.x},${this.#hover?.y}`; if (k === this.#lastHover) return false; this.#lastHover = k; return true; }

  #commands(world: World, u: Unit): HTMLElement[] {
    const h = this.#h, content = h.content(), out: HTMLElement[] = [], text = (id: string, x?: Record<string, string | number>): string => escape(h.text(id, x));
    const tip = el('tip box'), hintFor = (html: string) => (b: HTMLElement): void => { const say = (): void => { tip.innerHTML = html; tip.hidden = html === ''; }; b.addEventListener('focus', say); };
    tip.hidden = true;
    const story = world.resource(Story);
    if (this.#mode === 'menu') {
      const held = story.party.find((m) => m.id === u.character)?.weapon ?? '', weapon = held === '' ? 'sword' : iconOf(content.get(ItemKind, held));
      const cmd = el('cmd box'), acted = u.acted ? h.text('fight-acted') : '';
      const add = (b: HTMLElement, html: string): void => { hintFor(html)(b); cmd.append(b); };
      if (canGoBack(u)) add(this.#button(`<span>${this.#icon('boot')}${text('fight-undo')}</span>`, () => h.send(FightBack, {}), { key: 'move' }), '');
      else add(this.#button(`<span>${this.#icon('boot')}${text('fight-move')}</span>`, () => this.#to('move'), { off: u.moved ? h.text('fight-moved') : '', key: 'move' }), u.moved ? text('fight-moved') : text('fight-pick-tile'));
      cmd.append(document.createElement('hr'));
      for (const id of unitAbilities(world, u)) {
        const a = skillOf(world, u, id), why = whyNot(world, u, id), partner = a.partner === null ? '' : this.#name(a.partner);
        const targets = why === '' && acted === '' && targetsFrom(world, u, id).some((p) => struck(world, u, id, p.x, p.y).length > 0);
        const off = acted || (why === 'focus' ? h.text('fight-focus', { n: a.cost }) : why === 'partner' ? h.text('fight-need-partner', { name: partner }) : why === 'bond' ? h.text('fight-need-bond', { name: partner }) : why === 'moved' ? h.text('fight-charge-moved') : targets ? '' : h.text('fight-no-target'));
        add(this.#button(`<span>${this.#icon(skillIconOf(a, weapon))}${escape(a.name)}</span>${a.cost > 0 ? `<i>◆${a.cost}</i>` : ''}`, () => { this.#ability = id; this.#to('aim'); }, { off, cls: a.partner === null ? '' : 'duet', key: id }), `${escape(a.about)} <small>${escape(this.#pace(a))}</small>${off === '' ? '' : `<br><small>${escape(off)}</small>`}`);
      }
      for (const b of cmd.querySelectorAll<HTMLElement>('button')) if (b.dataset['key'] !== 'move') b.dataset['act'] = '1';
      cmd.append(document.createElement('hr'));
      const items = story.bag.filter((x) => throwable(content, x.item));
      add(this.#button(`<span>${this.#icon('bag')}${text('fight-item')}</span>`, () => this.#to('item'), { off: acted || (items.length === 0 ? h.text('fight-nothing') : ''), key: 'item' }), acted || items.length === 0 ? escape(acted || h.text('fight-nothing')) : '');
      add(this.#button(`<span>${this.#icon('speech')}${text('fight-speak')}</span>`, () => this.#to('speak'), { off: acted || (story.words.length === 0 ? h.text('fight-nothing') : ''), key: 'speak' }), escape(acted));
      add(this.#button(`<span>${this.#icon('glass')}${text('fight-wait')}</span>`, () => this.#to('face'), { key: 'wait' }), '');
      out.push(cmd);
    } else if (this.#mode === 'item' || this.#mode === 'speak') {
      const cmd = el('cmd box');
      if (this.#mode === 'item') for (const x of story.bag) { const it = content.get(ItemKind, x.item); if (!throwable(content, x.item)) continue; const b = this.#button(`<span>${this.#itemIcon(x.item)}${escape(it.name)}</span><i>×${x.n}</i>`, () => { this.#item = x.item; this.#to('throw'); }); hintFor(escape(it.about))(b); cmd.append(b); }
      else for (const w of story.words) { const b = this.#button(`${escape(content.get(WordKind, w).name)}`, () => { h.send(FightSpeak, { word: w }); this.#mode = 'menu'; }, { cls: world.resource(Fight).spoken.includes(w) ? 'muted' : '' }); hintFor(escape(content.get(WordKind, w).about))(b); cmd.append(b); }
      cmd.append(document.createElement('hr'), this.#button(text('fight-back'), () => this.#to('menu')));
      out.push(cmd);
    } else {
      tip.hidden = false;
      tip.innerHTML = this.#mode === 'move' ? text(fightGrid(world).tile(this.#cursor.x, this.#cursor.y).becomes !== '' ? 'fight-cracked' : isHeld(heldAgainst(world, u), this.#cursor) && (this.#cursor.x !== u.x || this.#cursor.y !== u.y) ? 'fight-held' : 'fight-pick-tile', { n: rulesOf(content).pitFall }) : this.#mode === 'face' ? text('fight-face') : this.#mode === 'throw' ? escape(content.get(ItemKind, this.#item).name) : this.#aim(world, u);
      const cmd = el('cmd box');
      if (this.#mode === 'face') for (const d of ['up', 'left', 'right', 'down']) cmd.append(this.#button({ up: '▲', left: '◀', right: '▶', down: '▼' }[d]!, () => this.#end(d), { key: d }));
      if (this.#mode !== 'face' || !(u.moved && u.acted)) cmd.append(this.#button(text('fight-back'), () => this.#to('menu')));
      out.push(cmd);
    }
    out.push(tip);
    return out;
  }

  /** What the aimed ability would do, in words. */
  #aim(world: World, u: Unit): string {
    const h = this.#h, a = skillOf(world, u, this.#ability), c = this.#cursor, hit = this.#tiles.some((t) => t.x === c.x && t.y === c.y) ? struck(world, u, this.#ability, c.x, c.y) : [];
    if (hit.length === 0) return escape(h.text(this.#tiles.length === 0 ? 'fight-no-target' : 'fight-pick-target'));
    const text = (id: string, x?: Record<string, string | number>): string => escape(h.text(id, x));
    return `<div><small>${escape(this.#pace(a))}</small></div>` + hit.map((t) => {
      const p = forecast(world, u, this.#ability, t), who = escape(this.#name(t.character)), status = a.status === null ? '' : escape(h.content().get(StatusKind, a.status).name);
      if (a.kind === 'mend') return `<div>${who} <span class="big">${text('fight-heals', { n: p.amount })}</span></div>`;
      if (a.kind === 'aid') return `<div>${who} <span class="big">${status}</span></div>`;
      if (p.parried) return `<div>${who} <span class="big">${text('fight-parried', { n: p.answer })}</span></div>`;
      const notes = [t.open ? text('fight-on-open') : hit.length > 1 || a.kind === 'spell' ? '' : text(`fight-${p.side === 'back' ? 'behind' : p.side}`), p.height > 0 ? text('fight-high') : p.height < 0 ? text('fight-low') : '', p.helper === '' ? '' : text('fight-assist', { name: this.#name(world.resource(Fight).units.find((x) => x.id === p.helper)!.character), n: p.assist }), p.pushHurt > 0 ? text(`fight-push-${p.push}`, { n: p.pushHurt }) : '', status, p.opens ? text('fight-opens') : p.poise > 0 ? text('fight-takes-poise', { n: p.poise }) : '', a.returns && u.moved && u.backX >= 0 ? text('fight-returns') : '', t.cast === null || p.amount === 0 ? '' : text('fight-spoils', { name: h.content().get(AbilityKind, t.cast.ability).name }), p.falls ? text('fight-falls') : ''].filter((x) => x !== '');
      return `<div>${who} <span class="big">${text('fight-damage', { n: p.amount })}</span> ${text('fight-chance', { n: Math.round(p.chance * 100) })}${notes.length > 0 ? ` <small>${notes.join(' · ')}</small>` : ''}</div>`;
    }).join('');
  }

  // --- The book, and the end ----------------------------------------------------------------------------------------

  #overlay(world: World, mode: string): void {
    const story = world.resource(Story), h = this.#h;
    if (mode === 'ending') { this.#ending(world); return; }
    this.#page = 0;
    if (mode === 'shop') { this.#shop(world); return; }
    if (mode === 'lessons') { this.#lessons(world); return; }
    if (mode !== 'field') this.book = undefined;
    const key = this.book === undefined ? '' : `${this.book}/${this.#pick}/${JSON.stringify([story.party, story.bag, story.gold, story.words.length, story.quests, story.standing])}`;
    const was = (this.#over.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset['key'] : undefined) ?? '';
    const changed = this.#fill(this.#over, key, () => {
      if (this.book === undefined) return undefined;
      const box = el('book box'), tabs = el('tabs'), page = el('page');
      for (const t of ['party', 'bag', 'journal', 'words'] as const) tabs.append(this.#button(escape(h.text(`book-${t}`)), () => { this.book = t; this.#pick = ''; }, { cls: this.book === t ? 'on' : '', key: `tab-${t}` }));
      tabs.append(el('gold', escape(h.text('book-gold', { n: story.gold })), 'span'), this.#button(escape(h.text('book-close')), () => { this.book = undefined; }));
      page.append(...this.#bookPage(world, this.book));
      box.append(tabs, page);
      const shade = el('shade');
      shade.addEventListener('click', () => { this.book = undefined; });
      return [shade, box];
    });
    if (changed && this.book !== undefined) (this.#over.querySelector<HTMLElement>(`button[data-key="${CSS.escape(was)}"]`) ?? this.#over.querySelector<HTMLElement>(`button[data-key="tab-${this.book}"]`))?.focus({ preventScroll: true });
  }

  /** What wearing an item would change for somebody: "+2 Might", or "" for nothing. */
  #change(world: World, member: string, item: string): string {
    const c = this.#h.content(), it = c.get(ItemKind, item), m = world.resource(Story).party.find((x) => x.id === member);
    if (m === undefined || (it.kind !== 'weapon' && it.kind !== 'armour' && it.kind !== 'charm')) return '';
    const worn = m[it.kind], now = worn === '' ? undefined : c.get(ItemKind, worn).stats;
    return STATS.map((k) => ({ k, n: it.stats[k] - (now?.[k] ?? 0) })).filter((x) => x.n !== 0).map((x) => `<span class="${x.n > 0 ? 'up' : 'down'}">${x.n > 0 ? '+' : ''}${x.n} ${escape(this.#h.text(`stat-${x.k}`))}</span>`).join(' ');
  }
  #itemAbout(id: string): string {
    const it = this.#h.content().get(ItemKind, id), plus = STATS.filter((k) => it.stats[k] !== 0).map((k) => `${escape(this.#h.text(`stat-${k}`))} ${it.stats[k] > 0 ? '+' : ''}${it.stats[k]}`).join(', ');
    const list = (label: string, all: readonly string[]): string => (all.length === 0 ? '' : `<div><small>${escape(this.#h.text(label, { list: all.join(', ') }))}</small></div>`), names = (all: readonly string[]): string[] => all.map((a) => this.#h.content().get(AbilityKind, a).name);
    return `<h3>${this.#itemIcon(id)}${escape(it.name)}</h3><p>${this.#rich(it.about)}</p><small>${plus}</small>${list('item-grants', names(it.grants))}${list('item-teaches', [...names(it.teaches), ...this.#points(it.grows)])}`;
  }
  /** Points on stats, as words: "Might +1". */
  #points(stats: Readonly<Record<Stat, number>>): string[] { return STATS.filter((k) => stats[k] !== 0).map((k) => `${this.#h.text(`stat-${k}`)} ${stats[k] > 0 ? '+' : ''}${stats[k]}`); }

  /** What a mentor teaches, and who can learn it. */
  #lessons(world: World): void {
    const h = this.#h, content = h.content(), story = world.resource(Story), id = world.resource(Shop).mentor, mentor = content.get(MentorKind, id), text = (t: string, x?: Record<string, string | number>): string => escape(h.text(t, x));
    const all = lessonsNow(world, id), was = (this.#over.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset['key'] : undefined) ?? '';
    const picked = all.find((x) => x.lesson.id === this.#pick) ?? all[0];
    const changed = this.#fill(this.#over, `lessons/${id}/${picked?.lesson.id}/${story.gold}/${JSON.stringify([all.map((x) => [x.lesson.id, x.why]), story.party])}`, () => {
      const box = el('book box shop'), tabs = el('tabs'), two = el('two'), list = el('list'), side = el('side');
      const title = (l: (typeof all)[number]['lesson']): string => [...(l.ability === null ? [] : [content.get(AbilityKind, l.ability).name]), ...this.#points(l.stats)].join(', ');
      tabs.append(el('gold', text('book-gold', { n: story.gold }), 'span'), this.#button(text('shop-leave'), () => h.send(LeaveShop, {}), { key: 'leave' }));
      if (all.length === 0) list.append(el('muted', text('lesson-none')));
      for (const { lesson: l, why } of all) {
        const b = this.#button(`<span>${this.#icon(l.ability === null ? 'book' : skillIconOf(content.get(AbilityKind, l.ability), 'sword'))}${escape(title(l))}</span><i>${l.price > 0 ? l.price : ''}</i>`, () => { this.#pick = l.id; }, { cls: `${picked?.lesson === l ? 'on' : ''} ${why !== '' || story.gold < l.price ? 'poor' : ''}`, key: `lesson-${l.id}` });
        b.addEventListener('focus', () => { this.#pick = l.id; });
        list.append(b);
      }
      if (picked !== undefined) {
        const { lesson: l, why } = picked, a = l.ability === null ? undefined : content.get(AbilityKind, l.ability);
        side.append(el('entry', `<h3>${escape(title(l))}</h3>${a === undefined ? '' : `<p>${escape(a.about)}</p>`}${why === '' ? '' : `<p class="muted">${escape(why)}</p>`}`));
        if (why === '') for (const m of story.party) {
          const bar = lessonBar(world, id, l.id, m), off = bar === '' ? '' : h.text(`lesson-${bar}`);
          side.append(this.#button(`${text(l.price > 0 ? 'lesson-teach-for' : 'lesson-teach', { name: this.#name(m.id), n: l.price })}${off === '' ? '' : ` <small>${escape(off)}</small>`}`, () => h.send(Train, { lesson: l.id, member: m.id }), { off, key: `teach-${m.id}` }));
        }
      }
      two.append(list, side);
      box.append(tabs, el('entry', `<h3>${escape(mentor.name)}</h3><small>${this.#rich(mentor.say)}</small>`), two);
      return [el('shade'), box];
    });
    if (changed) (this.#over.querySelector<HTMLElement>(`button[data-key="${CSS.escape(was)}"]`) ?? this.#over.querySelector<HTMLElement>('.list button') ?? this.#over.querySelector<HTMLElement>('button'))?.focus({ preventScroll: true });
  }

  #selling = false;
  #shop(world: World): void {
    const h = this.#h, content = h.content(), story = world.resource(Story), id = world.resource(Shop).id, shop = content.get(ShopKind, id), text = (t: string, x?: Record<string, string | number>): string => escape(h.text(t, x));
    const goods = this.#selling ? story.bag.map((b) => ({ item: b.item, price: worth(world, id, b.item) })).filter((x) => x.price > 0) : wares(world, id);
    const was = (this.#over.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset['key'] : undefined) ?? '';
    const picked = goods.some((g) => g.item === this.#pick) ? this.#pick : goods[0]?.item ?? '';
    const changed = this.#fill(this.#over, `shop/${id}/${this.#selling}/${picked}/${story.gold}/${JSON.stringify([goods, story.bag, story.party.map((m) => [m.weapon, m.armour, m.charm])])}`, () => {
      const box = el('book box shop'), tabs = el('tabs'), two = el('two'), list = el('list'), side = el('side');
      const tab = (selling: boolean, label: string): void => { tabs.append(this.#button(text(label), () => { this.#selling = selling; this.#pick = ''; }, { cls: this.#selling === selling ? 'on' : '', key: label })); };
      tab(false, 'shop-buy'); if (shop.buys) tab(true, 'shop-sell');
      tabs.append(el('gold', text('book-gold', { n: story.gold }), 'span'), this.#button(text('shop-leave'), () => h.send(LeaveShop, {})));
      if (goods.length === 0) list.append(el('muted', text('book-empty')));
      for (const g of goods) {
        const poor = !this.#selling && story.gold < g.price;
        const b = this.#button(`<span>${this.#itemIcon(g.item)}${escape(content.get(ItemKind, g.item).name)}${carried(world, g.item) > 0 ? ` <small>×${carried(world, g.item)}</small>` : ''}</span><i>${g.price}</i>`, () => { if (this.#pick !== g.item) { this.#pick = g.item; return; } h.send(this.#selling ? Sell : Buy, { item: g.item }); h.cue('gain'); }, { cls: `${picked === g.item ? 'on' : ''} ${poor ? 'poor' : ''}`, key: `ware-${g.item}` });
        b.addEventListener('focus', () => { this.#pick = g.item; });
        list.append(b);
      }
      if (picked !== '') {
        const price = goods.find((g) => g.item === picked)!.price;
        side.append(el('entry', this.#itemAbout(picked)));
        if (!this.#selling) for (const m of story.party) if (canWear(content, m.id, picked)) side.append(el('', `<small>${escape(this.#name(m.id))}</small> ${this.#change(world, m.id, picked) || `<small>${text('shop-same')}</small>`}`));
        side.append(this.#button(text(this.#selling ? 'shop-sell-for' : 'shop-buy-for', { n: price }), () => { h.send(this.#selling ? Sell : Buy, { item: picked }); h.cue('gain'); }, { off: !this.#selling && story.gold < price ? h.text('shop-poor') : '', key: 'deal' }));
        if (!this.#selling && story.gold < price) side.append(el('muted', text('shop-poor')));
      }
      two.append(list, side);
      box.append(tabs, el('entry', `<h3>${escape(shop.name)}</h3><small>${this.#rich(shop.say)}</small>`), two);
      return [el('shade'), box];
    });
    if (changed) (this.#over.querySelector<HTMLElement>(`button[data-key="${CSS.escape(was)}"]`) ?? this.#over.querySelector<HTMLElement>('.list button'))?.focus({ preventScroll: true });
  }

  #bookPage(world: World, tab: Tab): HTMLElement[] {
    const h = this.#h, content = h.content(), story = world.resource(Story), text = (id: string, x?: Record<string, string | number>): string => escape(h.text(id, x));
    const empty = (): HTMLElement[] => [el('muted', text('book-empty'))];
    if (tab === 'party') {
      const cards = el('cards');
      const most = content.get(CampaignKind, content.ids(CampaignKind)[0]!).partyMax;
      for (const [place, m] of story.party.entries()) {
        const c = content.get(CharacterKind, m.id), s = statsOf(content, m.id, m), worn = (id: string): string => (id === '' ? `<span class="muted">${text('slot-none')}</span>` : escape(content.get(ItemKind, id).name));
        const card = el('card', `${this.#face(m.id)}<div><h3>${escape(c.name)}</h3><small>${escape(c.title)}</small>`
          + (c.bonds.length > 0 ? `<div><span class="hearts">${'♥'.repeat(m.bond)}${'♡'.repeat(Math.max(0, c.bonds.length - m.bond))}</span> <small>${escape(c.bonds[m.bond - 1] ?? '')}${m.bond > 0 ? `. ${text(`bond-${Math.min(3, m.bond)}`)}` : ''}</small></div>` : '')
          + `${this.#bar('hp', m.hp, s.hp)}<div class="stats">${STATS.map((k) => `<span>${text(`stat-${k}`)} ${k === 'hp' ? `${m.hp}/${s.hp}` : s[k]}</span>`).join('')}</div>`
          + `<div class="worn">${[m.weapon, m.armour, m.charm].map((id) => `<span>${id === '' ? '<i class="slot"></i>' : this.#itemIcon(id)}${worn(id)}</span>`).join('')}</div><small>${abilitiesOf(content, m.id, m).map((a) => { const next = nextPractice(content, m, a), name = escape(content.get(AbilityKind, a).name); return next === 0 ? name : `<span title="${text('book-practice')}">${name} ${usesOf(m, a)}/${next}</span>`; }).join(', ')}</small><p><small>${escape(c.about)}</small></p></div>`), side = card.lastElementChild!;
        if (place >= most) side.append(el('muted', text('book-waits')));
        if (story.party.length > most && place > 1) side.append(this.#button(text('book-forward'), () => h.send(Forward, { member: m.id }), { key: `fwd-${m.id}` }));
        if (place > 0 && c.talk !== null) side.append(this.#button(text('book-talk', { name: c.name }), () => { this.book = undefined; h.send(Converse, { member: m.id }); }, { key: `talk-${m.id}` }));
        cards.append(card);
      }
      return [cards];
    }
    if (tab === 'bag') {
      if (story.bag.length === 0) return empty();
      const two = el('two'), list = el('list'), side = el('side'), picked = story.bag.some((b) => b.item === this.#pick) ? this.#pick : story.bag[0]!.item;
      for (const b of story.bag) list.append(this.#button(`${this.#itemIcon(b.item)}${escape(content.get(ItemKind, b.item).name)} <small>×${b.n}</small>`, () => { this.#pick = b.item; }, { cls: picked === b.item ? 'on' : '', key: `item-${b.item}` }));
      const it = content.get(ItemKind, picked);
      side.append(el('entry', this.#itemAbout(picked)));
      for (const m of story.party) {
        const name = this.#name(m.id);
        if (it.kind === 'use' && canLearnFrom(content, m, picked)) side.append(this.#button(text('book-learn', { name }), () => h.send(UseItem, { item: picked, member: m.id }), { key: `on-${m.id}` }));
        else if (it.kind === 'use' && it.heal > 0) side.append(this.#button(`${text('book-use', { name })} <small>${m.hp}/${statsOf(content, m.id, m).hp}</small>`, () => h.send(UseItem, { item: picked, member: m.id }), { off: m.hp >= statsOf(content, m.id, m).hp ? ' ' : '', key: `on-${m.id}` }));
        else if (canWear(content, m.id, picked)) side.append(this.#button(`${text('book-wear', { name })} <small>${this.#change(world, m.id, picked)}</small>`, () => h.send(Equip, { item: picked, member: m.id }), { key: `on-${m.id}` }));
      }
      two.append(list, side);
      return [two];
    }
    if (tab === 'journal') {
      if (story.quests.length === 0 && story.standing.length === 0) return empty();
      const quests = story.quests.map((q) => { const r = content.get(QuestKind, q.id), at = r.stages.findIndex((s) => s.id === q.stage), stage = r.stages[at]; return { done: stage?.done === true, e: el(`entry ${stage?.done ? 'done' : ''}`, `<h3>${escape(r.name)}${stage?.done ? ` <small>(${text('book-done')})</small>` : ''}</h3><p>${escape(stage?.text ?? '')}</p>`) }; }).sort((a, b) => Number(a.done) - Number(b.done)).map((x) => x.e);
      if (story.standing.length === 0) return quests;
      const people = el('entry', `<h3>${text('book-standing')}</h3>`);
      for (const f of story.standing) people.append(el('standing', `<span>${escape(content.get(FactionKind, f.id).name)} <small>${escape(rankOf(content, f.id, f.n))}</small></span>${this.#bar('hp', f.n, 100)}<small>${escape(content.get(FactionKind, f.id).about)}</small>`));
      return [...quests, people];
    }
    if (story.words.length === 0) return empty();
    const cards = el('cards');
    for (const w of story.words) { const r = content.get(WordKind, w); cards.append(el('entry', `<h3>${escape(r.name)}</h3><p>${escape(r.about)}</p>`)); }
    return [cards];
  }

  #ending(world: World): void {
    const story = world.resource(Story), h = this.#h, e = h.content().get(EndingKind, story.ending), pages = e.pages.filter((p) => holds(world, p.when));
    this.#fill(this.#over, `ending/${story.ending}/${this.#page}`, () => {
      const box = el('ending'), last = this.#page >= pages.length;
      const campaign = h.content().get(CampaignKind, h.content().ids(CampaignKind)[0]!);
      box.append(el('', escape(last ? h.text('end-the-end') : e.title), 'h1'), el('', last ? escape(campaign.title) : this.#rich(pages[this.#page]!.text), 'p'));
      box.append(last ? this.#button(escape(h.text('end-title')), () => h.leave()) : this.#button(escape(h.text('end-next')), () => { this.#page++; }));
      return [box];
    });
  }
}
