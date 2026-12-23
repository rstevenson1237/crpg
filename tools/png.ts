// PNG files with no dependency: enough to write contact sheets and to read what an image tool made.

import { deflateSync, inflateSync } from 'node:zlib';
import { type Image } from '../src/art/pix.ts';

const TABLE = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b: Uint8Array): number => { let c = 0xffffffff; for (const x of b) c = TABLE[(c ^ x) & 255]! ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

function chunk(type: string, data: Uint8Array): Buffer {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]), out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc(body), body.length + 4);
  return out;
}

export function encodePng(img: Image): Buffer {
  const { width, height } = img, raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) Buffer.from(img.data.buffer, img.data.byteOffset + y * width * 4, width * 4).copy(raw, y * (width * 4 + 1) + 1);
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', new Uint8Array())]);
}

export function decodePng(file: Uint8Array): Image {
  const b = Buffer.from(file);
  if (b.length < 33 || b.readUInt32BE(0) !== 0x89504e47) throw new Error('this is not a PNG file. Export it as PNG and try again');
  const width = b.readUInt32BE(16), height = b.readUInt32BE(20), depth = b[24]!, type = b[25]!;
  const channels = ({ 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 } as Record<number, number>)[type];
  if (depth !== 8 || channels === undefined || b[28] !== 0) throw new Error('save the PNG with 8 bits a channel and without interlacing');
  if (width * height > 64_000_000) throw new Error(`the image is ${width} by ${height}, which is larger than this tool reads`);
  const parts: Buffer[] = [];
  let plte: Buffer | undefined, trns: Buffer | undefined;
  for (let at = 8; at + 12 <= b.length;) {
    const size = b.readUInt32BE(at), name = b.toString('latin1', at + 4, at + 8), data = b.subarray(at + 8, at + 8 + size);
    if (name === 'IDAT') parts.push(data); else if (name === 'PLTE') plte = data; else if (name === 'tRNS') trns = data;
    at += size + 12;
  }
  const line = width * channels, raw = inflateSync(Buffer.concat(parts), { maxOutputLength: (line + 1) * height + 1024 });
  const px = Buffer.alloc(line * height), out = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (line + 1)]!;
    for (let i = 0; i < line; i++) {
      const v = raw[y * (line + 1) + 1 + i]!, a = i >= channels ? px[y * line + i - channels]! : 0, u = y > 0 ? px[(y - 1) * line + i]! : 0;
      const c = i >= channels && y > 0 ? px[(y - 1) * line + i - channels]! : 0;
      const pa = Math.abs(u - c), pb = Math.abs(a - c), pc = Math.abs(a + u - 2 * c);
      const add = filter === 0 ? 0 : filter === 1 ? a : filter === 2 ? u : filter === 3 ? (a + u) >> 1 : pa <= pb && pa <= pc ? a : pb <= pc ? u : c;
      px[y * line + i] = (v + add) & 255;
    }
  }
  for (let i = 0; i < width * height; i++) {
    const s = px.subarray(i * channels, i * channels + channels), o = i * 4;
    if (type === 3) { const k = s[0]!; out.set([plte![k * 3]!, plte![k * 3 + 1]!, plte![k * 3 + 2]!, trns?.[k] ?? 255], o); }
    else if (channels <= 2) out.set([s[0]!, s[0]!, s[0]!, s[1] ?? 255], o);
    else out.set([s[0]!, s[1]!, s[2]!, s[3] ?? 255], o);
  }
  return { width, height, data: out };
}

/** Every pixel repeated `k` times each way. */
export function enlarge(img: Image, k: number): Image {
  const width = img.width * k, height = img.height * k, data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = (Math.floor(y / k) * img.width + Math.floor(x / k)) * 4;
    data.set(img.data.subarray(i, i + 4), (y * width + x) * 4);
  }
  return { width, height, data };
}
