// The land of "Go Find the Launch Site" in XG, laid out once for the renderer (gfx3d/survey.ts) and for the rules (model.ts).
// land.json (scripts/survey-data.mjs) holds the real ground of the Māhia Peninsula's southern tip every 25 m, from the LINZ
// 8 m elevation model of 2012: the land as it lay before anything was built on it. Here it is made four times finer (a smooth
// surface through the survey's points, with the small rises and hollows no survey holds added as noise), given a sea bed that
// shelves away from the coast, and read for what the renderer dresses it with: how far each point is from the coast, where
// water gathers, and where scrub stands. The scrub is the game's own: it fills the steep, damp gullies, as mānuka does there.
import type { SurveyTex } from '../gfx3d/engine';

export interface Raw {
  credit: string; pad: [number, number]; x0: number; z0: number; step: number; n: number; h: string;
  far: { x0: number; z0: number; step: number; n: number; h: string };
  map: Record<string, number[][]>;
}
export interface Land extends SurveyTex {
  /** Metres a texel, and the square's first sample (its north-west corner). */
  step: number; x0: number; z0: number;
  fstep: number; fx0: number; fz0: number;
  credit: string;
  /** The humps and banks the game has raised on it (humps, below). */
  humps: Hump[];
  /** How far each cell of the table is from the nearest way down taken back through a cliff's cut (grade, below; m, 1e9 where none is near). */
  way: Float32Array;
  /** How open each cell is to the swell, 0..1 (swell, below): only the picture reads it, for its surf and swash. */
  sea: Float32Array;
}
/** A place a level keeps clear: a mark, the start, the site, a flock's ground (x, z and how far round it, m). */
export type Clear = [x: number, z: number, r: number];
/** A hump or a bank: where its crest is, the way over it (a unit vector over the ground: a bank's drop is on that side), how far
 *  it reaches along that way and to each side of it (m), how high it stands (m), and which kind it is (0 a hummock, 1 a roller,
 *  2 a table, 3 a bank). */
export type Hump = [x: number, z: number, ux: number, uz: number, along: number, wide: number, h: number, kind: number];

const UP = 4, FUP = 4;
const i16 = (b64: string) => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new Int16Array(u.buffer); };
export const sstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Value noise, the same everywhere it is asked: smooth, 0..1. */
export function hash(i: number, j: number) { let h = (i * 374761393 + j * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; h ^= h >>> 16; return (h >>> 0) / 4294967295; }
export function vnoise(x: number, y: number) {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
}
/** A grid made `up` times finer: a Catmull-Rom surface through its points. */
function finer(src: Float32Array, n: number, up: number) {
  const N = n * up, out = new Float32Array(N * N), at = (i: number, j: number) => src[Math.min(n - 1, Math.max(0, j)) * n + Math.min(n - 1, Math.max(0, i))];
  const w = (t: number) => [((-t + 2) * t - 1) * t / 2, ((3 * t - 5) * t * t + 2) / 2, ((-3 * t + 4) * t + 1) * t / 2, (t - 1) * t * t / 2];
  const W = Array.from({ length: up }, (_, k) => w(k / up));
  const row = new Float32Array(4);
  for (let J = 0; J < N; J++) { const j = Math.floor(J / up), wy = W[J % up];
    for (let I = 0; I < N; I++) { const i = Math.floor(I / up), wx = W[I % up];
      for (let b = 0; b < 4; b++) row[b] = at(i - 1, j - 1 + b) * wx[0] + at(i, j - 1 + b) * wx[1] + at(i + 1, j - 1 + b) * wx[2] + at(i + 2, j - 1 + b) * wx[3];
      out[J * N + I] = row[0] * wy[0] + row[1] * wy[1] + row[2] * wy[2] + row[3] * wy[3];
    } }
  return out;
}
/** How far every cell is from the nearest cell of the other kind, in cells (a two-pass chamfer): positive where `on`. */
function coastDist(on: Uint8Array, N: number) {
  const pass = (want: number) => { const d = new Float32Array(N * N).fill(1e6);
    for (let k = 0; k < N * N; k++) if (on[k] !== want) d[k] = 0;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i; let v = d[k];
      if (i > 0) v = Math.min(v, d[k - 1] + 1); if (j > 0) { v = Math.min(v, d[k - N] + 1); if (i > 0) v = Math.min(v, d[k - N - 1] + 1.414); if (i < N - 1) v = Math.min(v, d[k - N + 1] + 1.414); } d[k] = v; }
    for (let j = N - 1; j >= 0; j--) for (let i = N - 1; i >= 0; i--) { const k = j * N + i; let v = d[k];
      if (i < N - 1) v = Math.min(v, d[k + 1] + 1); if (j < N - 1) { v = Math.min(v, d[k + N] + 1); if (i < N - 1) v = Math.min(v, d[k + N + 1] + 1.414); if (i > 0) v = Math.min(v, d[k + N - 1] + 1.414); } d[k] = v; }
    return d; };
  const inl = pass(1), out = pass(0), r = new Float32Array(N * N);
  for (let k = 0; k < N * N; k++) r[k] = on[k] ? inl[k] - 0.5 : -(out[k] - 0.5);
  return r;
}
/** How open the water is to the swell, 0..1 a cell, and the shore beside it. The swell lives in water deeper than 1.5 m. It runs
 *  in over the shallows as far as they let it, spending itself the faster the shallower the water (a metre of path in 20 cm
 *  of water costs two and a half), and no further than a bar that stands within 8 cm of the surface: it is open water within
 *  some 15 m of the deep sea, and gone by 55 m. A pool or a channel on the platform it cannot reach lies calm. Dry sand and
 *  rock beside open water take its figure, less a twentieth for each metre back from it, up to 1.5 m over the still level: the
 *  swash runs up there. Only the picture reads this (the surf, its foam and the wet sand in gfx3d/survey.ts); the rules know
 *  only the still sea. */
