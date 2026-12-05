// The land of an `eyes` level, laid out once on the CPU (as src/drive/world.ts lays out a stretch of road): a height field
// and what covers the ground, on a grid over a square of land, with the distance to every track, stream, firebreak and
// road. The rules read it (model.ts: the ground under the camera, what will burn), the 2D tiers paint it (`paintLand`),
// and the 3D renderer is handed the same numbers as textures (`landTex`), so all three agree on every hill.
//
// The country is generic North Island hill country, the game's own: rolling pasture gone gold in summer, scrub of mānuka
// and kānuka on the steeper faces, dark bush down the gullies and along the stream, a block of plantation pine with
// straight edges, a farm track, a bulldozed firebreak on the ridge, a topdressing airstrip, a road along the valley.

type V2 = [number, number];
/** Where things are (all in metres, x east, z south). */
export interface LandSpec {
  seed: number; half: number;                                // the land is a square 2 × half across, centred on the origin
  hill: { at: V2; h: number; r: number };                    // the hill the tube is fired from
  ridge: { z: number; h: number };                           // a ridge running east and west across the north
  stream: V2[]; track: V2[]; firebreak: V2[]; road: V2[];    // polylines
  airstrip: [V2, V2];                                        // the strip's two ends
  pine: V2[];                                                // the plantation's corners
  scrub: { c: V2; r: V2 };                                   // the scrub country, an ellipse with a ragged edge
}
/** A small seeded random generator. */
export function mulberry(seed: number) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const GN = 512;               // grid points along a side

export interface Land {
  spec: LandSpec; n: number; half: number; cell: number;
  hgt: Float32Array;                 // n × n heights
  dist: Float32Array;                // n × n × 4: distance to the track, the stream, the firebreak, the road (m)
  cover: Uint8Array;                 // n × n × 4: scrub, bush, pine, airstrip (0..255)
  hmax: number;
  h(x: number, z: number): number;
  d(x: number, z: number, k: number): number;
  c(x: number, z: number, k: number): number;
  /** How readily the ground burns at a point, 0..1. */
  fuel(x: number, z: number): number;
}

function vnoise(seed: number) {
  const P = new Uint8Array(512), r = mulberry(seed); const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) P[i] = p[i & 255];
  const g = (ix: number, iz: number) => P[(P[ix & 255] + iz) & 511] / 255;
  return (x: number, z: number) => { const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
    return (g(ix, iz) * (1 - u) + g(ix + 1, iz) * u) * (1 - v) + (g(ix, iz + 1) * (1 - u) + g(ix + 1, iz + 1) * u) * v; };
}
function segDist(x: number, z: number, line: V2[]) {
  let d = 1e9;
  for (let i = 0; i + 1 < line.length; i++) { const [ax, az] = line[i], [bx, bz] = line[i + 1], ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez; const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (l2 || 1))); d = Math.min(d, Math.hypot(x - ax - ex * t, z - az - ez * t)); }
  return d;
}
function inPoly(x: number, z: number, p: V2[]) { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; }

