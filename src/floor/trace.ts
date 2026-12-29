// Draws the hall's solids on the processor, for SD and HD (XG does it on the graphics card, gfx3d/floor.ts, with the same
// solids, view and materials). SD: each face one flat colour, with ink where one thing ends and the next begins. HD: light
// gathered from the lamps overhead and off everything near, shine on metal and paint, and the hall mirrored in its floor.
// A generator that yields between rows (slice.ts), so a loading card can keep moving. No Phaser: node can run it.
import { Group, HALL, M, Prim, V } from './set';
import { AHEAD, ray } from './view';
/** Slow noise, 0 to 1: the floor's polish is not even. */
const wob = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b; };
export interface Atlas { w: number; h: number; d: Uint8ClampedArray }
export interface Hit { t: number; p?: Prim; n: V; g: number }
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mix = (a: V, b: V, k: number): V => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
export const hash = (x: number, y: number) => { let h = Math.imul(Math.floor(x) + 7919, 374761393) ^ Math.imul(Math.floor(y) + 104729, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/** The nearest solid along a ray, short of `tmax`; glass is passed through and noted in `g` (the way to the first pane, or 0). */
export function trace(gs: Group[], o: V, d: V, tmax: number, h: Hit, any = false): Hit {
  h.t = tmax; h.p = undefined; h.g = 0;
  const ix = 1 / (d[0] || 1e-9), iy = 1 / (d[1] || 1e-9), iz = 1 / (d[2] || 1e-9);
  for (const g of gs) {
    const ax = (g.lo[0] - o[0]) * ix, bx = (g.hi[0] - o[0]) * ix, ay = (g.lo[1] - o[1]) * iy, by = (g.hi[1] - o[1]) * iy, az = (g.lo[2] - o[2]) * iz, bz = (g.hi[2] - o[2]) * iz;
    const t0 = Math.max(Math.min(ax, bx), Math.min(ay, by), Math.min(az, bz)), t1 = Math.min(Math.max(ax, bx), Math.max(ay, by), Math.max(az, bz)); if (t1 < Math.max(t0, 0) || t0 > h.t) continue;
    for (const p of g.p) {
      let px = o[0] - p.c[0], pz = o[2] - p.c[2], dx = d[0], dz = d[2]; const py = o[1] - p.c[1], dy = d[1];
      const s = p.yaw ? Math.sin(p.yaw) : 0, c = p.yaw ? Math.cos(p.yaw) : 1; if (p.yaw) { const q = px * c + pz * s; pz = -px * s + pz * c; px = q; const e = dx * c + dz * s; dz = -dx * s + dz * c; dx = e; }
      let t = -1, nx = 0, ny = 0, nz = 0;
      if (p.k === 'box') {
        const jx = 1 / (dx || 1e-9), jy = 1 / (dy || 1e-9), jz = 1 / (dz || 1e-9), kx = Math.abs(jx) * p.h[0], ky = Math.abs(jy) * p.h[1], kz = Math.abs(jz) * p.h[2], tx = -px * jx - kx, ty = -py * jy - ky, tz = -pz * jz - kz;
        const tn = Math.max(tx, ty, tz), tf = Math.min(-px * jx + kx, -py * jy + ky, -pz * jz + kz); if (tn > tf || tn < 1e-4) continue; t = tn;
        if (tn === tx) nx = -Math.sign(dx); else if (tn === ty) ny = -Math.sign(dy); else nz = -Math.sign(dz);
      } else if (p.k === 'ball') {
        const ax2 = px / p.h[0], ay2 = py / p.h[1], az2 = pz / p.h[2], ex = dx / p.h[0], ey = dy / p.h[1], ez = dz / p.h[2], A = ex * ex + ey * ey + ez * ez, B = ax2 * ex + ay2 * ey + az2 * ez, C = ax2 * ax2 + ay2 * ay2 + az2 * az2 - 1, D = B * B - A * C; if (D < 0) continue;
        t = (-B - Math.sqrt(D)) / A; if (t < 1e-4) continue; nx = (px + dx * t) / p.h[0] ** 2; ny = (py + dy * t) / p.h[1] ** 2; nz = (pz + dz * t) / p.h[2] ** 2; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
      } else {   // a cylinder: u along its axis, (v, w) across
        const a = p.k === 'cx' ? 0 : p.k === 'cy' ? 1 : 2, L = p.h[a], r = p.h[(a + 1) % 3], O: V = [px, py, pz], E: V = [dx, dy, dz], v = (a + 1) % 3, w = (a + 2) % 3, A = E[v] ** 2 + E[w] ** 2, B = O[v] * E[v] + O[w] * E[w], C = O[v] ** 2 + O[w] ** 2 - r * r, D = B * B - A * C; if (D < 0) continue;
        const N: V = [0, 0, 0], tc = A > 1e-9 ? (-B - Math.sqrt(D)) / A : -1e9, uc = O[a] + E[a] * tc; let ok = false;
        if (tc > 1e-4 && Math.abs(uc) <= L) { t = tc; N[v] = (O[v] + E[v] * t) / r; N[w] = (O[w] + E[w] * t) / r; ok = true; }
        else if (Math.abs(E[a]) > 1e-9) { const tk = (-Math.sign(E[a]) * L - O[a]) / E[a]; if (tk > 1e-4 && (O[v] + E[v] * tk) ** 2 + (O[w] + E[w] * tk) ** 2 <= r * r) { t = tk; N[a] = -Math.sign(E[a]); ok = true; } }
        if (!ok) continue; [nx, ny, nz] = N;
      }
      if (t >= h.t) continue;
      if (p.m === M.glass) { if (!h.g || t < h.g) h.g = t; continue; }
      h.t = t; h.p = p; h.n = p.yaw ? [nx * c - nz * s, ny, nx * s + nz * c] : [nx, ny, nz]; if (any) return h;
    }
  }
  if (h.g > h.t) h.g = 0;
  return h;
}

// ------------------------------------------------------------------ the floor and the surfaces
export type Lanes = [number, number, number, number][];
/** The floor's paint at a place: red lanes with a darker edge, white bays, joints in the slab. */
export function floorCol(x: number, z: number, lanes: Lanes): V {
  if (x < HALL.x0) return [0.3, 0.31, 0.31];
  let d = 1e9; for (const [a, b, c, e] of lanes) d = Math.min(d, Math.hypot(Math.max(a - x, 0, x - c), Math.max(b - z, 0, z - e)));
  let col: V = [0.43, 0.445, 0.44]; const w = 1.35; if (z < -9.2 && z > -13.4 && x > 0 && x < 12.2) return [0.44, 0.046, 0.024];
  if (d < w) col = d > w - 0.13 ? [0.22, 0.02, 0.013] : [0.44, 0.046, 0.024];
  else { if (Math.abs(((x + 500) % 5) - 2.5) < 0.02 || Math.abs(((z + 500) % 5) - 2.5) < 0.02) col = [0.3, 0.31, 0.31]; if (Math.abs(z) < 1.75 && Math.abs(x) < 9.6 && (Math.abs(z) > 1.65 || Math.abs(x) > 9.5)) col = [0.62, 0.4, 0.03]; }
  return col;
}
const NET: V[] = [[0.72, 0.73, 0.74], [0.6, 0.62, 0.64], [0.05, 0.16, 0.42], [0.55, 0.05, 0.03], [0.66, 0.67, 0.68], [0.08, 0.08, 0.09], [0.7, 0.5, 0.05], [0.74, 0.75, 0.76]];
export function surface(p: Prim, at: V, n: V, atlas?: Atlas): V {
  const x = at[0] - p.c[0], y = at[1] - p.c[1], z = at[2] - p.c[2];
  if (p.m === M.bins) { if (n[1] > 0.5) return [0.1, 0.1, 0.11]; const u = Math.abs(n[0]) > 0.5 ? at[2] : at[0], a = u / 0.27, b = at[1] / 0.25, fa = a - Math.floor(a), fb = b - Math.floor(b); if (fa < 0.09 || fb < 0.14) return [0.03, 0.03, 0.035]; const q = NET[Math.floor(hash(a, b + 40) * 8)], k = fb > 0.72 ? 0.35 : fb < 0.4 && fa > 0.3 && fa < 0.75 ? 1.15 : 0.9; return [q[0] * k, q[1] * k, q[2] * k]; }
  if (p.m === M.shutter) { const f = at[1] * 7; const k = 0.7 + 0.3 * Math.abs(f - Math.floor(f) - 0.5) * 2; return [p.col[0] * k, p.col[1] * k, p.col[2] * k]; }
  if (p.m === M.tex && p.uv && n[2] > 0.5) { const u = p.uv[0] + (p.uv[2] - p.uv[0]) * (x / p.h[0] / 2 + 0.5), v = p.uv[1] + (p.uv[3] - p.uv[1]) * (0.5 - y / p.h[1] / 2); if (!atlas) return [0.05, 0.05, 0.06]; const i = (Math.min(atlas.h - 1, Math.floor(v * atlas.h)) * atlas.w + Math.min(atlas.w - 1, Math.floor(u * atlas.w))) * 4, f = (k: number) => (atlas.d[i + k] / 255) ** 2.2; return [f(0), f(1), f(2)]; }
  if (p.m === M.tex) return [0.05, 0.05, 0.06];
  if (p.h[0] > 20 && n[2] > 0.5 && Math.abs((((at[0] + 500) / 1.2) % 1) - 0.5) > 0.49) return mix(p.col, [0.5, 0.52, 0.54], 0.5);   // the wall's panels
  void z; return p.col;
}
/** What a ray that leaves the hall upwards sees: the grid of round high-bay lamps and the strips between them, or the pale roof. */
const soft = (v: number) => { v = Math.min(1, Math.max(0, v)); return v * v * (3 - 2 * v); };
export function lamps(x: number, z: number, blur = 0): number {
  const fx = Math.abs(((x + 600) % 5) - 2.5), fz = Math.abs(((z + 601) % 4.5) - 2.25), r = Math.hypot(fx, fz), s = Math.abs(((x + 602.5) % 10) - 5), t = Math.abs(((z + 603.2) % 9) - 4.5);
  const e = blur + 0.02, a = soft((0.45 + e - r) / (2 * e)), b = Math.min(1, Math.max(0, (1.6 + e - s) / (2 * e))) * Math.min(1, Math.max(0, (0.14 + e - t) / (2 * e)));
  return 0.32 + 9 * Math.max(a, b);
}
/** The light from overhead along a ray going up at `y` from a place: the lamps hang high, so it comes steeply down, and it falls off to the hall's ends. */
export const sky = (y: number, q: V) => { const u = Math.max(0, y); return (0.1 + 2.3 * u * u * u) * (1 - 0.35 * Math.min(1, Math.max(0, Math.hypot(q[0] / 26, q[2] / 17) - 0.45) * 1.4)); };
export const tone = (c: V, ex: number): V => c.map((v) => { v *= ex; v = (v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14); return Math.pow(Math.min(1, Math.max(0, v)), 1 / 2.2); }) as V;

export interface Shot { w: number; h: number; x0: number; y0: number; res: number }   // pixels; the screen units of the corner; pixels to the unit
/** The picture of a list of solids. `floor`: the hall's floor under them (else clear, for a sprite: alpha 0). */
export function* paint(gs: Group[], s: Shot, o: { hd: boolean; floor?: Lanes; atlas?: Atlas; rays?: number; amb?: Group[]; shade?: boolean }): Generator<number, Uint8ClampedArray> {
  const { w, h } = s, out = new Uint8ClampedArray(w * h * 4), hit: Hit = { t: 0, n: [0, 1, 0], g: 0 }, h2: Hit = { t: 0, n: [0, 1, 0], g: 0 }, N = w * h;
  const pos = new Float32Array(N * 3), nor = new Float32Array(N * 3), alb = new Float32Array(N * 3), id = new Int32Array(N), mat = new Int8Array(N).fill(-1), gl = new Uint8Array(N), ids = new Map<Prim, number>(); gs.forEach((g) => g.p.forEach((p) => ids.set(p, ids.size + 2)));
  const all = o.amb ? [...gs, ...o.amb] : gs;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x, r = ray(s.x0 + (x + 0.5) / s.res, s.y0 + (y + 0.5) / s.res), tf = -r[1] / AHEAD[1]; trace(gs, r, AHEAD, o.floor || o.shade ? tf : 200, hit); if (hit.g) gl[i] = 1;
      if (!hit.p && !o.floor) { if (o.shade && tf < 190) { pos.set([r[0] + AHEAD[0] * tf, 0, r[2] + AHEAD[2] * tf], i * 3); nor[i * 3 + 1] = 1; mat[i] = 101; } continue; }
      const q: V = [r[0] + AHEAD[0] * hit.t, r[1] + AHEAD[1] * hit.t, r[2] + AHEAD[2] * hit.t], n: V = hit.p ? hit.n : [0, 1, 0]; const c = hit.p ? surface(hit.p, q, n, o.atlas) : floorCol(q[0], q[2], o.floor!);
      
      pos.set(q, i * 3); nor.set(n, i * 3); alb.set(!hit.p && o.floor && q[2] < HALL.z0 ? [0.012, 0.013, 0.016] : c, i * 3); id[i] = hit.p ? ids.get(hit.p)! * 8 + (n[1] > 0.7 ? 1 : n[2] > 0.7 ? 2 : 3) : 1; mat[i] = hit.p ? hit.p.m : o.floor && q[2] < HALL.z0 ? 0 : 100;
    }
    if (y % 4 === 3) yield (y / h) * 0.25;
  }
  const put = (i: number, c: V, a = 255) => { out[i * 4] = c[0] * 255; out[i * 4 + 1] = c[1] * 255; out[i * 4 + 2] = c[2] * 255; out[i * 4 + 3] = a; };
  if (!o.hd) {
    for (let i = 0; i < N; i++) if (mat[i] === 101) { trace(gs, [pos[i * 3], 0.01, pos[i * 3 + 2]], [0.12, 0.98, 0.08], 6, h2, true); if (h2.p) put(i, [0, 0, 0], 56); mat[i] = -1; }
    for (let i = 0; i < N; i++) { if (mat[i] < 0) continue; const ny = nor[i * 3 + 1], nz = nor[i * 3 + 2], nx = nor[i * 3], k = mat[i] === M.glow ? 1.4 : 0.62 + 0.42 * Math.max(ny, 0) + 0.2 * Math.max(nz, 0) + 0.06 * nx; let c = tone([alb[i * 3] * k, alb[i * 3 + 1] * k, alb[i * 3 + 2] * k], 1.35);
      const x = i % w, e = (x && id[i - 1] !== id[i]) || (i >= w && id[i - w] !== id[i]); if (e) c = mix(c, [0.08, 0.1, 0.15], 0.55); if (gl[i]) c = mix(c, [0.78, 0.9, 0.93], 0.22); put(i, c); }
    return out;
  }
  // light: gathered at half size with a pattern that repeats every 4 pixels, then smoothed over that pattern where the surface is the same
  const W2 = Math.ceil(w / 2), H2 = Math.ceil(h / 2), li = new Float32Array(W2 * H2 * 3), R = o.rays ?? 20;
  for (let y = 0; y < H2; y++) {
    for (let x = 0; x < W2; x++) {
      const i = Math.min(h - 1, y * 2) * w + Math.min(w - 1, x * 2); if (mat[i] < 0) continue; const n: V = [nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]], q: V = [pos[i * 3] + n[0] * 0.01, pos[i * 3 + 1] + n[1] * 0.01, pos[i * 3 + 2] + n[2] * 0.01];
      const tx: V = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [n[2], 0, -n[0]], tl = Math.hypot(...tx); tx[0] /= tl; tx[2] /= tl; const ty: V = [n[1] * tx[2] - n[2] * tx[1], n[2] * tx[0] - n[0] * tx[2], n[0] * tx[1] - n[1] * tx[0]], off = ((x % 4) * 4 + (y % 4) + 0.5) / 16, of2 = (((x * 5 + y * 3) % 16) + 0.5) / 16; let a = 0, b = 0, c = 0;
      for (let k = 0; k < R; k++) { const u = (k + off) / R, f = 6.2831853 * ((k * 0.61803399 + of2) % 1), rr = Math.sqrt(u), up = Math.sqrt(1 - u), cx = rr * Math.cos(f), cz = rr * Math.sin(f), d: V = [tx[0] * cx + ty[0] * cz + n[0] * up, tx[1] * cx + ty[1] * cz + n[1] * up, tx[2] * cx + ty[2] * cz + n[2] * up];
        trace(all, q, d, 40, h2); const tf = d[1] < 0 ? -q[1] / d[1] : 1e9;
        if (tf < h2.t) { const fc = o.floor ? floorCol(q[0] + d[0] * tf, q[2] + d[2] * tf, o.floor) : [0.5, 0.5, 0.5]; a += fc[0] * 0.45; b += fc[1] * 0.45; c += fc[2] * 0.45; }
        else if (h2.p) { const e = h2.p.m === M.glow ? 0.8 : 0.3; a += h2.p.col[0] * e; b += h2.p.col[1] * e; c += h2.p.col[2] * e; }
        else { const e = sky(d[1], q); a += e; b += e * 0.985; c += e * 0.94; } }
      li.set([a / R, b / R, c / R], (y * W2 + x) * 3);
    }
    if (y % 2) yield 0.25 + (y / H2) * 0.6;
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x; if (mat[i] < 0) continue; const j = i * 3, n: V = [nor[j], nor[j + 1], nor[j + 2]], q: V = [pos[j], pos[j + 1], pos[j + 2]]; let L: V = [0, 0, 0], ws = 0; const X = x >> 1, Y = y >> 1;
      for (let v = Y - 2; v < Y + 2; v++) for (let u = X - 2; u < X + 2; u++) { if (u < 0 || v < 0 || u >= W2 || v >= H2) continue; const m = Math.min(h - 1, v * 2) * w + Math.min(w - 1, u * 2), k = m * 3; if (mat[m] < 0) continue; const nd = nor[k] * n[0] + nor[k + 1] * n[1] + nor[k + 2] * n[2]; if (nd < 0.8) continue; const pd = Math.abs((pos[k] - q[0]) * n[0] + (pos[k + 1] - q[1]) * n[1] + (pos[k + 2] - q[2]) * n[2]); if (pd > 0.06) continue; const l = (v * W2 + u) * 3; L[0] += li[l]; L[1] += li[l + 1]; L[2] += li[l + 2]; ws++; }
      if (ws) L = [L[0] / ws, L[1] / ws, L[2] / ws]; else { const l = (Math.min(H2 - 1, Y) * W2 + Math.min(W2 - 1, X)) * 3; L = [li[l], li[l + 1], li[l + 2]]; }
      if (mat[i] === 101) { const d: V = [AHEAD[0], -AHEAD[1], AHEAD[2]], al = Math.min(0.92, Math.max(0, 1 - L[0] / 1.0) ** 1.1 * 1.05); trace(all, [q[0], 0.01, q[2]], d, 12, h2); const z = h2.p ? surface(h2.p, [q[0] + d[0] * h2.t, q[1] + d[1] * h2.t, q[2] + d[2] * h2.t], h2.n, o.atlas) : undefined, k = z ? 0.16 : 0, A = al + k * (1 - al); if (A > 0.012) put(i, z ? tone([z[0] * 0.8, z[1] * 0.8, z[2] * 0.8], 0.92).map((v) => (v * k * (1 - al)) / A) as V : [0, 0, 0], A * 255); continue; }
      const a: V = [alb[j], alb[j + 1], alb[j + 2]], m = mat[i]; let c: V;
      if (m === M.glow) c = [a[0] * 2.2, a[1] * 2.2, a[2] * 2.2];
      else {
        const metal = m === M.metal, F0 = metal ? 0.6 : m === M.carbon ? 0.07 : m === M.gloss || m === M.tex ? 0.045 : m === 100 ? 0.05 : 0, nv = Math.max(0, -dot(n, AHEAD)); c = metal ? [a[0] * L[0] * 0.35, a[1] * L[1] * 0.35, a[2] * L[2] * 0.35] : [a[0] * L[0], a[1] * L[1], a[2] * L[2]];
        if (F0) { const F = F0 + (1 - F0) * (1 - nv) ** 5, d: V = [AHEAD[0] + 2 * nv * n[0], AHEAD[1] + 2 * nv * n[1], AHEAD[2] + 2 * nv * n[2]]; trace(all, [q[0] + n[0] * 0.01, q[1] + n[1] * 0.01, q[2] + n[2] * 0.01], d, 40, h2); const tf = d[1] < 0 ? -q[1] / d[1] : 1e9; let e: V;
          if (metal && q[1] > 3.4) e = d[1] > 0 ? [0.95, 0.95, 0.93] : [0.5 + 0.3 * d[1], 0.47 + 0.3 * d[1], 0.46 + 0.3 * d[1]]; else   /* ducts and trusses, high up and thin: the hall under them runs together */
          if (h2.p && h2.t < tf && !((m === M.carbon && d[1] > 0) || (m === 100 && h2.p.m === M.glow))) { const f = h2.p.m === M.glow ? 2 : 0.8, z = surface(h2.p, [q[0] + d[0] * h2.t, q[1] + d[1] * h2.t, q[2] + d[2] * h2.t], h2.n, o.atlas); e = [z[0] * f, z[1] * f, z[2] * f]; } else if (tf < 1e8) { e = o.floor ? floorCol(q[0] + d[0] * tf, q[2] + d[2] * tf, o.floor) : [0.5, 0.5, 0.5]; } else { const t = (HALL.lamp - q[1]) / Math.max(d[1], 0.02), lx = q[0] + d[0] * t, lz = q[2] + d[2] * t, v = m === 100 ? Math.min(1.1, 0.13 * (lamps(lx, lz - 1.5, 1.15) + lamps(lx, lz - 0.6, 1.15) + lamps(lx, lz + 0.3, 1.15) + lamps(lx, lz + 1.2, 1.15) + lamps(lx, lz + 2.1, 1.15))) * (0.35 + 1.1 * wob(lx * 0.8, lz * 0.18)) : m === M.carbon ? 0.12 + 3.0 * soft((d[1] - 0.82) / 0.14) : Math.min(lamps(lx, lz, metal ? 3 : 0.45), metal ? 2.2 : 5); e = [v, v, v * 0.97]; }
          const g = m === 100 ? 1.5 : 1; c = metal ? [c[0] + e[0] * F * a[0] * 1.3, c[1] + e[1] * F * a[1] * 1.3, c[2] + e[2] * F * a[2] * 1.3] : [c[0] + e[0] * F * g, c[1] + e[1] * F * g, c[2] + e[2] * F * g]; }
      }
      if (gl[i]) c = [c[0] * 0.86 + 0.05, c[1] * 0.92 + 0.06, c[2] * 0.92 + 0.065]; put(i, tone(c, 0.92));
    }
    if (y % 8 === 7) yield 0.85 + (y / h) * 0.13;
  }
  const src = out.slice();
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x, me = id[i]; if (id[i - 1] === me && id[i + 1] === me && id[i - w] === me && id[i + w] === me) continue; let a = 0, b = 0, c = 0, al = 0;
      for (const [u, v] of [[0.125, 0.375], [0.625, 0.125], [0.375, 0.875], [0.875, 0.625]]) {
        const r = ray(s.x0 + (x + u) / s.res, s.y0 + (y + v) / s.res), tf = -r[1] / AHEAD[1]; trace(gs, r, AHEAD, o.floor || o.shade ? tf : 200, hit); const k = hit.p ? ids.get(hit.p)! : 0; let j = i;
        for (const e of [0, -1, 1, -w, w, -w - 1, -w + 1, w - 1, w + 1]) if ((id[i + e] >> 3) === k || (!k && id[i + e] <= 1)) { j = i + e; break; }
        const A = src[j * 4 + 3]; a += src[j * 4] * A; b += src[j * 4 + 1] * A; c += src[j * 4 + 2] * A; al += A; }
      if (al) { out[i * 4] = a / al; out[i * 4 + 1] = b / al; out[i * 4 + 2] = c / al; } out[i * 4 + 3] = al / 4;
    }
    if (y % 8 === 7) yield 0.98;
  }
  return out;
}