function swell(land: Float32Array, N: number, fs: number) {
  const NN = N * N, cost = new Float32Array(NN).fill(1e9), wt = new Float32Array(NN), out = new Float32Array(NN);
  for (let k = 0; k < NN; k++) { const d = -land[k * 4]; wt[k] = d > 0.08 ? 1 + 1.5 * (1 - sstep(0.2, 1.2, d)) : 0; if (d > 1.5) cost[k] = 0; }
  const D = fs, DD = fs * Math.SQRT2;
  const relax = (k: number, n: number, d: number) => { if (wt[n] > 0 && cost[n] + d * 0.5 * (wt[k] + wt[n]) < cost[k]) cost[k] = cost[n] + d * 0.5 * (wt[k] + wt[n]); };
  for (let it = 0; it < 3; it++) {   // (a few sweeps each way: the way round a reef can turn back on itself)
    for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i; if (wt[k] === 0 || cost[k] === 0) continue; relax(k, k - 1, D); relax(k, k - N, D); relax(k, k - N - 1, DD); relax(k, k - N + 1, DD); }
    for (let j = N - 2; j > 0; j--) for (let i = N - 2; i > 0; i--) { const k = j * N + i; if (wt[k] === 0 || cost[k] === 0) continue; relax(k, k + 1, D); relax(k, k + N, D); relax(k, k + N + 1, DD); relax(k, k + N - 1, DD); }
  }
  // water too thin to pass the swell on (a bar's top, the very edge) still takes it from the water beside it
  const fringe = (k: number) => wt[k] === 0 && land[k * 4] < 0, take = (k: number, n: number, d: number) => { if (wt[n] > 0 && cost[n] + d < cost[k]) cost[k] = cost[n] + d; };
  for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i; if (!fringe(k)) continue; take(k, k - 1, D); take(k, k + 1, D); take(k, k - N, D); take(k, k + N, D); take(k, k - N - 1, DD); take(k, k - N + 1, DD); take(k, k + N - 1, DD); take(k, k + N + 1, DD); }
  for (let k = 0; k < NN; k++) out[k] = wt[k] > 0 || fringe(k) ? 1 - sstep(15, 55, cost[k]) : 0;
  // and the dry shore beside open water (never the water of a pool it cannot reach)
  const shore = (k: number) => land[k * 4] >= 0 && land[k * 4] < 1.5, give = (k: number, n: number, d: number) => { if (out[n] - d * 0.05 > out[k]) out[k] = out[n] - d * 0.05; };
  for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i; if (!shore(k)) continue; give(k, k - 1, D); give(k, k - N, D); give(k, k - N - 1, DD); give(k, k - N + 1, DD); }
  for (let j = N - 2; j > 0; j--) for (let i = N - 2; i > 0; i--) { const k = j * N + i; if (!shore(k)) continue; give(k, k + 1, D); give(k, k + N, D); give(k, k + N + 1, DD); give(k, k + N - 1, DD); }
  return out;
}
/** A box blur, `r` cells each way. */
function blur(src: Float32Array, n: number, r: number) {
  const tmp = new Float32Array(n * n), out = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let a = Math.max(0, i - r); a <= Math.min(n - 1, i + r); a++) { s += src[j * n + a]; c++; } tmp[j * n + i] = s / c; }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let a = Math.max(0, j - r); a <= Math.min(n - 1, j + r); a++) { s += tmp[a * n + i]; c++; } out[j * n + i] = s / c; }
  return out;
}

/** Which cells of an N x N grid lie inside any of the outlines (flat x, z lists). */
function inside(polys: number[][], N: number, x0: number, z0: number, fs: number) {
  const m = new Uint8Array(N * N);
  for (const p of polys || []) { const n = p.length / 2; if (n < 3) continue; let zmin = 1e9, zmax = -1e9; for (let i = 0; i < n; i++) { zmin = Math.min(zmin, p[i * 2 + 1]); zmax = Math.max(zmax, p[i * 2 + 1]); }
    for (let J = Math.max(0, Math.ceil((zmin - z0) / fs)); J <= Math.min(N - 1, Math.floor((zmax - z0) / fs)); J++) { const z = z0 + J * fs + 0.01, xs: number[] = [];
      for (let i = 0, j = n - 1; i < n; j = i++) { const za = p[i * 2 + 1], zb = p[j * 2 + 1]; if (za > z !== zb > z) xs.push(p[i * 2] + ((z - za) / (zb - za)) * (p[j * 2] - p[i * 2])); }
      xs.sort((a, b) => a - b);
      for (let q = 0; q + 1 < xs.length; q += 2) for (let I = Math.max(0, Math.ceil((xs[q] - x0) / fs)); I <= Math.min(N - 1, Math.floor((xs[q + 1] - x0) / fs)); I++) m[J * N + I] = 1; } }
  return m;
}

/** The cliffs. The survey's samples, 25 m apart and themselves drawn from 20 m contours, round every cliff off into a slope; the
 *  map's cliff lines say where the edges are. Below each line (on the side the survey has falling) the ground is cut down: a
 *  face that drops within a few metres of the edge, and under it a bench of slumped ground that runs back out to the survey's own
 *  slope 120 m on. How much is cut is a share of what the survey has the ground falling over that distance, so a low bank stays a
 *  bank and a 100 m coast gets a 40 m wall. Returns the depth cut at each cell (m). */