export function buildLand(s: LandSpec): Land {
  const n = GN, half = s.half, cell = (2 * half) / (n - 1), N1 = vnoise(s.seed), N2 = vnoise(s.seed + 7), N3 = vnoise(s.seed + 13);
  const fbm = (x: number, z: number, nz = N1) => nz(x, z) * 0.5 + nz(x * 2.03, z * 2.03) * 0.25 + nz(x * 4.1, z * 4.1) * 0.125 + nz(x * 8.3, z * 8.3) * 0.0625;
  const hgt = new Float32Array(n * n), dist = new Float32Array(n * n * 4), cover = new Uint8Array(n * n * 4);
  let hmax = 0;
  // the ground: rolling hills, the hill the tube goes up from, the ridge to the north, and the stream's valley cut into them
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = -half + i * cell, z = -half + j * cell, k = j * n + i;
    const ds = segDist(x, z, s.stream), dt = segDist(x, z, s.track), db = segDist(x, z, s.firebreak), dr = segDist(x, z, s.road);
    let h = 55 + 70 * (fbm(x / 1100, z / 1100) - 0.45) * 2 + 22 * (fbm(x / 380 + 3, z / 380 + 1, N2) - 0.45) * 2 + 6 * (fbm(x / 120, z / 120, N3) - 0.45) * 2;
    const dh = Math.hypot(x - s.hill.at[0], z - s.hill.at[1]); h += s.hill.h * Math.exp(-(dh * dh) / (2 * s.hill.r * s.hill.r));
    h += s.ridge.h * Math.exp(-(((z - s.ridge.z) / 420) ** 2)) * (0.75 + 0.25 * Math.sin(x / 300));
    const valley = Math.exp(-((ds / 170) ** 2)); h = h * (1 - 0.62 * valley) + 18 * valley;            // the stream runs low between the hills
    h -= 3.5 * Math.exp(-((ds / 7) ** 2));                                                             // and in a bed of its own
    h += (fbm(x / 60, z / 60, N2) - 0.45) * 2.2;                                                       // hummocks
    if (dt < 9) h -= 0.5 * (1 - dt / 9);                                                               // the track's wheel ruts
    if (dr < 8) h = h * (1 - 0.3 * (1 - dr / 8)) + (h - 0.6) * 0.3 * (1 - dr / 8);
    hgt[k] = h; hmax = Math.max(hmax, h);
    dist[k * 4] = dt; dist[k * 4 + 1] = ds; dist[k * 4 + 2] = db; dist[k * 4 + 3] = dr;
  }
  // what covers it
  const at = (i: number, j: number) => hgt[Math.min(n - 1, Math.max(0, j)) * n + Math.min(n - 1, Math.max(0, i))];
  const [a0, a1] = s.airstrip, ax = a1[0] - a0[0], az = a1[1] - a0[1], al = Math.hypot(ax, az);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = -half + i * cell, z = -half + j * cell, k = j * n + i, h = hgt[k];
    // a gully is where the ground lies below what is round it
    let sum = 0; for (const [di, dj] of [[-6, 0], [6, 0], [0, -6], [0, 6], [-4, -4], [4, 4], [-4, 4], [4, -4]]) sum += at(i + di, j + dj);
    const gully = sum / 8 - h, ds = dist[k * 4 + 1], dt = dist[k * 4], db = dist[k * 4 + 2], dr = dist[k * 4 + 3];
    const dh = Math.hypot(x - s.hill.at[0], z - s.hill.at[1]);
    let bush = Math.max(0, Math.min(1, (gully - 1.5) / 5)) * (0.6 + 0.6 * N3(x / 90, z / 90)) + Math.max(0, 1 - ds / 70) * 0.9;
    const ex = (x - s.scrub.c[0]) / s.scrub.r[0], ez = (z - s.scrub.c[1]) / s.scrub.r[1], er = Math.sqrt(ex * ex + ez * ez) + (N2(x / 140, z / 140) - 0.5) * 0.55;
    let scrub = Math.max(0, Math.min(1, (1.05 - er) * 4)) * (0.75 + 0.35 * N1(x / 45, z / 45));
    scrub += Math.max(0, N2(x / 210 + 9, z / 210) - 0.66) * 3 * (1 - Math.min(1, dh / 900));              // and patches of it on the other faces
    let pine = inPoly(x, z, s.pine) ? 1 : 0;
    const u = ((x - a0[0]) * ax + (z - a0[1]) * az) / al, v = Math.abs((x - a0[0]) * -az + (z - a0[1]) * ax) / al, strip = u > 0 && u < al && v < 14 ? 1 : 0;
    if (dh < 300) { scrub *= Math.max(0, (dh - 220) / 80); bush *= Math.max(0, (dh - 200) / 100); }      // the hill top is grazed bare
    const clear = Math.min(dt / 6, db / 9, dr / 9, strip ? 0 : 1); bush *= Math.min(1, clear); scrub *= Math.min(1, clear); pine *= Math.min(1, Math.min(dt, dr) / 8);
    if (ds < 6) { bush *= ds / 6; scrub = 0; }
    cover[k * 4] = Math.round(255 * Math.max(0, Math.min(1, scrub))); cover[k * 4 + 1] = Math.round(255 * Math.max(0, Math.min(1, bush))); cover[k * 4 + 2] = pine * 255; cover[k * 4 + 3] = strip * 255;
  }
  const samp = (arr: Float32Array | Uint8Array, stride: number, off: number, x: number, z: number) => {
    const u = Math.min(n - 1.001, Math.max(0, (x + half) / cell)), v = Math.min(n - 1.001, Math.max(0, (z + half) / cell)), i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, k = j * n + i;
    return (arr[k * stride + off] * (1 - fu) + arr[(k + 1) * stride + off] * fu) * (1 - fv) + (arr[(k + n) * stride + off] * (1 - fu) + arr[(k + n + 1) * stride + off] * fu) * fv;
  };
  const L: Land = {
    spec: s, n, half, cell, hgt, dist, cover, hmax,
    h: (x, z) => samp(hgt, 1, 0, x, z),
    d: (x, z, k) => samp(dist, 4, k, x, z),
    c: (x, z, k) => samp(cover, 4, k, x, z) / 255,
    fuel(x, z) {
      if (L.d(x, z, 0) < 5 || L.d(x, z, 1) < 8 || L.d(x, z, 2) < 11 || L.d(x, z, 3) < 7) return 0;
      const sc = L.c(x, z, 0), bu = L.c(x, z, 1), pi = L.c(x, z, 2), st = L.c(x, z, 3);
      if (st > 0.5) return 0.05;
      return Math.min(1, 0.22 + sc * 0.9 + bu * 0.55 + pi * 0.8);
    },
  };
  return L;
}

