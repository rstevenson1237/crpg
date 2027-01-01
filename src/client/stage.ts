// The picture. A map stands in a small 3D scene and is drawn straight on, so that one tile is exactly 32 by 24 pixels
// and a step of height is 12: real light and depth, with every texel a pixel. It is drawn small and shown in whole
// multiples. Nothing here reads or changes the game; the views tell it what to show.

import {
  AdditiveBlending, AmbientLight, BasicShadowMap, BufferAttribute, BufferGeometry, Color, DataTexture, DirectionalLight, Group, HalfFloatType, Mesh,
  MeshBasicMaterial, MeshLambertMaterial, NearestFilter, OrthographicCamera, PlaneGeometry, PointLight, Points, PointsMaterial, RepeatWrapping, RGBAFormat,
  Scene, ShaderMaterial, SRGBColorSpace, Vector3, WebGLRenderTarget, type Material, type WebGLRenderer,
} from 'three';
import { PropKind, TileKind } from '../sim/kinds.ts';
import { type Grid } from '../sim/map.ts';
import { type Image } from '../art/pix.ts';
import { bakeFace, bakeTop, bakeWater, facesOf, STEP_H, TILE_H, TILE_W } from '../art/ground.ts';
import { cellOf, FRAMES } from '../art/people.ts';
import { PROP_BASE } from '../art/props.ts';
import { arrowImage, FX, FX_FRAMES, fxStrip, markImage, pipsImage, roundImage } from '../art/fx.ts';
import { type Art } from './art.ts';

const PX = TILE_W, PZ = TILE_H;
/** Stretches depth and height so that the slanted view shows 24 pixels to a tile. */
const STRETCH = PZ / (PX * Math.SQRT1_2);
const LAMPS = 8;
/** The most points of rain or snow at once. */
const DROPS = 2400;
/** Lines the picture aims to have. The real number is near it, so that pixels are whole. */
const LINES = 270;
/** The fewest tiles across, for a screen held upright. */
const TILES_ACROSS = 8;

export type Facing = 'down' | 'up' | 'left' | 'right';
export interface ActorPose {
  look: string; x: number; y: number; z: number; facing: string; frame: number;
  flash?: number; ghost?: number; fallen?: boolean; hp?: number | undefined; foe?: boolean; /** A foe's poise left, and the most it has. */ poise?: [number, number] | undefined; lift?: number; grey?: boolean;
}
export interface PropPose { prop: string; x: number; y: number; z: number; back: boolean }
export interface Mark { kind: 'move' | 'range' | 'hit' | 'help' | 'cursor' | 'here' | 'cast' | 'held' | 'danger' | 'hold' | 'soon'; x: number; y: number }
/** What the hour and the weather do to a place out of doors. `fall` counts what falls, in shares of a full rain. */
export interface Sky { light: Color; fall: 'none' | 'rain' | 'snow'; amount: number; fallColor: number; fog: number; fogColor: number }
export interface Fx { id: string; kind: string; x: number; y: number; z: number; at: number }

function texture(i: Image, repeat = false): DataTexture {
  const t = new DataTexture(new Uint8Array(i.data.buffer, i.data.byteOffset, i.data.byteLength), i.width, i.height, RGBAFormat);
  t.colorSpace = SRGBColorSpace; t.minFilter = t.magFilter = NearestFilter; t.generateMipmaps = false;
  if (repeat) t.wrapS = t.wrapT = RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

/** A lit picture, in which pixels marked as glowing keep their own brightness. */
function litPicture(map: DataTexture): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ map, alphaTest: 0.5, side: 2 });
  m.onBeforeCompile = (shader) => { shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', 'if (texelGlow > 0.97 && texelGlow < 0.99) outgoingLight = max(outgoingLight, diffuseColor.rgb);\n#include <opaque_fragment>').replace('#include <map_fragment>', '#include <map_fragment>\nfloat texelGlow = texture2D(map, vMapUv).a;'); };
  return m;
}

class Quads {
  readonly pos: number[] = []; readonly uv: number[] = []; readonly nor: number[] = []; readonly index: number[] = [];
  /** Corners in the order top left, top right, bottom right, bottom left; `u v` are the picture's left, top, right, bottom. */
  add(c: readonly number[], uv: readonly [number, number, number, number], n: readonly [number, number, number]): void {
    const i = this.pos.length / 3;
    this.pos.push(...c);
    this.uv.push(uv[0], uv[1], uv[2], uv[1], uv[2], uv[3], uv[0], uv[3]);
    for (let k = 0; k < 4; k++) this.nor.push(...n);
    this.index.push(i, i + 3, i + 2, i, i + 2, i + 1);
  }
  geometry(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(this.uv), 2));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.nor), 3));
    g.setIndex(this.index);
    return g;
  }
}
/** Upright pictures are lit from halfway between the front and above, like the ground they stand on. */
const UPRIGHT: readonly [number, number, number] = [0, 0.8, 0.6];