function carve(h: Float32Array, N: number, x0: number, z0: number, fs: number, lines: number[][]) {
  const W = 120, cut = new Float32Array(N * N), best = new Float32Array(N * N).fill(1e9), sg = new Int32Array(N * N), par = new Float32Array(N * N);
  const H = (x: number, z: number) => { const a = Math.min(N - 1.001, Math.max(0, (x - x0) / fs)), b = Math.min(N - 1.001, Math.max(0, (z - z0) / fs)), i = Math.floor(a), j = Math.floor(b), fx = a - i, fy = b - j, q = j * N + i;
    return (h[q] * (1 - fx) + h[q + 1] * fx) * (1 - fy) + (h[q + N] * (1 - fx) + h[q + N + 1] * fx) * fy; };
  (lines || []).forEach((p, id) => {
    // the line's stretches, each with the side its ground falls to; at a corner, the two stretches' sides together
    const segs: { ax: number; az: number; dx: number; dz: number; len: number; nx: number; nz: number; s0: number }[] = []; let total = 0, lean = 0;
    for (let i = 0; i + 3 < p.length; i += 2) { const ax = p[i], az = p[i + 1], len = Math.hypot(p[i + 2] - ax, p[i + 3] - az); if (len < 0.5) continue;
      const dx = (p[i + 2] - ax) / len, dz = (p[i + 3] - az) / len, mx = ax + dx * len / 2, mz = az + dz * len / 2;
      lean += (H(mx - dz * 45, mz + dx * 45) - H(mx + dz * 45, mz - dx * 45)) * len;
      segs.push({ ax, az, dx, dz, len, nx: -dz, nz: dx, s0: total }); total += len; }
    if (!segs.length) return;
    if (lean > 0) for (const g of segs) { g.nx = -g.nx; g.nz = -g.nz; }
    const cn = segs.map((g, k) => { const o = segs[Math.max(0, k - 1)], x = g.nx + o.nx, z = g.nz + o.nz, l = Math.hypot(x, z) || 1; return [x / l, z / l]; }); cn.push([segs[segs.length - 1].nx, segs[segs.length - 1].nz]);
    const touched: number[] = [];
    segs.forEach((g, k) => {
      const bx = g.ax + g.dx * g.len, bz = g.az + g.dz * g.len, m = W + 14;
      const i0 = Math.max(0, Math.floor((Math.min(g.ax, bx) - m - x0) / fs)), i1 = Math.min(N - 1, Math.ceil((Math.max(g.ax, bx) + m - x0) / fs)), j0 = Math.max(0, Math.floor((Math.min(g.az, bz) - m - z0) / fs)), j1 = Math.min(N - 1, Math.ceil((Math.max(g.az, bz) + m - z0) / fs));
      for (let J = j0; J <= j1; J++) for (let I = i0; I <= i1; I++) { const x = x0 + I * fs - g.ax, z = z0 + J * fs - g.az, tr = x * g.dx + z * g.dz, t = Math.min(g.len, Math.max(0, tr)), ex = x - g.dx * t, ez = z - g.dz * t, d = Math.hypot(ex, ez), q = J * N + I;
        if (d >= best[q]) continue; if (best[q] > 1e8) touched.push(q);
        const n = tr < 0 ? cn[k] : tr > g.len ? cn[k + 1] : [g.nx, g.nz];
        best[q] = d; sg[q] = ex * n[0] + ez * n[1] > 0 ? k : -1; par[q] = t; }
    });
    for (const q of touched) { const k = sg[q], d0 = best[q]; best[q] = 1e9; if (k < 0) continue;
      const g = segs[k], I = q % N, x = x0 + I * fs, z = z0 + ((q - I) / N) * fs, t = par[q], px = g.ax + g.dx * t, pz = g.az + g.dz * t, along = g.s0 + t;
      const s = d0 - 11 * vnoise(x / 34 + 3, z / 34 + 8); if (s <= 0 || s >= W) continue;                               // the edge keeps no straight line
      const ux = d0 > 0.5 ? (x - px) / d0 : g.nx, uz = d0 > 0.5 ? (z - pz) / d0 : g.nz;
      const fall = H(px, pz) - H(px + ux * W, pz + uz * W), ends = sstep(0, 60, Math.min(along, total - along));        // a cliff dies away towards the ends of its line
      const D = Math.min(0.55 * fall, 46) * ends * (0.72 + 0.56 * vnoise(along / 70 + id * 7.3, 0.5)); if (D < 3) continue;
      const wf = Math.min(16, Math.max(fs, D * 0.2));
      cut[q] = Math.max(cut[q], D * (s < wf ? s / wf : Math.pow(1 - (s - wf) / (W - wf), 1.5)));
    }
  });
  // eased by a cell each way: where two stretches of a line meet, each has its own idea of the fall, and the grid's steps would show along the edge
  const soft = blur(cut, N, 1);
  for (let q = 0; q < N * N; q++) if (soft[q] > 0) { const y = h[q]; soft[q] = Math.max(0, Math.min(soft[q], y - Math.min(y, 1.5))); h[q] = y - soft[q]; }   // (never down to the sea)
  return soft;
}