/** The colours of the land for the 2D tiers, `px` pixels a side over a square of it (`box`: x0, z0, size; the whole land unless given), lit by a sun from the north-west in the afternoon. */
export function paintLand(L: Land, px: number, box: [number, number, number] = [-L.half, -L.half, 2 * L.half]): HTMLCanvasElement {
  const cv = document.createElement('canvas'); cv.width = cv.height = px; const c = cv.getContext('2d')!, img = c.createImageData(px, px), d = img.data;
  const mpp = box[2] / px, N1 = vnoise(L.spec.seed + 21), N2 = vnoise(L.spec.seed + 22);
  const sun = [-0.55, 0.62, -0.56]; // towards the sun: north-west, in the afternoon
  for (let j = 0; j < px; j++) for (let i = 0; i < px; i++) {
    const x = box[0] + (i + 0.5) * mpp, z = box[1] + (j + 0.5) * mpp, o = (j * px + i) * 4;
    const e = Math.max(mpp, 3), hx = (L.h(x + e, z) - L.h(x - e, z)) / (2 * e), hz = (L.h(x, z + e) - L.h(x, z - e)) / (2 * e);
    const nl = Math.hypot(hx, 1, hz), lit = Math.max(0, (-hx * sun[0] + sun[1] - hz * sun[2]) / nl), sh = 0.42 + 0.75 * lit;
    const n1 = N1(x / 9, z / 9), n2 = N2(x / 37, z / 37), n3 = N1(x / 2.3 + 40, z / 2.3), h = L.h(x, z);
    // pasture: summer gold on the tops, greener down the slopes and by water
    const wet = Math.max(0, 1 - L.d(x, z, 1) / 120) * 0.6 + Math.max(0, 0.6 - h / 220) * 0.5;
    let r = 176 - 50 * wet + 18 * n2, g = 152 - 4 * wet + 10 * n2, b = 82 - 10 * wet + 8 * n1;
    const sc = L.c(x, z, 0), bu = L.c(x, z, 1), pi = L.c(x, z, 2), st = L.c(x, z, 3);
    const q = Math.max(0, Math.min(1, (n1 * 0.7 + n3 * 0.3 - 0.38) / 0.24)), clump = 0.72 + 0.28 * q * q * (3 - 2 * q); // the scrub in clumps, with gaps
    if (sc > 0) { const k = Math.min(1, sc * 1.3); r += (88 * clump - r) * k; g += (96 * clump - g) * k; b += (64 * clump - b) * k; }
    if (bu > 0) { const k = Math.min(1, bu * 1.2); r += (38 + 14 * n1 - r) * k; g += (64 + 16 * n1 - g) * k; b += (36 - r * 0) * k * 0.0 + (36 - b) * k; }
    if (pi > 0) { const row = 0.8 + 0.2 * Math.sin((x * 0.6 + z * 0.1) * 1.3); r += (30 * row - r) * pi; g += (52 * row - g) * pi; b += (34 * row - b) * pi; }
    if (st > 0) { r += (150 - r) * st; g += (160 - g) * st; b += (88 - b) * st; }
    // bare earth, gravel and water
    const dt = L.d(x, z, 0), ds = L.d(x, z, 1), db = L.d(x, z, 2), dr = L.d(x, z, 3);
    const bk = Math.max(0, Math.min(1, (7 - db) / 2)); r += (160 - r) * bk; g += (128 - g) * bk; b += (90 - b) * bk;
    const tk = Math.max(0, Math.min(1, (2.6 - dt) / 1.2)); r += (196 - r) * tk; g += (182 - g) * tk; b += (150 - b) * tk;
    const rk = Math.max(0, Math.min(1, (3.6 - dr) / 1.0)); r += (70 - r) * rk; g += (72 - g) * rk; b += (74 - b) * rk;
    const sk = Math.max(0, Math.min(1, (6 - ds) / 2)); r += (182 - r) * sk; g += (176 - g) * sk; b += (160 - b) * sk;
    const wk = Math.max(0, Math.min(1, (2.6 - ds) / 1.0)); r += (52 - r) * wk; g += (78 - g) * wk; b += (74 - b) * wk;
    const shade = wk > 0.5 ? 1 : sh * (sc > 0.4 || bu > 0.4 || pi > 0.5 ? 0.9 + 0.2 * n1 : 1);
    d[o] = Math.min(255, r * shade); d[o + 1] = Math.min(255, g * shade); d[o + 2] = Math.min(255, b * shade); d[o + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  return cv;
}
