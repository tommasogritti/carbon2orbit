// The land of a `hover` level, laid out once on the CPU (as src/eyes/land.ts lays out its hill country): a height field,
// what covers the ground, the distance to every road, creek and fire break, and every oak, on a square of land. The rules
// read it (model.ts: the ground under the aircraft, the trees it must not touch), the 2D tiers paint it (view2d.ts), and the
// 3D renderer is handed the same numbers as textures (scenes/hover3d.ts), so all three agree on every hill and every tree.
//
// The country is the game's own, drawn from the video of the real flight (a field in California; the place is not named):
// a valley floor of dry, golden grass, oaks along a creek and scattered over rolling hills, a ridge to the north with a
// dirt fire break cut across its face, a power line on wooden poles, a fenced field, a water tank on a knoll, cattle.
//
// Units: metres, x east, z south, y up from sea level. The mat the aircraft starts on is the origin.

import { runAll } from '../slice';

export type V2 = [number, number];
/** One oak: where it stands, the crown's radius, the tree's height, where the crown starts (all m), and its kind: 0 a blue oak, 1 a valley oak, 2 a live oak, 3 the field's giant valley oak (its crown may spread over several cells). */
export interface Oak { x: number; z: number; r: number; h: number; hb: number; kind: number; seed: number }
/** Where things are (metres): the course's places come from the level, and the land is built round them. */
export interface LandSpec {
  seed: number; half: number;                 // the land is a square 2 × half across, centred on the mat
  field: { c: V2; r: V2 };                    // the valley floor: an ellipse, flat and open
  creek: V2[];                                // a creek with oaks along it (the course's low pass runs beside them)
  road: V2[]; firebreak: V2[];                // a dirt road out of the field; a fire break cut across the ridge
  fence: V2[];                                // a stock fence round the field
  power: V2[];                                // the power line's poles
  ridge: { z: number; h: number };            // the ridge across the north
  knolls: [number, number, number, number][]; // x, z, height, radius: rises in the land
  loneOak: [number, number, number, number, number?];  // the giant valley oak alone in the field: x, z, crown radius, height, and where its crown starts (m)
  plant?: [number, number, number, number, number?][]; // oaks the course needs where they are (an avenue along the creek): x, z, crown radius, height, where the crown starts; valley oaks, each inside its own cell
  tank: V2;                                   // a water tank on a knoll
  bales?: [number, number, number][];         // round hay bales left on the cut strip: x, z, and the heading of each one's axis (deg)
  hay?: { path: V2[]; w: number };            // a strip cut for hay: its middle line and half its width (m)
  camp: V2;                                   // where the trailers stand at the field's edge
  clear: V2[];                                // places no tree may stand within 16 m of (the course's gates, the egg)
  lane?: V2[];                                // points along the course's line: no crown within 3 m of it
}
/** A small seeded random generator. */
export function mulberry(seed: number) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const GN = 512;              // grid points along a side
export const CELL = 25;             // the oaks' grid: at most one oak to a 25 m cell, its crown inside it

export interface Land {
  spec: LandSpec; n: number; half: number; cell: number;
  hgt: Float32Array;                // n × n heights
  dist: Float32Array;               // n × n × 4: distance to the road, the creek, the fire break, the fence (m)
  cover: Uint8Array;                // n × n × 4: chaparral, the mown field, green (wet) grass, bare earth (0..255)
  oaks: Oak[];
  grid: Int32Array; gn: number;     // gn × gn cells of CELL m: the index of the oak in each, or -1
  hmin: number; hmax: number;
  h(x: number, z: number): number;
  d(x: number, z: number, k: number): number;
  c(x: number, z: number, k: number): number;
  /** The oak in the cell a point is in, if any. */
  oakAt(x: number, z: number): Oak | undefined;
  /** The oaks whose cells lie within `r` metres of a point. */
  oaksNear(x: number, z: number, r: number): Oak[];
}

