import Phaser from 'phaser';
import { S } from '../art';
import { runAll } from '../slice';
import { group, Group, hall, Prim } from './set';
import { at } from './view';
import { Atlas, Lanes, paint } from './trace';
import { signs } from './atlas';
/** The hall and its actors as pictures, for SD and HD: traced once (trace.ts) and kept for the next time the level is played. */
const RES = 4, off = new Map<string, [number, number]>();
export function atlas(): Atlas { const c = signs(), d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height); return { w: c.width, h: c.height, d: d.data }; }
const toCanvas = (d: Uint8ClampedArray, w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(d), w, h), 0, 0); return c; };
export const bgKey = (hd: boolean) => 'floor_bg' + (hd ? '_hd' : '');
/** The still hall, a few rows at a time. */
export function* background(s: Phaser.Scene, hd: boolean, lanes: Lanes): Generator<number, HTMLCanvasElement> {
  const key = bgKey(hd); if (s.textures.exists(key)) return s.textures.get(key).getSourceImage() as HTMLCanvasElement;
  const d = yield* paint(hall(), { w: 320 * RES, h: 180 * RES, x0: 0, y0: 0, res: RES }, { hd, floor: lanes, atlas: atlas() }), c = toCanvas(d, 320 * RES, 180 * RES);
  if (!s.textures.exists(key)) s.textures.addCanvas(key, c); return c;
}
/** A picture of a few solids standing at the hall's origin, with their shadow on the floor (unless `bare`): its texture, and where its corner goes from where they stand (units). */
export function sprite(s: Phaser.Scene, name: string, make: () => Prim[], hd: boolean, bare = false): { key: string; dx: number; dy: number } {
  const key = `floor_${hd ? 'hd' : 'sd'}_${bare ? 'i_' : ''}${name}`, o = off.get(key); if (o && s.textures.exists(key)) return { key, dx: o[0], dy: o[1] };
  const g: Group = group(make()), m = bare ? 0 : 0.7; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const x of [g.lo[0] - m, g.hi[0] + m]) for (const y of [bare ? g.lo[1] : 0, g.hi[1]]) for (const z of [g.lo[2] - m, g.hi[2] + m]) { const [a, b] = at(x, y, z); x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b); }
  x0 = Math.floor(x0 * RES) / RES - 0.5; y0 = Math.floor(y0 * RES) / RES - 0.5; const w = Math.ceil((x1 - x0 + 1) * RES), h = Math.ceil((y1 - y0 + 1) * RES);
  const d = runAll(paint([g], { w, h, x0, y0, res: RES }, { hd, shade: !bare, rays: 12, atlas: name.startsWith('fit') || name === 'front' || name === 'board' ? atlas() : undefined }));
  if (s.textures.exists(key)) s.textures.remove(key); s.textures.addCanvas(key, toCanvas(d, w, h)); const [ox, oy] = at(0, 0, 0); off.set(key, [x0 - ox, y0 - oy]); return { key, dx: x0 - ox, dy: y0 - oy };
}
export const SCALE = S;
