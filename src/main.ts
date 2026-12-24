// The page: puts the engine, the picture and the interface together. Input becomes commands; the world is never changed
// here. `?style=` starts in an art style, and `?loop=manual` lets a check step the game itself.

import '@fontsource/vt323';
import '@fontsource/jersey-15';
import '@fontsource/pixelify-sans';
import '@fontsource/alegreya-sans';
import './client/hud.css';
import { type CompiledContent, LevelLoaded, reloadContent } from 'display-engine/content';
import { scenePlugin } from 'display-engine/scene';
import { createEngine, type ClientPlugin, type Engine } from 'display-engine/render';
import { inputPlugin } from 'display-engine/input';
import { uiPlugin } from 'display-engine/ui';
import { audioPlugin, MusicKind } from 'display-engine/audio';
import { saveSlots } from 'display-engine/save';
import { content as compiled } from '@game';
import { game } from './sim/game.ts';
import { BattleKind, CampaignKind, MapKind, StyleKind } from './sim/kinds.ts';
import { SEED } from './headless.ts';
import { Field, Fight, Hold, modeOf, Script, Story } from './sim/state.ts';
import { currentUnit } from './sim/fight.ts';
import { Art } from './client/art.ts';
import { Stage } from './client/stage.ts';
import { View } from './client/view.ts';
import { Hud } from './client/hud.ts';
import { Walker } from './client/walker.ts';

interface TestHook { ready: boolean; error?: string; warnings: string[]; engine?: Engine; ui?: typeof ui; hud?: Hud; stage?: Stage; view?: View; step?(ticks: number): void; frame?(dt: number): void; hudMode?(): string; where?(): string; unit?(): string; turns?(): number }
const hook: TestHook = { ready: false, warnings: [] };
(globalThis as { __rpg?: TestHook }).__rpg = hook;

const params = new URLSearchParams(location.search), manual = params.get('loop') === 'manual';
const gameId = compiled.ids(CampaignKind)[0] ?? 'game';
const input = inputPlugin(), saves = saveSlots({ game: gameId }), ui = uiPlugin({ input, saves }), audio = audioPlugin({ ui });