export function vnoise(seed: number) {
  const P = new Uint8Array(512), r = mulberry(seed); const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) P[i] = p[i & 255];
  const g = (ix: number, iz: number) => P[(P[ix & 255] + iz) & 511] / 255;
  return (x: number, z: number) => { const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
    return (g(ix, iz) * (1 - u) + g(ix + 1, iz) * u) * (1 - v) + (g(ix, iz + 1) * (1 - u) + g(ix + 1, iz + 1) * u) * v; };
}
export function segDist(x: number, z: number, line: V2[]) {
  let d = 1e9;
  for (let i = 0; i + 1 < line.length; i++) { const [ax, az] = line[i], [bx, bz] = line[i + 1], ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez; const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (l2 || 1))); d = Math.min(d, Math.hypot(x - ax - ex * t, z - az - ez * t)); }
  return d;
}
const sst = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const BASE = 300;                   // the valley floor's height above the sea (m)

/** Build the land at once (the sims, the 2D tiers). */
export function buildLand(s: LandSpec): Land { return runAll(landSteps(s)); }
/** Build the land, yielding every few rows (slice.ts), so the XG tier's loading card keeps moving meanwhile. */
export function* landSteps(s: LandSpec): Generator<void, Land> {
  const n = GN, half = s.half, cell = (2 * half) / (n - 1), N1 = vnoise(s.seed), N2 = vnoise(s.seed + 7), N3 = vnoise(s.seed + 13);
  const fbm = (x: number, z: number, nz = N1) => nz(x, z) * 0.5 + nz(x * 2.03, z * 2.03) * 0.25 + nz(x * 4.1, z * 4.1) * 0.125 + nz(x * 8.3, z * 8.3) * 0.0625;
  const hgt = new Float32Array(n * n), dist = new Float32Array(n * n * 4), cover = new Uint8Array(n * n * 4);
  let hmax = -1e9, hmin = 1e9;
  const fieldK = (x: number, z: number) => { const ex = (x - s.field.c[0]) / s.field.r[0], ez = (z - s.field.c[1]) / s.field.r[1]; return 1 - sst(0.75, 1.15, Math.sqrt(ex * ex + ez * ez) + (N2(x / 160, z / 160) - 0.5) * 0.25); };
  // the ground: the valley floor, rolling hills round it, the ridge to the north, the knolls, the creek's bed
  for (let j = 0; j < n; j++) { if (!(j & 7)) yield; for (let i = 0; i < n; i++) {
    const x = -half + i * cell, z = -half + j * cell, k = j * n + i;
    const dr = segDist(x, z, s.road), dc = segDist(x, z, s.creek), db = segDist(x, z, s.firebreak), df = segDist(x, z, s.fence);
    let h = BASE + 22 * (fbm(x / 700, z / 700) - 0.45) * 2 + 7 * (fbm(x / 190 + 3, z / 190 + 1, N2) - 0.45) * 2;
    h += s.ridge.h * sst(s.ridge.z + 380, s.ridge.z - 120, z) * (0.82 + 0.18 * Math.sin(x / 230 + 1.3)) + 26 * sst(s.ridge.z + 200, s.ridge.z - 150, z) * (fbm(x / 120, z / 120, N3) - 0.4);
    h += 95 * sst(-340, -820, x) * (0.8 + 0.4 * N3(x / 300, z / 300)) + 105 * sst(470, 920, x) * (0.8 + 0.4 * N1(x / 260 + 5, z / 260)) + 50 * sst(380, 950, z) * (0.7 + 0.5 * N2(x / 280, z / 280 + 4));
    for (const [kx, kz, kh, kr] of s.knolls) { const d2 = (x - kx) ** 2 + (z - kz) ** 2; h += kh * Math.exp(-d2 / (2 * kr * kr)); }
    const f = fieldK(x, z); h = h * (1 - 0.88 * f) + (BASE + 1.5 * (fbm(x / 260, z / 260, N3) - 0.5) - 0.004 * (x - s.field.c[0]) + 0.006 * z) * 0.88 * f;   // the valley floor: nearly flat, falling a little towards the creek
    h += (fbm(x / 38, z / 38, N2) - 0.45) * (0.9 - 0.5 * f);                                                                   // hummocks
    // gullies down the hills' faces: ridged noise, stretched down the slope (most of the slopes face north or south here), off the valley floor
    const gl = 1 - Math.abs(2 * N3(x / 85, z / 240 + 9) - 1), hill = (1 - f) * sst(0, 1, (h - BASE - 12) / 40);
    h -= 16 * gl * gl * gl * hill;
    // a rocky crest along the ridge, with a saddle
    const crest = sst(s.ridge.z + 260, s.ridge.z - 60, z) * (1 - 0.55 * Math.exp(-(((x - 140) / 170) ** 2)));
    h += 30 * crest * (1 - Math.abs(2 * N1(x / 60 + 2, z / 45) - 1)) ** 2;
    h -= 2.2 * Math.exp(-((dc / 3.6) ** 2)) + 2.6 * Math.exp(-((dc / 9) ** 2)) + 2.5 * Math.exp(-((dc / 45) ** 2));               // the creek's cut bed, its banks and its shallow valley
    if (dr < 7) h -= 0.25 * (1 - dr / 7);
    hgt[k] = h; hmax = Math.max(hmax, h); hmin = Math.min(hmin, h);
    dist[k * 4] = dr; dist[k * 4 + 1] = dc; dist[k * 4 + 2] = db; dist[k * 4 + 3] = df;
  } }
  const at = (i: number, j: number) => hgt[Math.min(n - 1, Math.max(0, j)) * n + Math.min(n - 1, Math.max(0, i))];
  // what covers it: chaparral on the steep south faces, the mown part of the field round the mat, green grass by the creek, bare earth
  for (let j = 0; j < n; j++) { if (!(j & 15)) yield; for (let i = 0; i < n; i++) {
    const x = -half + i * cell, z = -half + j * cell, k = j * n + i;
    const sx = (at(i + 1, j) - at(i - 1, j)) / (2 * cell), sz = (at(i, j + 1) - at(i, j - 1)) / (2 * cell), slope = Math.hypot(sx, sz);
    const dr = dist[k * 4], dc = dist[k * 4 + 1], db = dist[k * 4 + 2];
    let chap = sst(0.2, 0.42, slope) * sst(-0.05, 0.12, -sz) * (0.5 + 0.8 * N3(x / 70, z / 70)) * (1 - fieldK(x, z));   // south-facing (the slope falls to the south: sz > 0 is uphill southward)
    chap *= Math.min(1, db / 10, dr / 8);
    let mown = sst(36, 20, Math.hypot(x - 4, z - 2) + (N2(x / 13, z / 13) - 0.5) * 8) * (0.8 + 0.2 * N2(x / 9, z / 9));   // cut round the mats; standing grass from some 25 m out
    if (s.hay) mown = Math.max(mown, sst(s.hay.w + 3, s.hay.w - 1, segDist(x, z, s.hay.path) + (N2(x / 21, z / 21) - 0.5) * 3) * 0.85);   // the strip cut for hay
    const green = Math.max(0, 1 - dc / 28) * (0.6 + 0.4 * N1(x / 30, z / 30)) + Math.max(0, 0.4 - slope) * 0.15 * N2(x / 90, z / 90);
    const bare = Math.max(0, Math.min(1, (3.2 - dr) / 1.2)) + Math.max(0, Math.min(1, (4.5 - db) / 1.5)) + Math.max(0, N1(x / 23, z / 23) - 0.82) * 2.5 * (1 - fieldK(x, z));
    cover[k * 4] = Math.round(255 * Math.max(0, Math.min(1, chap))); cover[k * 4 + 1] = Math.round(255 * Math.max(0, Math.min(1, mown)));
    cover[k * 4 + 2] = Math.round(255 * Math.max(0, Math.min(1, green))); cover[k * 4 + 3] = Math.round(255 * Math.max(0, Math.min(1, bare)));
  } }
  const samp = (arr: Float32Array | Uint8Array, stride: number, off: number, x: number, z: number) => {
    const u = Math.min(n - 1.001, Math.max(0, (x + half) / cell)), v = Math.min(n - 1.001, Math.max(0, (z + half) / cell)), i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, k = j * n + i;
    return (arr[k * stride + off] * (1 - fu) + arr[(k + 1) * stride + off] * fu) * (1 - fv) + (arr[(k + n) * stride + off] * (1 - fu) + arr[(k + n + 1) * stride + off] * fu) * fv;
  };
  const H = (x: number, z: number) => samp(hgt, 1, 0, x, z);
  // the oaks: one to a cell at most, its crown inside the cell. Valley oaks along the creek and the lone one in the field;
  // blue oaks scattered over the hills, thicker on the slopes that face north; live oaks, dark and round, in the gullies.
  const gn = Math.ceil((2 * half) / CELL), grid = new Int32Array(gn * gn).fill(-1), oaks: Oak[] = [], rnd = mulberry(s.seed * 31 + 5);
  const g0 = -half;
  const put = (o: Oak) => { const ci = Math.floor((o.x - g0) / CELL), cj = Math.floor((o.z - g0) / CELL); if (ci < 0 || cj < 0 || ci >= gn || cj >= gn || grid[cj * gn + ci] >= 0) return false; grid[cj * gn + ci] = oaks.length; oaks.push(o); return true; };
  const clearOf = (x: number, z: number, r: number) => {
    if (Math.hypot(x, z) < 60 + r) return false;                                       // the mat, and room round it
    if (Math.hypot(x - s.camp[0], z - s.camp[1]) < 45 + r) return false;
    for (const b of s.bales || []) if (Math.hypot(x - b[0], z - b[1]) < 8 + r) return false;
    if (s.hay && segDist(x, z, s.hay.path) < s.hay.w + r) return false;
    for (const c of s.clear) if (Math.hypot(x - c[0], z - c[1]) < 16 + r) return false;
    for (const c of s.lane || []) if (Math.hypot(x - c[0], z - c[1]) < 3 + r) return false;
    if (segDist(x, z, s.road) < 5 + r || segDist(x, z, s.power) < 9 + r || segDist(x, z, s.firebreak) < 4 + r) return false;
    return true;
  };
  // the giant: its crown spreads over the cells round it, which it takes for itself (the renderer and the rules look an oak up by any cell it reaches into)
  { const [x, z, r, h, hb] = s.loneOak, o: Oak = { x, z, r, h, hb: hb ?? 4.2, kind: 3, seed: 0.37 }, k = oaks.length; oaks.push(o);
    for (let cj = Math.floor((z - r - g0) / CELL); cj <= Math.floor((z + r - g0) / CELL); cj++) for (let ci = Math.floor((x - r - g0) / CELL); ci <= Math.floor((x + r - g0) / CELL); ci++) if (ci >= 0 && cj >= 0 && ci < gn && cj < gn) grid[cj * gn + ci] = k; }
  // the avenue: planted where the level says, each in a cell of its own
  for (const [x, z, r, h, hb] of s.plant || []) {
    const ci = Math.floor((x - g0) / CELL), cj = Math.floor((z - g0) / CELL), m = r + 0.4;
    if (x - m < g0 + ci * CELL || x + m > g0 + (ci + 1) * CELL || z - m < g0 + cj * CELL || z + m > g0 + (cj + 1) * CELL) throw new Error(`planted oak at ${x}, ${z} reaches out of its cell`);
    const hb0 = 3.0 + rnd() * 0.8;
    if (!put({ x, z, r, h, hb: hb ?? hb0, kind: 1, seed: rnd() })) throw new Error(`planted oak at ${x}, ${z}: its cell is taken`);
  }
  for (let ci = 0; ci < gn; ci++) { if (!(ci & 7)) yield; for (let cj = 0; cj < gn; cj++) {
    if (grid[cj * gn + ci] >= 0) continue;
    const cx = g0 + (ci + 0.5) * CELL, cz = g0 + (cj + 0.5) * CELL, dc = segDist(cx, cz, s.creek);
    const ii = Math.round((cx + half) / cell), jj = Math.round((cz + half) / cell);
    const sz = (at(ii, jj + 2) - at(ii, jj - 2)) / (4 * cell), slope = Math.hypot((at(ii + 2, jj) - at(ii - 2, jj)) / (4 * cell), sz);
    const fk = fieldK(cx, cz), gully = (at(ii - 5, jj) + at(ii + 5, jj) + at(ii, jj - 5) + at(ii, jj + 5)) / 4 - at(ii, jj);
    let p = 0, kind = 0;
    if (dc < 30) { p = 0.9; kind = 1; }                                                    // the creek's valley oaks, close together
    else {
      p = (0.16 + 0.5 * sst(0.04, 0.3, slope) + 0.32 * sst(0.0, 0.15, sz)) * (1 - fk) * (0.12 + 1.5 * sst(0.38, 0.68, N3(cx / 260, cz / 260)));   // in groves, with open grass between
      p += fk * (0.025 + 0.3 * sst(0.55, 0.8, N2(cx / 120, cz / 120)));                    // out in the field: a few alone, and clumps
      if (gully > 1.1 && fk < 0.5) { p += 0.45; kind = 2; }
      if (fk > 0.5 && rnd() < 0.35) kind = 1;                                                 // the field's are mostly valley oaks, broad and spreading
    }
    if (rnd() > p) continue;
    const r = kind === 1 ? 6.5 + rnd() * 4.5 : kind === 2 ? 5 + rnd() * 3.5 : 3.4 + rnd() * 3.2;
    const h = kind === 1 ? r * (1.45 + rnd() * 0.35) : kind === 2 ? r * (1.25 + rnd() * 0.3) : r * (1.5 + rnd() * 0.5);
    const m = r + 0.4, x = g0 + ci * CELL + m + rnd() * Math.max(0, CELL - 2 * m), z = g0 + cj * CELL + m + rnd() * Math.max(0, CELL - 2 * m);
    if (Math.abs(x) > half - 20 || Math.abs(z) > half - 20 || !clearOf(x, z, r)) continue;
    if (kind === 1 && dc < 30 && segDist(x, z, s.creek) < 4) continue;                    // not in the water
    put({ x, z, r, h, hb: Math.min(h * 0.3, kind === 1 ? 3.4 : 2.2) + rnd() * 0.8, kind, seed: rnd() });
  } }
  const L: Land = {
    spec: s, n, half, cell, hgt, dist, cover, oaks, grid, gn, hmin, hmax,
    h: H,
    d: (x, z, k) => samp(dist, 4, k, x, z),
    c: (x, z, k) => samp(cover, 4, k, x, z) / 255,
    oakAt(x, z) { const ci = Math.floor((x - g0) / CELL), cj = Math.floor((z - g0) / CELL); if (ci < 0 || cj < 0 || ci >= gn || cj >= gn) return undefined; const k = grid[cj * gn + ci]; return k >= 0 ? oaks[k] : undefined; },
    oaksNear(x, z, r) {
      const out: Oak[] = [], i0 = Math.floor((x - r - g0) / CELL), i1 = Math.floor((x + r - g0) / CELL), j0 = Math.floor((z - r - g0) / CELL), j1 = Math.floor((z + r - g0) / CELL);
      for (let j = Math.max(0, j0); j <= Math.min(gn - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(gn - 1, i1); i++) { const k = grid[j * gn + i]; if (k >= 0 && !out.includes(oaks[k])) out.push(oaks[k]); }
      return out;
    },
  };
  return L;
}

const visCache = new WeakMap<Land, Float32Array>();
/** How much of the sun (towards `sun`) each point of the land's grid sees past the hills, 0..1, soft at the edges: the sun
 *  does not move, so it is marched towards it over the heights once and kept. Both the 2D and the 3D tiers shade with it. */
export function hillShadow(L: Land, sun: [number, number, number]): Float32Array { return runAll(shadowSteps(L, sun)); }
/** hillShadow, yielding every few rows (slice.ts). */
export function* shadowSteps(L: Land, sun: [number, number, number]): Generator<void, Float32Array> {
  const had = visCache.get(L); if (had) return had;
  const n = L.n, cs = (2 * L.half) / (n - 1), hs = Math.hypot(sun[0], sun[2]), dx = sun[0] / hs, dz = sun[2] / hs, rise = sun[1] / hs, H = L.hgt, out = new Float32Array(n * n);
  const at = (x: number, z: number) => { const u = (x + L.half) / cs, v = (z + L.half) / cs; if (u < 0 || v < 0 || u > n - 1.001 || v > n - 1.001) return -1e9;
    const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, k = j * n + i; return (H[k] * (1 - fu) + H[k + 1] * fu) * (1 - fv) + (H[k + n] * (1 - fu) + H[k + n + 1] * fu) * fv; };
  for (let j = 0; j < n; j++) { if (!(j & 7)) yield; for (let i = 0; i < n; i++) {
    const x = -L.half + i * cs, z = -L.half + j * cs, h0 = H[j * n + i] + 0.4; let s = 1;
    for (let d = 3; d < 2600; d *= 1.11) { const th = at(x + dx * d, z + dz * d); if (th < -1e8) break; const ry = h0 + d * rise;
      s = Math.min(s, (ry - th) / (0.6 + d * 0.035)); if (s < -1 || ry > L.hmax) break; }
    out[j * n + i] = Math.max(0, Math.min(1, 0.5 + 0.5 * s));
  } }
  visCache.set(L, out); return out;
}