/** Humps and banks. The survey's samples stand 25 m apart, so its ground rolls too evenly to throw a bike, and the hill country
 *  of the peninsula's tip is not that even: it is papa, which slumps, and its pasture stands in hummocks, benches and old banks a
 *  metre or two high. Where they are is the game's own. One is tried for in every 96 m of the land, on ground a bike rides:
 *  pasture well back from the coast, the cliffs and the scrub, not too steep, not a gully's wet floor, and clear of the places a
 *  level sends its rider to. There are four kinds: a hummock (a mound, to be taken from any side), a roller (a low ridge), a
 *  table (a ridge with a flat top a few bike lengths across), and a bank (a hollow, then a rise out of it to a lip, and a
 *  short drop behind the lip; on a slope the drop faces downhill, so it stands as a bench). Their sides are straight and stand
 *  at one in five to one in four, and they are two to three metres high, lower on steeper ground: a side has to run two of the
 *  table's cells to be a slope at all, and it is the crest a bike should leave from, not half way up a rounded side with the
 *  top still in its way. A bank's hollow is what lets its rise be that long without its lip standing that high.
 *  Their crests and upper sides are worn to the earth, as a knoll is where stock camp on it: that is how a rider tells one from far off.
 *  They are raised in the table of heights itself, each cell's share the mean of the shape over the cell (a lip finer than the
 *  table's grain would show as steps), so the rules, the picture, the shadows and the tyre marks all have them without being told. */
function raise(land: Float32Array, N: number, x0: number, z0: number, fs: number, cut: Float32Array, clear: Clear[], way: Float32Array): Hump[] {
  const out: Hump[] = [], shapes: ((u: number, v: number) => number)[] = [], wears: ((u: number, v: number) => number)[] = [], G = 96, size = (N - 1) * fs, M = Math.floor(size / G);
  const cell = (x: number, z: number) => Math.min(N - 1, Math.max(0, Math.round((z - z0) / fs))) * N + Math.min(N - 1, Math.max(0, Math.round((x - x0) / fs)));
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    const r = (q: number) => hash(i * 7 + q * 131 + 5, j * 13 + q * 17 + 3);
    const x = x0 + (i + 0.22 + 0.56 * r(1)) * G, z = z0 + (j + 0.22 + 0.56 * r(2)) * G;
    if (Math.min(x - x0, z - z0, x0 + size - x, z0 + size - z) < 310) continue;
    if (r(0) > 0.55 + 0.45 * sstep(0.3, 0.62, vnoise(x / 420 + 17, z / 420 + 5))) continue;                             // more of them in some country than in other
    const c = cell(x, z); if (land[c * 4] < 6 || land[c * 4 + 3] > 0.8) continue;
    const gx = (land[cell(x + 14, z) * 4] - land[cell(x - 14, z) * 4]) / 28, gz = (land[cell(x, z + 14) * 4] - land[cell(x, z - 14) * 4]) / 28, sl = Math.hypot(gx, gz);
    if (sl > 0.26) continue;
    const pick = r(3), kind = pick < 0.42 ? 0 : pick < 0.64 ? 1 : pick < 0.78 ? 2 : 3;
    // the way over it: along the slope where there is one (a ridge that runs down a hillside, as a rib of it does: taken across,
    // its rise is a rise, where one lying along the slope would only be a step in it), any way on level ground
    const turn = sl > 0.05 ? Math.atan2(-gx, gz) + (r(4) < 0.5 ? 1.5708 : -1.5708) + (r(9) - 0.5) * 0.6 : r(4) * 6.2832, ux = Math.sin(turn), uz = -Math.cos(turn);
    const low = Math.max(0.6, 1 - 1.4 * sl), rise = 0.2 + 0.04 * r(7);                                                    // (how steeply its sides stand)
    // f: its shape, in heights of its own (a bank's hollow is below zero); w: where it is worn bare, 0..1: its crest and the sides a rider comes at it by, which is what is seen of it from a saddle
    let along: number, wide: number, h: number, f: (u: number, v: number) => number, w: (u: number, v: number) => number;
    if (kind === 0) { const R = 12 + 2.5 * r(5), R2 = R * (0.9 + 0.2 * r(6)); h = R * rise * low; along = R; wide = R2;
      f = (u, v) => Math.max(0, 1 - Math.hypot(u / R, v / R2)); w = (u, v) => 1 - sstep(0.45, 1, Math.hypot(u / R, v / R2)); }
    else {
      wide = 14 + 14 * r(6); const e = Math.min(10, wide * 0.6), ends = (v: number) => 1 - sstep(wide - e, wide, Math.abs(v)), mid = (v: number) => 1 - sstep(0.2 * wide, 0.8 * wide, Math.abs(v));
      if (kind === 1) { const a = 12 + 2.5 * r(5); h = a * rise * low; along = a; f = (u, v) => Math.max(0, 1 - Math.abs(u) / a) * ends(v); w = (u, v) => (1 - sstep(0.45, 1, Math.abs(u) / a)) * mid(v); }
      else if (kind === 2) { const a = 11 + 2 * r(5), c = 5 + 3 * r(8); h = a * rise * low; along = a + c; f = (u, v) => Math.min(1, Math.max(0, (a + c - Math.abs(u)) / a)) * ends(v);
        w = (u, v) => (1 - sstep(c + 0.45 * a, c + a, Math.abs(u))) * mid(v); }
      else { const A = 12.5 + 2.5 * r(5), B = 8 + 2.5 * r(8), D = 10 + 2 * r(10), dip = 0.5; h = (A * (rise + 0.02) * low) / (1 + dip); along = A + D;
        f = (u, v) => (u < -A - D || u > B ? 0 : u < -A ? (-dip * (u + A + D)) / D : u < 0 ? -dip + ((1 + dip) * (u + A)) / A : 1 - u / B) * ends(v);
        w = (u, v) => sstep(-0.9 * A, -0.4 * A, u) * (1 - sstep(0.5 * B, B, u)) * mid(v); }
    }
    // the ground it would stand on, and a little more: no sea, no face, no scrub, nothing steep
    const reach = Math.max(along, wide) + 10, rc = Math.ceil(reach / fs); let ok = true;
    for (let b = -rc; b <= rc && ok; b++) for (let a = -rc; a <= rc; a++) { if (a * a + b * b > rc * rc) continue; const k = cell(x + a * fs, z + b * fs);
      if (land[k * 4] < 3 || land[k * 4 + 1] < 85 || cut[k] > 0.3 || way[k] < TRACK_EASE + 4 || land[k * 4 + 2] > 0.5 || Math.hypot(land[k * 4 + 4] - land[k * 4 - 4], land[(k + N) * 4] - land[(k - N) * 4]) / (2 * fs) > 0.42) { ok = false; break; } }
    // where a bike that leaves it comes down: no scrub there either
    for (const d of [24, 36, 48]) for (const [ax, az] of [[ux, uz], [-ux, -uz], [-uz, ux], [uz, -ux]]) if (land[cell(x + ax * d, z + az * d) * 4 + 2] > 0.8 || land[cell(x + ax * d, z + az * d) * 4] < 2) ok = false;
    if (!ok || clear.some(([cx, cz, cr]) => Math.hypot(cx - x, cz - z) < cr + reach)) continue;
    out.push([x, z, ux, uz, along, wide, h, kind]); shapes.push(f); wears.push(w);
  }
  // raised, once all are chosen (so none is judged by ground another has already changed)
  // The wear goes where the table says how wet the ground lies, as a figure below zero (-1: bare): no ground is drier than dry,
  // so the picture (landMat in gfx3d/survey.ts) and the rules (at, below) can tell the two apart, and between a worn cell and
  // its neighbours the ground reads drier and drier before it reads bare, as it is round a knoll's worn top.
  out.forEach(([x, z, ux, uz, along, wide, h], q) => { const f = shapes[q], w = wears[q], rc = Math.ceil((Math.hypot(along, wide) + fs) / fs), I0 = Math.round((x - x0) / fs), J0 = Math.round((z - z0) / fs);
    for (let J = Math.max(1, J0 - rc); J <= Math.min(N - 2, J0 + rc); J++) for (let I = Math.max(1, I0 - rc); I <= Math.min(N - 2, I0 + rc); I++) { let sum = 0, worn = 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const dx = x0 + (I + a / 3) * fs - x, dz = z0 + (J + b / 3) * fs - z, u = dx * ux + dz * uz, v = -dx * uz + dz * ux; sum += f(u, v); worn += w(u, v); }
      const k = (J * N + I) * 4; land[k] += (h * sum) / 9; worn /= 9; if (worn > 0) land[k + 3] = Math.min(land[k + 3], Math.max(land[k + 3], 0) * (1 - worn) - worn); } });
  return out;
}

