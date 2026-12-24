// Everything painted in one style, made when first asked for. Where a record names an image file, the file is loaded and
// takes the painting's place once it arrives; if it never does, the painting stays and the console says why.

import { type Content } from 'display-engine/content';
import { CampaignKind, LookKind, PropKind, StyleKind } from '../sim/kinds.ts';
import { type Image, Palette } from '../art/pix.ts';
import { portraitOf, sheetOf } from '../art/people.ts';
import { FRAME, frameImage, iconImage, type IconShape } from '../art/icons.ts';
import { propImage } from '../art/props.ts';
import { Textures } from '../art/ground.ts';
import { titleImage } from '../art/title.ts';

const files = new Map<string, Image | 'loading' | 'failed'>();

export class Art {
  readonly content: Content;
  readonly style: string;
  readonly palette: Palette;
  readonly textures: Textures;
  readonly #base: string;
  readonly #changed: () => void;
  readonly #images = new Map<string, Image>();
  readonly #urls = new Map<string, string>();
  constructor(content: Content, style: string, base: string, changed: () => void) {
    this.content = content; this.style = style; this.#base = base; this.#changed = changed;
    this.palette = new Palette(content.get(StyleKind, style));
    this.textures = new Textures(content, this.palette, (f) => this.#file(f));
  }
  #file(name: string): Image | undefined {
    const known = files.get(name);
    if (known === undefined) {
      files.set(name, 'loading');
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = img.width; c.height = img.height;
        const g = c.getContext('2d')!;
        g.drawImage(img, 0, 0);
        files.set(name, { width: img.width, height: img.height, data: g.getImageData(0, 0, img.width, img.height).data });
        this.#changed();
      };
      img.onerror = () => { files.set(name, 'failed'); console.warn(`art: public/assets/${name} did not load, so the painted version is used`); };
      img.src = this.#base + name;
      return undefined;
    }
    return typeof known === 'string' ? undefined : known;
  }
  #make(key: string, file: string, paint: () => Image): Image {
    let i = this.#images.get(key);
    if (i === undefined) this.#images.set(key, (i = (file === '' ? undefined : this.#file(file)) ?? paint()));
    return i;
  }
  sheet(look: string): Image { const l = this.content.get(LookKind, look); return this.#make(`sheet/${look}`, l.sheet, () => sheetOf(l, this.palette)); }
  portrait(look: string): Image { const l = this.content.get(LookKind, look); return this.#make(`portrait/${look}`, l.portrait, () => portraitOf(l, this.palette)); }
  prop(prop: string, seed = 0): Image { const p = this.content.get(PropKind, prop); return this.#make(`prop/${prop}/${seed}`, p.image, () => propImage(p, this.palette, seed)); }
  #url(key: string, make: () => Image): string {
    let url = this.#urls.get(key);
    if (url === undefined) {
      const i = make(), c = document.createElement('canvas');
      c.width = i.width; c.height = i.height;
      c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(i.data), i.width, i.height), 0, 0);
      this.#urls.set(key, (url = c.toDataURL()));
    }
    return url;
  }
  /** Pictures as addresses an <img> or a style can show. */
  portraitUrl(look: string): string { return this.#url(`portrait/${look}`, () => this.portrait(look)); }
  iconUrl(shape: IconShape, color = ''): string { return this.#url(`icon/${shape}/${color}`, () => iconImage(shape, color, this.palette)); }
  /** The picture behind the title screen, or none for a campaign that names none. */
  titleUrl(): string | undefined {
    const c = this.content.get(CampaignKind, this.content.ids(CampaignKind)[0]!);
    return c.titleArt === 'none' ? undefined : this.#url('title', () => titleImage(this.palette, c.titleParty.map((l) => this.content.get(LookKind, l))));
  }
  /** The frame of a panel, or none for a plain style. */
  frame(): { url: string; size: number } | undefined { return this.palette.style.frame === 'plain' ? undefined : { url: this.#url('frame', () => frameImage(this.palette)), size: FRAME }; }
}