/** An upright picture with its foot in the middle of a tile. It is moved along the view, so its foot is not cut off. `behind` settles which of two in the same row is in front. */
function upright(q: Quads, x: number, y: number, z: number, w: number, h: number, base: number, uv: readonly [number, number, number, number], behind = 0): void {
  const d = base / PZ + 0.03 - behind, l = x - w / PX / 2, r = l + w / PX, top = y + (h - base) / PZ + d, low = y - base / PZ + d, zz = z + d;
  q.add([l, top, zz, r, top, zz, r, low, zz, l, low, zz], uv, UPRIGHT);
}

interface Actor { mesh: Mesh<BufferGeometry, MeshLambertMaterial>; shadow: Mesh; key: string; w: number; h: number; base: number; frame: string; bar?: [Mesh, Mesh]; pips?: Mesh<PlaneGeometry, MeshBasicMaterial> }
interface Lamp { x: number; y: number; z: number; color: Color; size: number; seed: number }

export class Stage {
  readonly #renderer: WebGLRenderer;
  #art: Art;
  readonly #scene = new Scene();
  readonly #world = new Group();
  #map = new Group();
  readonly #things = new Group();
  readonly #camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
  #target: WebGLRenderTarget | undefined;
  readonly #sun = new DirectionalLight();
  readonly #ambient = new AmbientLight();
  readonly #points = Array.from({ length: LAMPS }, () => new PointLight());
  readonly #halos: Mesh<PlaneGeometry, MeshBasicMaterial>[] = [];
  #lamps: Lamp[] = [];
  #thingLamps: Lamp[] = [];
  readonly #actors = new Map<string, Actor>();
  #props = new Map<string, Mesh>();
  /** The props drawn now. Undefined draws them again, even when there are none. */
  #propKey: string | undefined;
  readonly #marks: Mesh<PlaneGeometry, MeshBasicMaterial>[] = [];
  readonly #fx = new Map<string, Mesh<BufferGeometry, MeshBasicMaterial>>();
  #arrow: Mesh | undefined;
  readonly #cache = new Map<string, DataTexture>();
  #grid: Grid | undefined;
  #water: DataTexture[] = [];
  #motes: Points | undefined;
  readonly #fall: Points;
  readonly #dayAmbient = new Color();
  readonly #daySun = new Color();
  /** Undefined for a place, or a game, the sky does not reach. */
  sky: Sky | undefined;
  readonly #post: ShaderMaterial;
  readonly #postScene = new Scene();
  readonly #postCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  /** Size of the small picture, and how many canvas pixels each of its pixels takes. */
  width = 480;
  height = LINES;
  scale = 1;
  #cx = 0;
  #cz = 0;
  fade = 0;
  wipe = 0;