/** The lands already laid out (a level played again does not wait for its land twice): one for each list of places kept clear. */
/** The ways down that the cliffs' cut (carve) closed. The cut is the game's guess, and where a track the map has goes down
 *  through a face it cut, the cut has made a wall of ground that falls to the shore gently: on the one such track, west of the
 *  site, the laser survey of 2020-21 has the ground falling 93 m to the shore and never steeper than 0.27 over 16 m, where the
 *  cut made it 0.79. So the cut is taken back along such a line, as a ramp is built: the line is given a grade no steeper than
 *  `TRACK_GRADE` (as much taken out of the ground above as is laid down below), the ground across it is brought to that grade
 *  for `TRACK_W` metres either side and eased back to its own by `TRACK_EASE`, and what stands on the land and the humps keep
 *  off it. The track itself is not drawn: near the tip the map's tracks are today's roads to the pad, and the level is set
 *  before there was a road (README.md). A track that crosses no cut face is left as the survey has it. Returns how far each
 *  cell is from the nearest such line (m, 1e9 where none is near). */
export const TRACK_GRADE = 0.35, TRACK_W = 6, TRACK_EASE = 22;
function grade(h: Float32Array, cut: Float32Array, N: number, x0: number, z0: number, fs: number, tracks: number[][]) {
  const H = (x: number, z: number) => { const a = Math.min(N - 1.001, Math.max(0, (x - x0) / fs)), b = Math.min(N - 1.001, Math.max(0, (z - z0) / fs)), i = Math.floor(a), j = Math.floor(b), fx = a - i, fy = b - j, q = j * N + i;
    return (h[q] * (1 - fx) + h[q + 1] * fx) * (1 - fy) + (h[q + N] * (1 - fx) + h[q + N + 1] * fx) * fy; };
  const best = new Float32Array(N * N).fill(1e9), to = new Float32Array(N * N), r = Math.ceil(TRACK_EASE / fs);
  for (const p of tracks || []) {
    // the track's line every 3 m or so, and how far along it each point is
    const xs: number[] = [], zs: number[] = [], s: number[] = [];
    for (let i = 0; i + 3 < p.length; i += 2) { const ax = p[i], az = p[i + 1], len = Math.hypot(p[i + 2] - ax, p[i + 3] - az), m = Math.max(1, Math.ceil(len / 3));
      for (let q = xs.length ? 1 : 0; q <= m; q++) { xs.push(ax + ((p[i + 2] - ax) * q) / m); zs.push(az + ((p[i + 3] - az) * q) / m); s.push((s.length ? s[s.length - 1] : 0) + (xs.length > 1 ? len / m : 0)); } }
    const n = xs.length, inSq = (k: number) => xs[k] > x0 && zs[k] > z0 && xs[k] < x0 + (N - 1) * fs && zs[k] < z0 + (N - 1) * fs;
    let crosses = false; for (let k = 0; k < n && !crosses; k++) if (inSq(k)) { const q = Math.round((zs[k] - z0) / fs) * N + Math.round((xs[k] - x0) / fs); crosses = cut[q] > 3; }
    if (!crosses) continue;
    // the grade: the highest line under the ground and the lowest over it that are nowhere steeper than TRACK_GRADE, and halfway between them
    const g = xs.map((x, k) => H(x, zs[k])), U = g.slice(), O = g.slice();
    for (let k = 1; k < n; k++) { const d = TRACK_GRADE * (s[k] - s[k - 1]); U[k] = Math.min(U[k], U[k - 1] + d); O[k] = Math.max(O[k], O[k - 1] - d); }
    for (let k = n - 2; k >= 0; k--) { const d = TRACK_GRADE * (s[k + 1] - s[k]); U[k] = Math.min(U[k], U[k + 1] + d); O[k] = Math.max(O[k], O[k + 1] - d); }
    for (let k = 0; k < n; k++) { if (!inSq(k)) continue; const I0 = Math.round((xs[k] - x0) / fs), J0 = Math.round((zs[k] - z0) / fs), P = (U[k] + O[k]) / 2;
      for (let J = Math.max(0, J0 - r); J <= Math.min(N - 1, J0 + r); J++) for (let I = Math.max(0, I0 - r); I <= Math.min(N - 1, I0 + r); I++) {
        const d = Math.hypot(x0 + I * fs - xs[k], z0 + J * fs - zs[k]), q = J * N + I; if (d < best[q]) { best[q] = d; to[q] = P; } } }
  }
  for (let q = 0; q < N * N; q++) if (best[q] < TRACK_EASE) h[q] += (to[q] - h[q]) * (1 - sstep(TRACK_W, TRACK_EASE, best[q]));
  return best;
}
const BUILT = new WeakMap<Raw, Map<string, Land>>();
export function buildLand(raw: Raw, clear: Clear[] = []): Land {
  let by = BUILT.get(raw); if (!by) BUILT.set(raw, (by = new Map()));
  const key = clear.map((c) => c.join(',')).join(';'); let L = by.get(key); if (!L) by.set(key, (L = layOut(raw, clear))); return L;
}
/** buildLand, with the work done off the page's own thread where the browser can (a module worker, landWorker.ts), so what the
 *  page shows meanwhile keeps moving; where it cannot, here. The land is kept the same way, so a level started again has it at once. */
