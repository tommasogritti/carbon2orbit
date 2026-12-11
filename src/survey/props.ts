// What stands on the land of "Go Find the Launch Site" in XG besides its grass and its bush: cabbage trees (tī kōuka), flax
// (harakeke), toetoe, rocks, shrubs (mānuka and gorse) and wind-shaped trees (kānuka), at most one to a cell of 12.5 m. Laid out once, for the picture (gfx3d/surveyProps.ts reads this
// table as a texture) and for the rules (model.ts: a trunk or a rock stops a bike; a shrub, a flax bush and toetoe give way and
// slow it), so what is seen is what is hit. Where each grows is the game's own, by the ground: trees in groves, along the gullies and at the bush's edge;
// flax on damp ground and along the cliff tops; toetoe on the banks; shrubs everywhere a little, thick on the steeper faces and
// round the bush; wind-shaped trees in stands; rocks on steep faces, under the cliffs and on the shore. Nothing stands on a
// hump or a bank (land.ts), and no trunk or rock where a bike that leaves one flies and comes down: a tree there is a shrub.
import { at, hash, heightAt, sstep, vnoise, wayAt, type Clear, type Land } from './land';

export const TREE = 1, FLAX = 2, TOE = 3, ROCK = 4, BUSH = 5, BIG = 6;
/** What a bike cannot be ridden through: wood and stone, a tree's trunk and a rock. The smaller plants (a shrub, a flax bush, toetoe)
 *  give way and slow it, a shrub and flax more than the grass. */
export const solid = (kind: number) => kind === TREE || kind === ROCK || kind === BIG;
export const drag = (kind: number) => (kind === BUSH || kind === FLAX ? 0.92 : 0.8);
/** Metres a cell; cells to the side of a coarse cell; how far a prop keeps from its cell's edge (nothing of it reaches over). */
export const PC = 12.5, PCC = 8, EDGE = 3;
export interface Props {
  /** Cells a side, and for each: x, z, kind + its own number 0..1, the ground's height there (-1e4: nothing stands in it). */
  n: number; data: Float32Array;
  /** The same square in cells of PC * PCC: the highest top of anything standing in each (-1e4: nothing). */
  cn: number; coarse: Float32Array;
  x0: number; z0: number; count: number[];
}
export type { Clear } from './land';

/** How tall a prop stands (m; a rock's and a shrub's is its radius), and where its top is above its foot: the picture's own figures (propTall, propTop). */
export const tall = (kind: number, s: number) => (kind === TREE ? 3.6 + 4.2 * s : kind === FLAX ? 1.5 + 0.9 * s : kind === TOE ? 1.3 + 0.9 * s : kind === ROCK ? 0.35 + 1.1 * s * s : kind === BUSH ? 0.6 + 1.3 * s : 3.6 + 2.6 * s);
export const topOf = (kind: number, s: number) => { const h = tall(kind, s); return kind === TREE ? h + 1.3 : kind === FLAX ? h * 1.55 + 0.2 : kind === TOE ? h * 1.7 + 0.2 : kind === ROCK ? h * 1.5 : kind === BUSH ? h * 2 + 0.3 : h + 1.5; };
/** How near a bike can come to a trunk or a rock (m), and how far out the body of a shrub, a flax bush or toetoe drags at it. */
export const girth = (kind: number, s: number) => (kind === TREE ? 0.55 : kind === BIG ? 0.65 : kind === ROCK ? 0.3 + 0.9 * tall(ROCK, s) : kind === FLAX ? 1.2 : kind === BUSH ? 0.3 + 0.8 * tall(BUSH, s) : 0.9);