  constructor(renderer: WebGLRenderer, art: Art) {
    this.#renderer = renderer;
    this.#art = art;
    this.#world.scale.set(1, STRETCH, STRETCH);
    this.#scene.add(this.#world, this.#sun, this.#sun.target, this.#ambient);
    this.#world.add(this.#map, this.#things, ...this.#points);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = BasicShadowMap;
    this.#sun.castShadow = true;
    this.#sun.shadow.mapSize.set(2048, 2048);
    this.#sun.shadow.bias = -0.002;
    this.#sun.shadow.normalBias = 0.05;
    const drops = new BufferGeometry();
    drops.setAttribute('position', new BufferAttribute(new Float32Array(DROPS * 3), 3));
    this.#fall = new Points(drops, new PointsMaterial({ size: 1, sizeAttenuation: false, transparent: true, depthTest: false }));
    this.#fall.frustumCulled = false; this.#fall.renderOrder = 22; this.#fall.visible = false;
    this.#world.add(this.#fall);
    this.#post = new ShaderMaterial({
      depthTest: false, depthWrite: false, toneMapped: false,
      uniforms: { map: { value: null }, size: { value: [1, 1] }, screen: { value: [1, 1] }, zoom: { value: 1 }, levels: { value: 32 }, dither: { value: 1 }, vignette: { value: 0.3 },
        haze: { value: new Color() }, hazePower: { value: 0 }, fog: { value: 0 }, fogColor: { value: new Color() }, fade: { value: 0 }, wipe: { value: 0 } },
      vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `
        uniform sampler2D map; uniform vec2 size, screen; uniform float zoom, levels, dither, vignette, hazePower, fog, fade, wipe; uniform vec3 haze, fogColor; varying vec2 at;
        float bayer(vec2 p) { p = mod(floor(p), 4.0); vec2 a = mod(p, 2.0), b = floor(p / 2.0); float x = a.x + b.x * 0.0; 
          float m = (a.x == a.y ? (a.x == 0.0 ? 0.0 : 1.0) : (a.x == 1.0 ? 2.0 : 3.0)); float n = (b.x == b.y ? (b.x == 0.0 ? 0.0 : 1.0) : (b.x == 1.0 ? 2.0 : 3.0)); return (m * 4.0 + n + 0.5) / 16.0; }
        vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0031308)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
        void main() {
          vec2 p = floor(at * screen / zoom); vec2 uv = (p + 0.5) / size;
          vec3 c = texture2D(map, uv).rgb;
          c = mix(c, haze, hazePower * smoothstep(0.35, 1.05, uv.y));
          c = mix(c, fogColor, fog);
          vec2 d = (uv - 0.5) * vec2(1.0, 0.92); c *= 1.0 - vignette * smoothstep(0.28, 0.78, length(d) * 1.25);
          c = srgb(clamp(c, 0.0, 1.0));
          float b = bayer(p); c = floor(c * (levels - 1.0) + 0.5 + (b - 0.5) * dither) / (levels - 1.0);
          float gone = max(fade, wipe); if (gone > 0.0 && b < gone * 1.03) c = vec3(0.0);
          gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
        }`,
    });
    this.#postScene.add(new Mesh(new PlaneGeometry(2, 2), this.#post));
    this.restyle(art);
  }

  // --- Style and size -----------------------------------------------------------------------------------------------

  /** Takes another art direction: every picture is painted again. */
  restyle(art: Art): void {
    this.#art = art;
    for (const t of this.#cache.values()) t.dispose();
    this.#cache.clear();
    for (const id of [...this.#actors.keys()]) this.#drop(id);
    for (const m of this.#marks) this.#world.remove(m);
    this.#marks.length = 0;
    for (const m of this.#fx.values()) this.#world.remove(m);
    this.#fx.clear();
    if (this.#arrow !== undefined) { this.#world.remove(this.#arrow); this.#arrow = undefined; }
    for (const h of this.#halos) this.#world.remove(h);
    this.#halos.length = 0;
    for (let i = 0; i < LAMPS; i++) {
      const halo = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: this.#tex('halo', () => roundImage(96, 96, 7)), blending: AdditiveBlending, transparent: true, depthTest: false, depthWrite: false }));
      halo.renderOrder = 20; halo.visible = false;
      this.#halos.push(halo); this.#world.add(halo);
    }
    const s = art.palette.style, u = this.#post.uniforms;
    u['levels']!.value = s.levels; u['dither']!.value = s.dither; u['vignette']!.value = s.vignette; (u['haze']!.value as Color).set(s.haze); u['hazePower']!.value = s.hazePower;
    if (this.#motes !== undefined) this.#world.remove(this.#motes);
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(s.moteCount * 3), 3));
    this.#motes = new Points(g, new PointsMaterial({ color: s.motes, size: 1, sizeAttenuation: false, transparent: true, opacity: 0.8, depthTest: false }));
    this.#motes.frustumCulled = false; this.#motes.renderOrder = 21;
    this.#world.add(this.#motes);
    const grid = this.#grid;
    this.#grid = undefined;
    this.#propKey = undefined;
    if (grid !== undefined) this.show(grid);
  }

  #resize(): void {
    const w = this.#renderer.domElement.width, h = this.#renderer.domElement.height;
    this.scale = Math.max(1, Math.min(Math.round(h / LINES), Math.floor(w / (TILES_ACROSS * PX))));
    const width = Math.ceil(w / this.scale / 2) * 2, height = Math.ceil(h / this.scale / 2) * 2;
    if (this.#target !== undefined && width === this.width && height === this.height) return;
    this.width = width; this.height = height;
    this.#target?.dispose();
    this.#target = new WebGLRenderTarget(width, height, { type: HalfFloatType, minFilter: NearestFilter, magFilter: NearestFilter });
    Object.assign(this.#camera, { left: -width / PX / 2, right: width / PX / 2, top: height / PX / 2, bottom: -height / PX / 2 });
    this.#camera.updateProjectionMatrix();
    this.#post.uniforms['map']!.value = this.#target.texture;
    this.#post.uniforms['size']!.value = [width, height];
  }

  #tex(key: string, make: () => Image, repeat = false): DataTexture {
    let t = this.#cache.get(key);
    if (t === undefined) this.#cache.set(key, (t = texture(make(), repeat)));
    return t;
  }

  // --- The map ------------------------------------------------------------------------------------------------------

  get map(): string { return this.#grid?.id ?? ''; }

  show(grid: Grid): void {
    if (grid === this.#grid) return;
    this.#grid = grid;
    this.#propKey = undefined;
    this.#world.remove(this.#map);
    this.#map.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); const m = o.material as MeshLambertMaterial; if (m.userData['own']) m.map?.dispose(); m.dispose(); } });
    this.#map = new Group();
    this.#world.add(this.#map);
    const { content, textures, palette } = this.#art, s = palette.style, lit = (map: DataTexture): MeshLambertMaterial => { const m = new MeshLambertMaterial({ map, alphaTest: 0.5 }); m.userData['own'] = true; return m; };
    const add = (q: Quads, m: Material, cast: boolean): Mesh => { const mesh = new Mesh(q.geometry(), m); mesh.castShadow = cast; mesh.receiveShadow = true; mesh.frustumCulled = false; this.#map.add(mesh); return mesh; };

    const tops = new Quads(), sides = new Quads();
    const h = (x: number, y: number): number => (grid.tileId(x, y) === '' ? -3 : grid.ground(x, y)) / 2;
    for (let y = 0; y < grid.height; y++) for (let x = 0; x < grid.width; x++) {
      if (grid.tileId(x, y) === '') continue;
      const g = h(x, y), W = grid.width, H = grid.height;
      tops.add([x, g, y, x + 1, g, y, x + 1, g, y + 1, x, g, y + 1], [x / W, y / H, (x + 1) / W, (y + 1) / H], [0, 1, 0]);
      // Walls nobody sees, which still throw shadows.
      for (const [dx, dy, c] of [[-1, 0, [x, y, x, y + 1]], [1, 0, [x + 1, y + 1, x + 1, y]], [0, -1, [x + 1, y, x, y]]] as const) {
        const low = h(x + dx, y + dy);
        if (low < g) sides.add([c[0], g, c[1], c[2], g, c[3], c[2], low, c[3], c[0], low, c[1]], [0, 0, 0, 0], [dx, 0, dy]);
      }
    }
    add(tops, lit(texture(bakeTop(grid, textures, palette))), true);
    if (sides.index.length > 0) { const m = new MeshBasicMaterial({ colorWrite: false, depthWrite: false }); m.side = 2; add(sides, m, true).receiveShadow = false; }

    // The faces, packed into one picture.
    const faces = facesOf(grid).map((f) => ({ f, img: bakeFace(grid, f, textures, palette) })).sort((a, b) => b.img.height - a.img.height);
    const columns = 32, rows: number[] = [];
    faces.forEach((x, i) => { if (i % columns === 0) rows.push(x.img.height); });
    const AW = columns * TILE_W, AH = Math.max(1, rows.reduce((a, b) => a + b, 0)), atlas: Image = { width: AW, height: AH, data: new Uint8ClampedArray(AW * AH * 4) }, fq = new Quads();
    let top = 0;
    faces.forEach(({ f, img }, i) => {
      const col = i % columns;
      if (i > 0 && col === 0) top += rows[i / columns - 1]!;
      for (let y = 0; y < img.height; y++) atlas.data.set(img.data.subarray(y * TILE_W * 4, (y + 1) * TILE_W * 4), ((top + y) * AW + col * TILE_W) * 4);
      fq.add([f.x, f.high / 2, f.y + 1, f.x + 1, f.high / 2, f.y + 1, f.x + 1, f.low / 2, f.y + 1, f.x, f.low / 2, f.y + 1], [(col * TILE_W) / AW, top / AH, ((col + 1) * TILE_W) / AW, (top + img.height) / AH], [0, 0, 1]);
    });
    if (faces.length > 0) add(fq, lit(texture(atlas)), true);

    // Water: two sheets that slide over each other, a step below the banks.
    this.#water = [];
    const water = new Quads();
    let waterId = '';
    for (let y = 0; y < grid.height; y++) for (let x = 0; x < grid.width; x++) {
      const t = grid.tile(x, y);
      if (!t.water) continue;
      waterId = t.top;
      const g = h(x, y) - 0.5;
      water.add([x, g, y, x + 1, g, y, x + 1, g, y + 1, x, g, y + 1], [x / 4, y / 4, (x + 1) / 4, (y + 1) / 4], [0, 1, 0]);
    }
    if (waterId !== '') {
      const deep = texture(bakeWater(textures, waterId), true), over = texture(bakeWater(textures, waterId), true);
      this.#water = [deep, over];
      add(water, lit(deep), false);
      const m = lit(over); m.transparent = true; m.opacity = 0.45; m.depthWrite = false; m.alphaTest = 0; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2;
      add(water, m, false).renderOrder = 1;
    }

    // Trees and tables: what tiles have standing on them, one mesh for each picture.
    this.#lamps = [];
    const stand = new Map<string, Quads>();
    for (let y = 0; y < grid.height; y++) for (let x = 0; x < grid.width; x++) {
      const id = grid.tileId(x, y), prop = id === '' ? '' : content.get(TileKind, id).prop;
      if (prop === '') continue;
      const seed = (x * 7 + y * 13) % 4, key = `prop/${prop}/${seed}`, img = this.#art.prop(prop, seed);
      this.#tex(key, () => img);
      let q = stand.get(key);
      if (q === undefined) stand.set(key, (q = new Quads()));
      const nudge = content.get(PropKind, prop).shape === 'fence' ? 0 : (((x * 31 + y * 17) % 9) - 4) / PX;
      // Wide pictures reach over their neighbours' tiles, and two at one depth would flicker through each other.
      upright(q, x + 0.5 + nudge, h(x, y), y + 0.5, img.width, img.height, PROP_BASE, [0, 0, 1, 1], 0.003 * (1 + (x % 8)));
      this.#lamp(this.#lamps, prop, x, h(x, y), y, false);
    }
    for (const [key, q] of stand) add(q, litPicture(this.#cache.get(key)!), true);

    const indoor = grid.record.indoor;
    this.#ambient.color.set(indoor ? s.indoor : s.ambient);
    this.#ambient.intensity = indoor ? s.indoorPower : s.ambientPower;
    this.#sun.color.set(s.sun);
    this.#sun.intensity = indoor ? 0.35 : s.sunPower;
    const mood = new Color('#ffffff').lerp(new Color(grid.record.mood), this.#art.palette.style.mood);
    this.#ambient.color.multiply(mood); this.#sun.color.multiply(mood);
    this.#dayAmbient.copy(this.#ambient.color); this.#daySun.copy(this.#sun.color);
    this.#sun.castShadow = !indoor;
    this.#scene.background = grid.record.arena || indoor ? new Color(s.outline).multiplyScalar(0.35) : new Color(s.shadow).multiplyScalar(0.3);
  }

  #lamp(to: Lamp[], prop: string, x: number, y: number, z: number, back: boolean): void {
    const p = this.#art.content.get(PropKind, prop);
    if (p.light === '') return;
    const [r, g, b] = this.#art.palette.color(p.light), high = { lamp: 1.85, window: 0.9, hearth: 0.4, campfire: 0.4, candles: 0.5, mark: 0.2, bell: 1.4 }[p.shape as string] ?? 0.9;
    to.push({ x: x + 0.5, y: y + high, z: z + (back ? 0.2 : 0.62), color: new Color(r / 255, g / 255, b / 255).convertSRGBToLinear(), size: p.lightSize, seed: x * 3.1 + z * 7.7 });
  }

  // --- What is on it ------------------------------------------------------------------------------------------------

  /** The things that stand about. Doors and windows are hung on the wall behind them. */
  props(list: readonly PropPose[]): void {
    const key = list.map((p) => `${p.prop}@${p.x},${p.z}`).join(';');
    if (key === this.#propKey) return;
    this.#propKey = key;
    for (const m of this.#props.values()) { this.#things.remove(m); m.geometry.dispose(); (m.material as Material).dispose(); }
    this.#props = new Map();
    this.#thingLamps = [];
    list.forEach((p, i) => {
      if (this.#art.content.get(PropKind, p.prop).shape === 'none') return;
      const img = this.#art.prop(p.prop), q = new Quads();
      upright(q, p.x + 0.5, p.y, p.z + (p.back ? 0.02 : 0.5), img.width, img.height, PROP_BASE, [0, 0, 1, 1]);
      const m = new Mesh(q.geometry(), litPicture(this.#tex(`prop/${p.prop}/0`, () => img)));
      m.castShadow = !p.back;
      this.#things.add(m); this.#props.set(String(i), m);
      this.#lamp(this.#thingLamps, p.prop, p.x, p.y, p.z, p.back);
    });
  }

  #drop(id: string): void {
    const a = this.#actors.get(id);
    if (a === undefined) return;
    this.#world.remove(a.mesh, a.shadow, ...(a.bar ?? []), ...(a.pips === undefined ? [] : [a.pips]));
    a.mesh.geometry.dispose(); a.mesh.material.dispose();
    this.#actors.delete(id);
  }

  actors(list: ReadonlyMap<string, ActorPose>): void {
    for (const id of [...this.#actors.keys()]) if (!list.has(id)) this.#drop(id);
    for (const [id, p] of list) {
      let a = this.#actors.get(id);
      if (a === undefined || a.key !== p.look) {
        this.#drop(id);
        const sheet = this.#art.sheet(p.look), cell = cellOf(sheet);
        // A finer sheet from an image file still stands as tall as a painted one.
        const fine = Math.max(1, Math.round(cell.h / 56 / 1.8)), w = cell.w / fine, h = cell.h / fine, base = cell.base / fine;
        const q = new Quads();
        upright(q, 0, 0, 0, w, h, base, [0, 0, 1, 1]);
        const mesh = new Mesh(q.geometry(), litPicture(this.#tex(`sheet/${p.look}`, () => sheet)));
        mesh.castShadow = true;
        const wide = Math.min(1.6, w / 48);
        const shadow = new Mesh(new PlaneGeometry(0.8 * wide, 0.5 * wide), new MeshBasicMaterial({ map: this.#tex('shadow', () => roundImage(26, 12, 3)), color: 0, transparent: true, opacity: 0.55, depthWrite: false }));
        shadow.rotation.x = -Math.PI / 2; shadow.renderOrder = 2;
        this.#world.add(mesh, shadow);
        a = { mesh, shadow, key: p.look, w, h, base, frame: '' };
        this.#actors.set(id, a);
      }
      const row = p.facing === 'down' ? 0 : p.facing === 'up' ? 1 : 2, frame = `${row}/${p.frame}/${p.facing}`;
      if (frame !== a.frame) {
        a.frame = frame;
        const n = FRAMES.length, u0 = p.frame / n, u1 = (p.frame + 1) / n, v0 = row / 3, v1 = (row + 1) / 3, uv = a.mesh.geometry.getAttribute('uv') as BufferAttribute;
        const [l, r] = p.facing === 'left' ? [u1, u0] : [u0, u1];
        uv.setXY(0, l, v0); uv.setXY(1, r, v0); uv.setXY(2, r, v1); uv.setXY(3, l, v1);
        uv.needsUpdate = true;
      }
      const x = Math.round((p.x + 0.5) * PX) / PX, z = Math.round((p.z + 0.5) * PZ) / PZ, y = Math.round((p.y + (p.lift ?? 0)) * PZ) / PZ;
      a.mesh.position.set(x, y, z);
      a.mesh.rotation.z = p.fallen === true ? Math.PI / 2 : 0;
      if (p.fallen === true) a.mesh.position.x += 0.6;
      a.shadow.position.set(x, p.y + 0.03, z);
      a.shadow.visible = p.fallen !== true && (p.ghost ?? 0) === 0;
      const m = a.mesh.material;
      m.emissive.setScalar(p.flash ?? 0);
      m.color.setScalar(p.grey === true ? 0.55 : 1);
      m.alphaTest = 0.5;
      m.transparent = (p.ghost ?? 0) > 0; m.opacity = 1 - (p.ghost ?? 0);
      if (m.transparent) m.alphaTest = 0.01;
      this.#bar(a, p, x, y, z);
    }
  }

  #bar(a: Actor, p: ActorPose, x: number, y: number, z: number): void {
    if (a.pips !== undefined) a.pips.visible = false;
    if (p.hp === undefined) { a.bar?.forEach((m) => { m.visible = false; }); return; }
    if (a.bar === undefined) {
      const make = (color: number, order: number): Mesh => { const m = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ color, depthTest: false, transparent: true })); m.renderOrder = order; this.#world.add(m); return m; };
      a.bar = [make(0x0a0a12, 30), make(0xffffff, 31)];
    }
    const [back, fill] = a.bar, W = 20, high = y + Math.min(a.h - a.base, a.h * 0.88) / PZ + 2 / PZ, w = Math.max(1, Math.round((W - 2) * p.hp));
    back.visible = fill.visible = true;
    back.scale.set(W / PX, 4 / PZ, 1); back.position.set(x, high, z);
    fill.scale.set(w / PX, 2 / PZ, 1); fill.position.set(x - (W - 2 - w) / 2 / PX, high, z);
    if (p.poise !== undefined && p.poise[1] > 0) {
      const [left, most] = p.poise, wide = most * 6 + 1;
      if (a.pips === undefined) { a.pips = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ depthTest: false, transparent: true })); a.pips.renderOrder = 31; this.#world.add(a.pips); }
      const t = this.#tex(`pips/${left}/${most}`, () => pipsImage(left, most));
      if (a.pips.material.map !== t) { a.pips.material.map = t; a.pips.material.needsUpdate = true; }
      a.pips.visible = true; a.pips.scale.set(wide / PX, 6 / PZ, 1); a.pips.position.set(x + (wide % 2) / 2 / PX, high + 6 / PZ, z);
    }
    ((fill as Mesh).material as MeshBasicMaterial).color.set(p.foe === true ? 0xe0584c : p.hp > 0.35 ? 0x6cd078 : 0xf0b040);
  }

  marks(list: readonly Mark[], arrow: { x: number; y: number; z: number; high: number } | undefined, time: number): void {
    const grid = this.#grid!;
    list.forEach((k, i) => {
      let m = this.#marks[i];
      if (m === undefined) { m = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; this.#marks.push(m); this.#world.add(m); }
      const t = this.#tex(`mark/${k.kind}`, () => markImage(k.kind, this.#art.palette));
      if (m.material.map !== t) { m.material.map = t; m.material.needsUpdate = true; }
      m.material.opacity = k.kind === 'cursor' ? 1 : 0.72 + Math.sin(time * 4) * 0.14;
      m.renderOrder = k.kind === 'cursor' ? 5 : k.kind === 'soon' ? 4 : 3;
      m.visible = true;
      m.position.set(k.x + 0.5, grid.ground(k.x, k.y) / 2 + (k.kind === 'cursor' ? 0.05 : k.kind === 'soon' ? 0.035 : 0.02), k.y + 0.5);
    });
    for (let i = list.length; i < this.#marks.length; i++) this.#marks[i]!.visible = false;
    if (this.#arrow === undefined) {
      this.#arrow = new Mesh(new PlaneGeometry(13 / PX, 10 / PZ), new MeshBasicMaterial({ map: this.#tex('arrow', () => arrowImage(this.#art.palette)), alphaTest: 0.5, depthTest: false, transparent: true }));
      this.#arrow.renderOrder = 32; this.#world.add(this.#arrow);
    }
    this.#arrow.visible = arrow !== undefined;
    if (arrow !== undefined) this.#arrow.position.set(Math.round((arrow.x + 0.5) * PX) / PX + 0.5 / PX, Math.round((arrow.y + arrow.high) * PZ + Math.sin(time * 5) * 2) / PZ, arrow.z + 0.5);
  }

  effects(list: readonly Fx[]): void {
    const live = new Set(list.map((x) => x.id));
    for (const [id, m] of this.#fx) if (!live.has(id)) { this.#world.remove(m); m.geometry.dispose(); m.material.dispose(); this.#fx.delete(id); }
    for (const x of list) {
      let m = this.#fx.get(x.id);
      if (m === undefined) {
        m = new Mesh(new PlaneGeometry(FX / PX, FX / PZ), new MeshBasicMaterial({ map: this.#tex(`fx/${x.kind}`, () => fxStrip(x.kind, this.#art.palette)), alphaTest: 0.5, depthTest: false }));
        m.renderOrder = 25; this.#world.add(m); this.#fx.set(x.id, m);
      }
      const f = Math.min(FX_FRAMES - 1, Math.floor(x.at * FX_FRAMES)), uv = m.geometry.getAttribute('uv') as BufferAttribute;
      uv.setXY(0, f / FX_FRAMES, 0); uv.setXY(1, (f + 1) / FX_FRAMES, 0); uv.setXY(2, f / FX_FRAMES, 1); uv.setXY(3, (f + 1) / FX_FRAMES, 1);
      uv.needsUpdate = true;
      m.position.set(Math.round((x.x + 0.5) * PX) / PX, Math.round((x.y + 0.75) * PZ) / PZ, x.z + 0.5);
    }
  }

  // --- Drawing ------------------------------------------------------------------------------------------------------

  /** Points the view at a place on the map, kept inside it where the map is larger than the view. */
  look(x: number, y: number, z: number, free = false): void {
    this.#resize();
    const g = this.#grid!, hw = this.width / PX / 2, hh = this.height / PZ / 2;
    let cx = x, cz = z - y;
    if (!free) {
      cx = g.width <= hw * 2 ? g.width / 2 : Math.max(hw, Math.min(g.width - hw, cx));
      cz = g.height <= hh * 2 ? g.height / 2 - 0.6 : Math.max(hh - Math.max(0, ...Array.from({ length: g.width }, (_, i) => g.ground(i, 0))) / 2, Math.min(g.height - hh, cz));
    }
    this.#cx = Math.round(cx * PX) / PX; this.#cz = Math.round(cz * PZ) / PZ;
  }

  /** Where a place shows on the canvas, in CSS pixels. */
  screenOf(x: number, y: number, z: number): { x: number; y: number } {
    const ratio = this.#renderer.domElement.width / Math.max(1, this.#renderer.domElement.clientWidth), k = this.scale / ratio;
    return { x: ((x - this.#cx) * PX + this.width / 2) * k, y: this.#renderer.domElement.clientHeight - (this.height / 2 + (y - z + this.#cz) * PZ) * k };
  }

  /** The tile under a point of the canvas. */
  tileAt(px: number, py: number): { x: number; y: number } | undefined {
    const g = this.#grid;
    if (g === undefined) return undefined;
    const o = this.screenOf(0, 0, 0), a = this.screenOf(1, 0, 1), x = Math.floor((px - o.x) / (a.x - o.x)), row = (py - o.y) / (a.y - o.y);
    // The nearest tile to the viewer wins, as it does in the picture.
    for (let y = g.height - 1; y >= 0; y--) { const top = y - g.ground(x, y) / 2; if (g.inside(x, y) && g.tileId(x, y) !== '' && row >= top && row < top + 1) return { x, y }; }
    return undefined;
  }

  /** The light, the fog and what falls. */
  #weather(time: number): void {
    const sky = this.sky, u = this.#post.uniforms;
    this.#ambient.color.copy(this.#dayAmbient); this.#sun.color.copy(this.#daySun);
    if (sky !== undefined) { this.#ambient.color.multiply(sky.light); this.#sun.color.multiply(sky.light); (u['fogColor']!.value as Color).set(sky.fogColor); }
    u['fog']!.value = sky?.fog ?? 0;
    const falls = sky !== undefined && sky.fall !== 'none' && sky.amount > 0;
    this.#fall.visible = falls;
    if (!falls) return;
    const rain = sky.fall === 'rain', at = this.#fall.geometry.getAttribute('position') as BufferAttribute, w = this.width / PX + 2, h = this.height / PZ + 2;
    // A drop of rain is a slanted streak of points; a flake is two side by side.
    const length = rain ? 6 : 2, count = Math.min(DROPS, Math.round((rain ? 1100 : 420) * sky.amount)), wrap = (v: number, by: number): number => ((v % by) + by) % by;
    for (let i = 0; i < count; i++) {
      const drop = Math.floor(i / length), part = i % length, a = Math.abs(Math.sin(drop * 12.9898) * 43758.5453) % 1, b = Math.abs(Math.sin(drop * 78.233) * 12543.123) % 1, fast = 0.8 + (drop % 5) * 0.1;
      const sx = a * w + (rain ? -time * 3 * fast : Math.sin(time * 0.8 + drop) * 0.6 - time * 0.4), sz = b * h + time * (rain ? 15 : 1.6) * fast;
      const x = this.#cx - w / 2 + wrap(sx - this.#cx, w), z = this.#cz - h / 2 + wrap(sz - this.#cz, h);
      at.setXYZ(i, Math.round(x * PX + (rain ? Math.floor(part / 4) : part)) / PX + 0.5 / PX, 0, Math.round(z * PZ - (rain ? part : 0)) / PZ + 0.5 / PZ);
    }
    at.needsUpdate = true;
    this.#fall.geometry.setDrawRange(0, count);
    const m = this.#fall.material as PointsMaterial;
    m.color.set(sky.fallColor); m.opacity = rain ? 0.55 : 0.9;
  }

  draw(time: number, shake: number): void {
    const r = this.#renderer, s = this.#art.palette.style, indoor = this.#grid?.record.indoor === true;
    this.#resize();
    // The lamps nearest the middle of the view get the real lights.
    const lamps = [...this.#lamps, ...this.#thingLamps].map((l) => ({ l, d: (l.x - this.#cx) ** 2 + (l.z - l.y - this.#cz) ** 2 })).sort((a, b) => a.d - b.d);
    this.#points.forEach((p, i) => {
      const l = lamps[i]?.l, halo = this.#halos[i]!;
      p.visible = true;
      if (l === undefined) { p.intensity = 0; halo.visible = false; return; }
      const flicker = 1 + Math.sin(time * 7 + l.seed) * 0.05 + Math.sin(time * 13.7 + l.seed * 2) * 0.04;
      p.color.copy(l.color); p.position.set(l.x, l.y, l.z); p.distance = l.size * 1.5; p.decay = 1.1;
      p.intensity = l.size * (indoor ? 1.5 : 1) * s.lampPower * flicker;
      halo.visible = true; halo.position.set(l.x, l.y, l.z);
      const w = Math.round(l.size * 18 * (0.98 + flicker * 0.02)) / PX; halo.scale.set(w, (w * PX) / PZ, 1);
      halo.material.color.copy(l.color); halo.material.opacity = 0.2 * s.lampPower;
    });
    this.#weather(time);
    const step = Math.floor(time * 6);
    if (this.#water[0] !== undefined) { this.#water[0].offset.set(step / 256, Math.sin(time * 0.5) * 0.02); this.#water[1]!.offset.set(-step / 340 + 0.37, step / 512); }
    if (this.#motes !== undefined) {
      const at = this.#motes.geometry.getAttribute('position') as BufferAttribute, w = this.width / PX + 2, h = this.height / PZ + 2;
      for (let i = 0; i < at.count; i++) {
        const sx = i * 7.31 + Math.sin(time * 0.5 + i) * 0.5 + time * 0.12, sz = i * 3.77 - time * (0.12 + (i % 5) * 0.03);
        const x = this.#cx - w / 2 + ((((sx - this.#cx) % w) + w) % w), z = this.#cz - h / 2 + ((((sz - this.#cz) % h) + h) % h);
        at.setXYZ(i, Math.round(x * PX) / PX + 0.5 / PX, 0, Math.round(z * PZ) / PZ + 0.5 / PZ);
      }
      at.needsUpdate = true;
      (this.#motes.material as PointsMaterial).opacity = 0.55 + Math.sin(time * 2) * 0.25;
    }
    const jolt = shake > 0 ? Math.round(Math.sin(time * 71) * 2 * Math.min(1, shake * 2)) : 0;
    const tx = this.#cx + jolt / PX, tz = this.#cz * STRETCH;
    this.#camera.position.set(tx, 80, tz + 80);
    this.#camera.lookAt(tx, 0, tz);
    const half = Math.max(this.width / PX, this.height / PZ) * 0.62 + 4, c = this.#sun.shadow.camera;
    if (c.right !== half) { Object.assign(c, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 90 }); c.updateProjectionMatrix(); }
    const sun = new Vector3().copy(s.sunFrom as unknown as Vector3).normalize().multiplyScalar(45), sx = Math.round(this.#cx), sz = Math.round(this.#cz) * STRETCH;
    this.#sun.target.position.set(sx, 0, sz); this.#sun.position.set(sx, 0, sz).add(sun);

    const was = r.getRenderTarget(), auto = r.autoClear;
    r.autoClear = true;
    r.shadowMap.enabled = true; r.shadowMap.type = BasicShadowMap; r.shadowMap.autoUpdate = true;
    r.setRenderTarget(this.#target!);
    r.render(this.#scene, this.#camera);
    r.setRenderTarget(null);
    const u = this.#post.uniforms;
    u['zoom']!.value = this.scale; u['fade']!.value = this.fade; u['wipe']!.value = this.wipe; u['screen']!.value = [r.domElement.width, r.domElement.height];
    r.render(this.#postScene, this.#postCamera);
    r.setRenderTarget(was); r.autoClear = auto;
  }
}
export { STEP_H };
