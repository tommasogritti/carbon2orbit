// What the shore of "Go Find the Launch Site" is made of, and how far up it each wave runs: the same figures the XG picture draws
// it from (gfx3d/survey.ts: sandK, swash), worked out here so that what lives on it (crabs.ts) and the prints left in it
// (prints.ts) keep to the sand and the waves that are seen. The rules do not read it. No Phaser, no WebGL.
import { at, type Land } from './land';

/** Texels a side of the noise sheet the picture is made of (gfx3d/shaders.ts: GEN_N2), tiled over the land. Its hash is of whole
 *  numbers, so it comes out the same here as on any graphics card; each texel is worked out the first time it is asked for. */
const N = 512, SHEET = [new Float32Array(N * N).fill(-1), new Float32Array(N * N).fill(-1)], A = 1597334673, B = 3812015801, C = 2798796415;
const fade = (f: number) => f * f * f * (f * (f * 6 - 15) + 10), clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), sstep = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** The gradient noise at a place in a layer (z whole), repeating every `per`. */
function grad(x: number, y: number, z: number, per: number) {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fade(fx), v = fade(fy);
  const g = (a: number, b: number) => { const q = (Math.imul((i + a) % per, A) ^ Math.imul((j + b) % per, B) ^ Math.imul(z % per, C)) >>> 0; return (((Math.imul(q, A) >>> 0) / 4294967295) * 2 - 1) * (fx - a) + (((Math.imul(q, B) >>> 0) / 4294967295) * 2 - 1) * (fy - b); };
  return (g(0, 0) * (1 - u) + g(1, 0) * u) * (1 - v) + (g(0, 1) * (1 - u) + g(1, 1) * u) * v;
}
function texel(i: number, j: number, c: 0 | 1) {
  const k = j * N + i; if (SHEET[c][k] >= 0) return SHEET[c][k];
  const x = (i + 0.5) / N, y = (j + 0.5) / N, z = c ? 0.75 : 0.5; let s = 0, a = 0.5; for (let per = 8; per <= 64; per *= 2, a /= 2) s += a * grad(x * per, y * per, z * per, per);
  return (SHEET[c][k] = Math.round(clamp(s * 0.9 + 0.5, 0, 1) * 255) / 255);
}
/** The sheet's first (c 0: n2 in the picture) or second (c 1: n2g) layer at a place on it, 0..1. */
export function sheet(u: number, v: number, c: 0 | 1) {
  const x = (u - Math.floor(u)) * N - 0.5, y = (v - Math.floor(v)) * N - 0.5, i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, w = (a: number) => (a + N) % N;
  return (texel(w(i), w(j), c) * (1 - fx) + texel(w(i + 1), w(j), c) * fx) * (1 - fy) + (texel(w(i), w(j + 1), c) * (1 - fx) + texel(w(i + 1), w(j + 1), c) * fx) * fy;
}
/** How sandy the shore is at a place h over the sea, 0 the bare platform .. 1 sand. */
export const sandK = (x: number, z: number, h: number) => sstep(0.5, 0.545, 0.62 * sheet(x / 330 + 0.2, z / 330 + 0.2, 0) + 0.38 * sheet(x / 90 + 0.6, z / 90 + 0.6, 1) + 0.07 * sstep(0.25, 1.4, h));

/** What a place on the shore has to do with the waves: its height (m), where it lies in their train, and how open it is to the swell. */
export interface Lap { x: number; z: number; h: number; lag: number; op: number }
const SWASH = 0.42;
export function lap(L: Land, x: number, z: number): Lap {
  const [h, cd] = at(L, x, z), a = clamp((x - L.box[0]) / L.box[2], 0, 1) * L.n - 0.5, b = clamp((z - L.box[1]) / L.box[2], 0, 1) * L.n - 0.5, i = clamp(Math.floor(a), 0, L.n - 2), j = clamp(Math.floor(b), 0, L.n - 2), fx = clamp(a - i, 0, 1), fy = clamp(b - j, 0, 1), q = j * L.n + i;
  return { x, z, h, lag: cd / 30 + sheet(x / 150, z / 150, 0) * 1.7, op: (L.sea[q] * (1 - fx) + L.sea[q + 1] * fx) * (1 - fy) + (L.sea[q + L.n] * (1 - fx) + L.sea[q + L.n + 1] * fx) * fy };
}
/** The highest any wave runs there, over the still level (m). */
export const reach = (p: Lap) => SWASH * p.op;
/** How deep a sheet of water lies over a place at a time of the picture's clock (m over the place; below zero, how far under it the sheet's edge is). */
export function sheetOver(p: Lap, t: number) {
  const X = 0.92 - (p.lag - t * 0.11), wave = Math.floor(X), s = X - wave, R = SWASH * p.op * (0.45 + 0.55 * sheet(p.x / 53 + wave * 0.37, p.z / 53 + wave * 0.61, 1));
  return R * (s < 0.12 ? Math.sqrt(s / 0.12) : Math.max(0, 1 - (s - 0.12) / 0.43)) - p.h;
}