export async function buildLandOff(raw: Raw, clear: Clear[] = []): Promise<Land> {
  let by = BUILT.get(raw); if (!by) BUILT.set(raw, (by = new Map()));
  const key = clear.map((c) => c.join(',')).join(';'), had = by.get(key); if (had) return had;
  let L: Land;
  try {
    const w = new Worker(new URL('./landWorker.ts', import.meta.url), { type: 'module' });
    try { L = await new Promise<Land>((ok, no) => { w.onmessage = (e) => ok(e.data as Land); w.onerror = no; w.onmessageerror = no; w.postMessage({ raw, clear }); }); } finally { w.terminate(); }
  } catch { L = layOut(raw, clear); }
  by.set(key, L); return L;
}
function layOut(raw: Raw, clear: Clear[]): Land {
  const n = raw.n, N = n * UP, fs = raw.step / UP;
  const coarse = Float32Array.from(i16(raw.h), (v) => v / 10);
  // where water gathers: the ground lower than the country round it
  const wide = blur(coarse, n, 4), wetC = new Float32Array(n * n);
  for (let k = 0; k < n * n; k++) wetC[k] = Math.min(1, Math.max(0, 0.5 + (wide[k] - coarse[k]) / 16));
  const h = finer(coarse, n, UP), wet = finer(blur(wetC, n, 1), n, UP);
  const cut = carve(h, N, raw.x0, raw.z0, fs, raw.map.cliff), way = grade(h, cut, N, raw.x0, raw.z0, fs, raw.map.track);
  const on = new Uint8Array(N * N); for (let k = 0; k < N * N; k++) on[k] = h[k] > 0.4 ? 1 : 0;
  // the map's own: where bush and scrub stand today, the reefs that dry at low water, and the streams, which keep their gullies damp
  const wood = inside(raw.map.bush, N, raw.x0, raw.z0, fs), scrub = inside(raw.map.scrub, N, raw.x0, raw.z0, fs), reef = blur(Float32Array.from(inside(raw.map.rock, N, raw.x0, raw.z0, fs)), N, 3);
  for (const p of raw.map.stream || []) for (let i = 0; i + 3 < p.length; i += 2) { const ax = p[i], az = p[i + 1], bx = p[i + 2], bz = p[i + 3], len = Math.hypot(bx - ax, bz - az), m = Math.max(1, Math.ceil(len / 5));
    for (let q = 0; q <= m; q++) { const I0 = Math.round((ax + ((bx - ax) * q) / m - raw.x0) / fs), J0 = Math.round((az + ((bz - az) * q) / m - raw.z0) / fs);
      for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) { const I = I0 + a, J = J0 + b; if (I < 0 || J < 0 || I >= N || J >= N) continue; const w = 1 - Math.hypot(a, b) / 4.2; if (w > 0) wet[J * N + I] = Math.max(wet[J * N + I], 0.55 + 0.45 * w); } } }
  const wetS = blur(wet, N, 2); for (let k = 0; k < N * N; k++) wet[k] = wetS[k];                                    // the streams' damp ground fades into the slopes beside them
  // bush and scrub: the map's outlines are stepped (they were traced from a coarse picture), so they are blurred and their
  // edge broken up, and the canopy comes down to nothing at it
  const cover = new Float32Array(N * N); for (let k = 0; k < N * N; k++) cover[k] = wood[k] ? 1 : scrub[k] ? 0.62 : 0;
  const coverS = blur(blur(cover, N, 3), N, 3);
  const cd = coastDist(on, N);
  const land = new Float32Array(N * N * 4); let hmax = 0;
  for (let J = 0; J < N; J++) for (let I = 0; I < N; I++) {
    const k = J * N + I, x = raw.x0 + I * fs, z = raw.z0 + J * fs, d = cd[k] * fs; let y = h[k];
    if (!on[k]) { const o = -d; y = -(o < 150 ? 0.25 + o * 0.02 : 3.25 + (o - 150) * 0.06); y = Math.max(y, -30);     // the platform the sea has cut, then deeper water
      // a reef the map shows: awash, its tilted beds standing in bars with water lying between them, its edge the sea's and not the map's
      if (reef[k] > 0.02) { const bar = Math.sin(((x * 0.31 + z * 0.95) * 6.2832) / 34 + vnoise(x / 110, z / 110) * 5);
        y = Math.max(y, -2.9 + 2.1 * sstep(0.08, 0.6, reef[k] + 0.3 * (vnoise(x / 31, z / 31) - 0.5)) + 1.1 * vnoise(x / 61, z / 61) + 0.6 * vnoise(x / 19, z / 19) + 0.25 * vnoise(x / 5, z / 5) + 0.22 * bar); } }
    else {
      const k0 = sstep(4, 60, d);                                                                                      // nothing added at the water's edge
      y += k0 * ((vnoise(x / 95, z / 95) - 0.5) * 1.9 + (vnoise(x / 31 + 7, z / 31 + 3) - 0.5) * 0.6 + (vnoise(x / 9 + 1, z / 9 + 5) - 0.5) * 0.2);
      y = Math.max(y, 0.45);
    }
    // slope, from the coarse survey: scrub keeps to steep, damp ground, and off the cliffs and the shore
    const i = Math.min(n - 2, Math.max(1, Math.round(I / UP))), j = Math.min(n - 2, Math.max(1, Math.round(J / UP)));
    const sx = (coarse[j * n + i + 1] - coarse[j * n + i - 1]) / (2 * raw.step), sz = (coarse[(j + 1) * n + i] - coarse[(j - 1) * n + i]) / (2 * raw.step), sl = Math.hypot(sx, sz);
    const patch = vnoise(x / 260 + 11, z / 260 + 4) * 0.6 + vnoise(x / 70 + 2, z / 70 + 9) * 0.4;
    let grow = on[k] ? sstep(0.6, 0.76, wet[k] + (patch - 0.5) * 0.3) * sstep(0.1, 0.28, sl) * (1 - sstep(0.75, 1.0, sl)) * sstep(40, 110, d) * sstep(0.38, 0.5, patch + 0.25 * sz) : 0;   // more of it on the shady, south-facing sides
    grow *= 3.5 + 3 * vnoise(x / 40 + 5, z / 40 + 8);
    if (on[k] && d > 25 && coverS[k] > 0.05) { const edge = vnoise(x / 23 + 3, z / 23 + 6), fine = vnoise(x / 6.5 + 1, z / 6.5 + 2), c = coverS[k];
      const kk = sstep(0.43, 0.53, c + (edge - 0.5) * 0.55 + (fine - 0.5) * 0.22) * sstep(25, 60, d) * (1 - sstep(0.8, 1.05, sl));
      grow = Math.max(grow, kk * (c > 0.8 ? 6 + 1.6 * edge + 1.2 * fine : 3 + 1.2 * edge + 1.2 * fine)); }
    grow *= 1 - sstep(1.5, 7, cut[k]);                                                                                // nothing stands on a face
    if (cut[k] > 0 && grow < 0.3) grow = -cut[k];                                                                     // (below zero, the same number says how deep the ground was cut: the picture bares the rock by it)
    land[k * 4] = y; land[k * 4 + 1] = d; land[k * 4 + 2] = grow; land[k * 4 + 3] = wet[k];
  }
  const humps = raise(land, N, raw.x0, raw.z0, fs, cut, clear, way);
  for (let k = 0; k < N * N; k++) if (land[k * 4] > hmax) hmax = land[k * 4];
  const sea = swell(land, N, fs);
  // what grows (and, below zero, what was cut), smoothed: a lone high cell would stand as a pyramid; the picture gives the canopy its steep edge and its crowns
  { const gr = new Float32Array(N * N); for (let k = 0; k < N * N; k++) gr[k] = land[k * 4 + 2]; const gs = blur(gr, N, 1); for (let k = 0; k < N * N; k++) land[k * 4 + 2] = gs[k]; }
  // the far country: the rest of the peninsula and the coast across the bay, made finer, its high ground roughened into hill country
  const fr = raw.far, fn = fr.n * FUP, fstep = fr.step / FUP, fh = finer(Float32Array.from(i16(fr.h), (v) => v / 10), fr.n, FUP), far = new Float32Array(fn * fn); let top = hmax + 8;
  for (let J = 0; J < fn; J++) for (let I = 0; I < fn; I++) {
    const k = J * fn + I, x = fr.x0 + I * fstep, z = fr.z0 + J * fstep; let y = fh[k];
    if (y < 0.6) y = -14; else y += sstep(60, 260, y) * ((vnoise(x / 700, z / 700) - 0.5) * 26 + (vnoise(x / 230 + 3, z / 230 + 7) - 0.5) * 9);   // (low ground and the islands keep the survey's shape)
    // inside the square the far country is the square's own ground, more coarsely: where one hands over to the other they agree
    const u = (x - raw.x0) / fs, v = (z - raw.z0) / fs;
    if (u >= 0 && v >= 0 && u <= N - 1 && v <= N - 1) { let sum = 0, c = 0; const r = Math.round(fstep / fs / 2);
      for (let b = -r; b <= r; b += 2) for (let a = -r; a <= r; a += 2) { const I2 = Math.min(N - 1, Math.max(0, Math.round(u) + a)), J2 = Math.min(N - 1, Math.max(0, Math.round(v) + b)); sum += Math.max(land[(J2 * N + I2) * 4], -14); c++; }
      y = sum / c; }
    far[k] = y; if (y > top) top = y;
  }
  return {
    n: N, land, box: [raw.x0 - fs / 2, raw.z0 - fs / 2, N * fs], fn, far, fbox: [fr.x0 - fstep / 2, fr.z0 - fstep / 2, fn * fstep], hmax, top,
    step: fs, x0: raw.x0, z0: raw.z0, fstep, fx0: fr.x0, fz0: fr.z0, credit: raw.credit, humps, way, sea,
  };
}