const BUILT = new WeakMap<Land, Props>();
export function buildProps(L: Land, clear: Clear[]): Props {
  let P = BUILT.get(L); if (P) return P;
  const n = Math.round(L.box[2] / PC), cn = n / PCC, data = new Float32Array(n * n * 4), coarse = new Float32Array(cn * cn).fill(-1e4), count = [0, 0, 0, 0, 0, 0, 0], x0 = L.box[0], z0 = L.box[1];
  for (let k = 0; k < n * n; k++) data[k * 4 + 3] = -1e4;
  // the humps, by the 96 m of land each stands in: 2 on one, 1 where a bike that has left one is in the air or coming down
  // (all round a hummock, which is taken from any side; before and behind the others, which are taken across)
  const HG = 96, near = new Map<number, number[]>(); L.humps.forEach((h, q) => { const key = Math.floor((h[1] - z0) / HG) * 4096 + Math.floor((h[0] - x0) / HG); near.set(key, [...(near.get(key) || []), q]); });
  const onHump = (x: number, z: number) => { let v = 0; const ci = Math.floor((x - x0) / HG), cj = Math.floor((z - z0) / HG);
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) for (const q of near.get((cj + b) * 4096 + ci + a) || []) { const [hx, hz, ux, uz, along, wide, , kind] = L.humps[q], dx = x - hx, dz = z - hz, u = Math.abs(dx * ux + dz * uz), w = Math.abs(-dx * uz + dz * ux);
      if (kind === 0 ? Math.hypot(u / (along + 3), w / (wide + 3)) < 1 : u < along + 3 && w < wide + 3) return 2;
      if (kind === 0 ? Math.hypot(u, w) < along + 34 : u < along + 36 && w < wide + 4) v = 1; }
    return v; };
  for (let j = 2; j < n - 2; j++) for (let i = 2; i < n - 2; i++) {
    const r1 = hash(i * 3 + 11, j * 5 + 7), r2 = hash(i * 7 + 3, j * 3 + 19), r3 = hash(i + 101, j + 57), seed = Math.min(0.999, hash(i * 13 + 5, j * 11 + 2));
    const x = x0 + i * PC + EDGE + (PC - 2 * EDGE) * r1, z = z0 + j * PC + EDGE + (PC - 2 * EDGE) * r2;
    const [h, coast, grow, wet] = at(L, x, z); if (h < 0.9 || grow > 0.9) continue;
    const sl = Math.hypot(heightAt(L, x + 3, z) - heightAt(L, x - 3, z), heightAt(L, x, z + 3) - heightAt(L, x, z - 3)) / 6; if (sl > 0.62) continue;
    if (clear.some(([cx, cz, r]) => Math.hypot(cx - x, cz - z) < r)) continue;
    if (wayAt(L, x, z) < 7) continue;                                                                                // nor on a way down taken back through a cliff's cut (grade in land.ts)
    const I = Math.min(L.n - 1, Math.max(0, Math.round((x - L.x0) / L.step))), J = Math.min(L.n - 1, Math.max(0, Math.round((z - L.z0) / L.step))), cut = Math.max(0, -L.land[(J * L.n + I) * 4 + 2]);
    const grove = vnoise(x / 190 + 31, z / 190 + 17) * 0.6 + vnoise(x / 60 + 5, z / 60 + 9) * 0.4, swathe = vnoise(x / 110 + 3, z / 110 + 44) * 0.6 + vnoise(x / 37 + 8, z / 37 + 1) * 0.4;
    const tuss = vnoise(x / 90 + 71, z / 90 + 13) * 0.6 + vnoise(x / 29 + 2, z / 29 + 6) * 0.4, stony = vnoise(x / 130 + 9, z / 130 + 27) * 0.6 + vnoise(x / 41 + 4, z / 41 + 3) * 0.4;
    const scrubby = vnoise(x / 150 + 57, z / 150 + 23) * 0.6 + vnoise(x / 45 + 13, z / 45 + 31) * 0.4, stand = vnoise(x / 240 + 5, z / 240 + 77) * 0.65 + vnoise(x / 80 + 41, z / 80 + 3) * 0.35;
    const shore = h < 4 && coast < 70, edge = grow > 0.12 ? 1 : 0; let kind = 0;
    if (shore) { if (coast > 5 && r3 < 0.22 + 0.5 * sstep(0.45, 0.65, stony)) kind = ROCK; }                              // boulders on the platform, at the cliffs' feet
    else if (cut > 1.5) { if (r3 < 0.38 && sl < 0.55) kind = ROCK; }                                                    // what has come off a face
    else if (sl > 0.45) { if (r3 < 0.3 * sstep(0.5, 0.62, stony)) kind = ROCK; }
    else if (h > 3) {
      const damp = wet > 0.6 ? 1 : 0, brow = coast > 45 && coast < 150 ? 1 : 0;
      const pt = 0.02 + 0.26 * sstep(0.58, 0.72, grove) + 0.07 * damp + 0.2 * edge;
      const pg = 0.012 + 0.22 * sstep(0.6, 0.74, stand) + 0.05 * damp;                                                 // kānuka, in stands
      const pb = 0.08 + 0.34 * sstep(0.5, 0.66, scrubby) + 0.22 * edge + 0.16 * sstep(0.18, 0.36, sl);                 // shrubs: a few everywhere, thick in their own patches, on the steeper faces and round the bush
      const pf = 0.008 + (damp || brow ? 1 : 0.16) * 0.5 * sstep(0.5, 0.62, swathe);
      const po = 0.01 + (sl > 0.12 || brow || damp ? 1 : 0.25) * 0.4 * sstep(0.54, 0.66, tuss) + 0.1 * edge;
      const pr = 0.005 + 0.14 * sstep(0.6, 0.74, stony) * sstep(0.1, 0.3, sl);
      let acc = 0; for (const [q, kd] of [[pt, TREE], [pg, BIG], [pf, FLAX], [po, TOE], [pb, BUSH], [pr, ROCK]]) { acc += q; if (r3 < acc) { kind = kd; break; } }
      if ((kind === TREE || kind === BIG) && sl > 0.4) kind = BUSH;
    }
    if (kind) { const hm = onHump(x, z); if (hm === 2 || (hm && kind === ROCK)) kind = 0; else if (hm && (kind === TREE || kind === BIG)) kind = BUSH; }
    if (!kind) continue;
    const k = (j * n + i) * 4; data[k] = x; data[k + 1] = z; data[k + 2] = kind + seed; data[k + 3] = h; count[kind]++;
    const c = Math.floor(j / PCC) * cn + Math.floor(i / PCC); coarse[c] = Math.max(coarse[c], h + topOf(kind, seed) + 0.5);
  }
  BUILT.set(L, (P = { n, data, cn, coarse, x0, z0, count })); return P;
}
/** What stands in the cell a place is in: its kind, where, its own number; kind 0 when nothing does. */
export function propAt(P: Props, x: number, z: number): [kind: number, px: number, pz: number, seed: number] {
  const i = Math.floor((x - P.x0) / PC), j = Math.floor((z - P.z0) / PC); if (i < 0 || j < 0 || i >= P.n || j >= P.n) return [0, 0, 0, 0];
  const k = (j * P.n + i) * 4; if (P.data[k + 3] < -1e3) return [0, 0, 0, 0];
  const b = P.data[k + 2], kind = Math.floor(b); return [kind, P.data[k], P.data[k + 1], b - kind];
}