/** Arrow keys and sticks as presses that repeat, the way menus want them. */
class Repeat {
  #held = '';
  #next = 0;
  read(now: number, x: number, y: number): { x: number; y: number } {
    const key = x === 0 && y === 0 ? '' : Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : y > 0 ? 'down' : 'up';
    if (key !== this.#held) { this.#held = key; this.#next = now + 0.32; } else if (key === '' || now < this.#next) return { x: 0, y: 0 }; else this.#next = now + 0.12;
    return { x: key === 'right' ? 1 : key === 'left' ? -1 : 0, y: key === 'down' ? 1 : key === 'up' ? -1 : 0 };
  }
}

const play: ClientPlugin = {
  name: 'rpg-client',
  client(engine) {
    const base = `${import.meta.env.BASE_URL}assets/`, root = document.querySelector<HTMLElement>('#view')!;
    const styleNow = (): string => { const s = String(ui.settings.get('style')); return engine.content.has(StyleKind, s) ? s : engine.content.get(CampaignKind, engine.content.ids(CampaignKind)[0]!).style; };
    let stale = false;
    const paint = (): Art => new Art(engine.content, styleNow(), base, () => { stale = true; });
    let art = paint(), painted = engine.content.data;
    const stage = new Stage(engine.renderer, art), view = new View(stage), repeat = new Repeat(), walker = new Walker();
    const hud = new Hud({
      root, stage, world: () => engine.world, content: () => engine.content, send: (type, data, options) => engine.sim.send(type, data, options), art: () => art,
      text: (id, extra) => ui.text(id, extra), setting: (id) => ui.settings.number(id), cue: (id) => { audio.play(id); },
      leave: () => ui.menu(), pause: () => ui.pause(), reload: () => { void saves.loadGame('auto').then(() => ui.resume()); }, canReload: () => saves.has('auto'),
    });
    Object.assign(hook, {
      hud, stage, view, hudMode: () => modeOf(engine.world), where: () => { const f = engine.world.resource(Field); return `${f.map} ${f.x},${f.y}`; },
      unit: () => { const u = currentUnit(engine.world); return u === undefined ? '' : `${u.id} ${u.x},${u.y}`; }, turns: () => engine.world.resource(Fight).rounds,
    });
    hud.dress();
    // The title's picture, behind the menus. It is painted when the title first shows, and again in a new style.
    const backdrop = document.createElement('div');
    backdrop.className = 'title-art'; backdrop.hidden = true; engine.canvas.after(backdrop);
    let backdropOf: Art | undefined;
    const showTitle = (on: boolean): void => {
      if (on && backdropOf !== art) { backdropOf = art; const url = art.titleUrl(); backdrop.style.backgroundImage = url === undefined ? '' : `url(${url})`; backdrop.classList.toggle('none', url === undefined); }
      backdrop.hidden = !on || backdrop.classList.contains('none'); root.classList.toggle('at-title', !backdrop.hidden);
    };
    const restyle = (): void => { art = paint(); painted = engine.content.data; stage.restyle(art); hud.dress(); };
    const stopSettings = ui.settings.onChange((id) => { if (id === 'style') restyle(); });
    const stopLevel = engine.sim.on(LevelLoaded, () => { hud.reset(); saved = ''; });
    hook.frame = (dt) => { time += dt; lastDt = dt; engine.advance(0); hud.frame(dt, unit(), ui.state === 'play'); };
    // One dot of the interface: the picture's own dot, or a share of the width on a screen held upright.
    const unit = (): number => {
      const { clientWidth: wide, clientHeight: high } = engine.canvas;
      return (wide < high ? wide / 190 : stage.scale / (engine.canvas.width / Math.max(1, wide))) * Number(ui.settings.get('interface-scale'));
    };
    /** Changes whenever there is something worth keeping: a place, a word, a thing found, a thing done. */
    const progress = (): string => { const s = engine.world.resource(Story); return JSON.stringify([engine.world.resource(Field).map, s.flags.length, s.words.length, s.quests, s.gold, s.bag, s.party.map((m) => [m.id, m.bond, m.weapon, m.armour, m.charm])]); };
    let time = 0, held = '', heard = -1, music = '', saved = '', lastDt = 0, clicked: { x: number; y: number } | undefined;
    const onClick = (e: PointerEvent): void => { if (e.target === engine.canvas && e.button === 0) { const r = engine.canvas.getBoundingClientRect(); clicked = { x: e.clientX - r.left, y: e.clientY - r.top }; } };
    addEventListener('pointerdown', onClick);

    return {
      frameStart(dt) {
        time += dt; if (dt > 0) lastDt = dt;
        const world = engine.world, playing = ui.state === 'play';
        view.title = ui.state !== 'play' && ui.state !== 'pause';
        const on = (a: string): number => (input.pressed(a) || input.justPressed(a) ? 1 : 0), stick = input.axis2('move'), x = on('right') - on('left') || (Math.abs(stick.x) > 0.5 ? Math.sign(stick.x) : 0), y = on('down') - on('up') || (Math.abs(stick.y) > 0.5 ? -Math.sign(stick.y) : 0);
        const typing = document.activeElement instanceof HTMLInputElement;
        const step = repeat.read(time, playing && !typing ? x : 0, playing && !typing ? y : 0);
        let want = '';
        if (playing) {
          const mode = modeOf(world), accept = input.justPressed('accept'), before = hud.covering;
          hud.keys({ ...step, accept, cancel: input.justPressed('cancel'), book: input.justPressed('party'), search: input.justPressed('search'), pointer: input.pointer });
          if (clicked !== undefined && !hud.click(clicked) && mode === 'field' && !hud.covering) walker.aim(world, stage.tileAt(clicked.x, clicked.y));
          if (mode === 'field' && !hud.covering && !before) {
            if (x !== 0 || y !== 0) { walker.stop(); want = x !== 0 && (y === 0 || held === 'left' || held === 'right') ? (x > 0 ? 'right' : 'left') : y > 0 ? 'down' : 'up'; }
            else want = walker.steer(world, (type, data) => engine.sim.send(type, data));
            if (accept) walker.act((type, data) => engine.sim.send(type, data));
          } else walker.stop();
        }
        clicked = undefined;
        if (want !== held) { held = want; engine.sim.send(Hold, { dir: want }); }
      },
      overlay(frame) {
        if (painted !== engine.content.data || stale) { stale = false; restyle(); }
        view.frame(engine.world, engine.paused ? 0 : frame.alpha, time, lastDt, hud.marks());
      },
      frameEnd(dt) {
        const world = engine.world, on = ui.state === 'play' || ui.state === 'pause';
        hud.show(on);
        showTitle(ui.state === 'menu');
        if (on) hud.frame(dt, unit(), ui.state === 'play');
        if (ui.state === 'menu' && !saves.has('auto')) for (const b of root.querySelectorAll<HTMLButtonElement>('.de-ui button')) if (b.textContent === ui.text('main-continue') && !b.hidden) { b.hidden = true; b.style.display = 'none'; (b.nextElementSibling as HTMLElement | null)?.focus(); }
        const script = world.resource(Script), fight = world.resource(Fight), story = world.resource(Story);
        if (heard > world.tick) heard = world.tick;
        for (const c of script.cues) if (c.tick > heard && on) audio.play(c.id);
        heard = Math.max(heard, ...script.cues.map((c) => c.tick));
        const track = ui.state === 'menu' ? (engine.content.ids(MusicKind).includes('title') ? 'title' : '') : !on ? '' : fight.id !== '' ? engine.content.get(BattleKind, fight.id).music
          : script.music || (story.ending !== '' || world.resource(Field).map === '' ? '' : engine.content.get(MapKind, world.resource(Field).map).music);
        if (track !== music) { music = track; audio.music(track === '' ? null : track); }
        // Saves by itself whenever something has changed and the party is free to walk, never in the middle of something.
        const key = progress();
        if (ui.state === 'play' && modeOf(world) === 'field' && key !== saved && params.get('save') !== '0') { saved = key; try { saves.saveGame('auto', engine.content.get(MapKind, world.resource(Field).map).name); } catch (e) { console.warn(e); } }
      },
      restored() { hud.reset(); held = ''; walker.stop(); saved = progress(); },
      dispose() { backdrop.remove(); stopSettings(); stopLevel(); removeEventListener('pointerdown', onClick); },
    };
  },
};

async function start(): Promise<void> {
  // Fonts first, so no text is drawn in a stand-in and then moves.
  await Promise.all(['VT323', 'Jersey 15', 'Pixelify Sans', 'Alegreya Sans'].map((f) => document.fonts.load(`20px "${f}"`))).catch(() => undefined);
  const engine = await createEngine({
    canvas: document.querySelector<HTMLElement>('#view')!, content: compiled, plugins: [scenePlugin, game, saves, input, ui, audio, play],
    seed: SEED, loop: manual ? 'manual' : 'auto', assetBase: `${import.meta.env.BASE_URL}assets/`, warn: (m) => { hook.warnings.push(m); console.warn(m); },
  });
  hook.engine = engine; hook.ui = ui;
  document.title = ui.text('game-title');
  const style = params.get('style');
  if (style !== null && engine.content.has(StyleKind, style)) ui.settings.set('style', style);
  // A new game writes over the save the last one kept by itself, so it asks first.
  ui.on('new-game', () => { if (saves.has('auto')) ui.open('new-sure'); else void ui.restart(); });
  ui.on('new-game-sure', () => { void ui.restart(); });
  await ui.boot();
  if (params.get('play') === '1') await ui.restart();
  hook.step = (ticks) => engine.advance(ticks);
  if (import.meta.hot) import.meta.hot.on('display-engine:content', (data: CompiledContent) => { if (reloadContent(engine.sim, data).needsPageReload) location.reload(); });
  hook.ready = true;
}

start().catch((err: unknown) => {
  hook.error = err instanceof Error ? `${err.message}\n${err.stack ?? ''}` : String(err);
  console.error(err);
  document.querySelector('#view')!.insertAdjacentHTML('beforeend', '<p style="color:#fff;font:16px sans-serif;position:absolute;inset:40% 10%;text-align:center"></p>');
  document.querySelector('#view > p')!.textContent = `The game could not start: ${err instanceof Error ? err.message : String(err)}`;
});