/** What the rules ask of the land at a place: the ground's height, how far the coast is, what grows, how wet it lies, and how
 *  bare it is worn (0..1: a hump's crest). The same reading the renderer makes (gG in gfx3d/survey.ts), so the wheels stand on
 *  the ground that is drawn. */
export function at(L: Land, x: number, z: number): [h: number, coast: number, grow: number, wet: number, worn: number] {
  const size = L.box[2], u = (x - L.box[0]) / size, v = (z - L.box[1]) / size, e = Math.min(u, 1 - u, v, 1 - v), k = sstep(0, 0.04, e);
  let fh = 0;
  if (k < 1) { const a = Math.min(L.fn - 1.001, Math.max(0, (x - L.fx0) / L.fstep)), b = Math.min(L.fn - 1.001, Math.max(0, (z - L.fz0) / L.fstep)), i = Math.floor(a), j = Math.floor(b), fx = a - i, fy = b - j, q = j * L.fn + i;
    fh = (L.far[q] * (1 - fx) + L.far[q + 1] * fx) * (1 - fy) + (L.far[q + L.fn] * (1 - fx) + L.far[q + L.fn + 1] * fx) * fy; }
  if (k <= 0) return [fh, fh > 0 ? 400 : -400, 0, 0.5, 0];
  const a = Math.min(L.n - 1.001, Math.max(0, (x - L.x0) / L.step)), b = Math.min(L.n - 1.001, Math.max(0, (z - L.z0) / L.step)), i = Math.floor(a), j = Math.floor(b), fx = a - i, fy = b - j, q = (j * L.n + i) * 4, r = q + L.n * 4;
  const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy, g = (c: number) => L.land[q + c] * w00 + L.land[q + 4 + c] * w10 + L.land[r + c] * w01 + L.land[r + 4 + c] * w11;
  let h = g(0); const cut = -g(2);
  if (cut > 3 && k >= 1) { const s = L.step, sl = Math.hypot(tableH(L, x + s, z) - h, tableH(L, x, z + s) - h) / s; h += sstep(3, 8, cut) * sstep(0.7, 1.1, sl) * ledge(h + BEDX * x + BEDZ * z); }
  const w = g(3);
  return [fh * (1 - k) + h * k, g(1), Math.max(0, g(2)) * k, Math.max(0, w), Math.max(0, -w) * k];
}
/** The table's own height at a place, read between its cells. */
function tableH(L: Land, x: number, z: number) {
  const a = Math.min(L.n - 1.001, Math.max(0, (x - L.x0) / L.step)), b = Math.min(L.n - 1.001, Math.max(0, (z - L.z0) / L.step)), i = Math.floor(a), j = Math.floor(b), fx = a - i, fy = b - j, q = (j * L.n + i) * 4, r = q + L.n * 4;
  return (L.land[q] * (1 - fx) + L.land[q + 4] * fx) * (1 - fy) + (L.land[r] * (1 - fx) + L.land[r + 4] * fx) * fy;
}
/** The papa's beds: mudstone and sandstone a couple of metres thick, lying at a slight tilt (they fall to the west and a little
 *  to the north), the same everywhere on the peninsula's tip. A face cut through them (carve) does not stand smooth: the harder
 *  beds hold and the softer weather back, so it stands in ledges. The land table's cells are far too wide to hold a ledge, so
 *  the ledges are a figure worked out from the table where it is read: here for the rules, and the same in the picture (ledge
 *  in gfx3d/survey.ts), so a wheel, a rock and a sheep stand on the ledge that is drawn. How far a face's surface stands out
 *  from (or back of) its plain line (m), by where it is in the pile of beds: full where the cut is deep and the face steep. */
export const BED = 2.6, BEDX = 0.21, BEDZ = 0.1;
export function ledge(b: number) { const u = b / BED + 0.3 * Math.sin(b * 0.23) + 0.15 * Math.sin(b * 0.71 + 1.3), f = u - Math.floor(u); return BED * (sstep(0.3, 0.6, f) - f + 0.05); }
export const heightAt = (L: Land, x: number, z: number) => at(L, x, z)[0];
/** How far a place is from a way down taken back through a cliff's cut (grade; m, 1e9 where none is near): what stands on the land keeps off it. */
export function wayAt(L: Land, x: number, z: number) { const I = Math.round((x - L.x0) / L.step), J = Math.round((z - L.z0) / L.step); return I < 0 || J < 0 || I >= L.n || J >= L.n ? 1e9 : L.way[J * L.n + I]; }
/** The growth figure (at's third) past which scrub and bush stand too thick and too tall to ride through: a wall to the rules
 *  (model.ts), and where the picture's canopy stands up (canopy() in gfx3d/survey.ts, which has the same number as WALL). */
export const WALL = 1.1;
