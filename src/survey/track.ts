// The bike's tyres on the land of "Go Find the Launch Site" in XG, for the picture only (the rules keep the bike as a point on
// the ground and never read this): where the picture must stand the bike for both tyres to rest on the ground under them, and
// the marks they leave on it. No Phaser, no WebGL here.
//
// The marks are a square of ground 51 m wide that travels with the bike, 2.5 cm to a texel, four bytes each: how hard the ground
// was pressed; how far along its track the tyre was, as the cosine and sine of that distance round a TREAD of 12 cm (128 is
// nought), from which the picture has the tread's imprint and, by how it changes from texel to texel, the way the wheel was
// going; and how far the turf was torn. The square wraps round like a drum (a place's texel is its cell modulo the side), so
// following the bike costs only the strips of ground it rides into, which are wiped of what the drum last held there. The
// picture reads it as a texture (gfx3d/survey.ts: trackAt).
import { heightAt, type Land } from './land';

/** Texels a side, metres a texel, and the length of track the phase goes once round in (m). */
export const TN = 2048, TC = 0.025, TREAD = 0.12;
/** A part of the square that changed: its corner and size in texels. */
export type Patch = [x: number, y: number, w: number, h: number];
const mod = (a: number) => ((a % TN) + TN) % TN;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

// The bike as the picture builds it (gfx3d/surveyRider.ts: RA, FA, HD and the tyres' sizes; bikeLocal for how it is stood). It
// pitches about a point PIV over the ground under the middle of its wheelbase, and leans about the line on the ground through
// there. Each wheel: its axle's height from that point and its distance forward of it, its tyre's ring, and the tyre's section
// with half the height of its knobs taken off (they bite). The front wheel goes round with the bars, about a pin HEAD forward, TRAIL behind its axle.
const PIV = 0.32, REAR = [-0.01, -0.68, 0.246, 0.054], FRONT = [0.01, 0.72, 0.272, 0.044], HEAD = 0.4, TRAIL = 0.32;

/** How the picture stands the bike: the height of the ground point it is built on, its pitch, where each tyre meets the ground
 *  (x, z of the back one, then the front), and whether each does. */
export interface Seat { y: number; pitch: number; at: [number, number, number, number]; on: [boolean, boolean] }
/**
 * Stand the bike at a place so that both tyres rest on the ground under them: on a slope, over a crest, in a hollow, leaning
 * and with the bars turned. With `held` (a height and a pitch: the bike in the air, or coming down) it keeps those, raised only
 * as far as keeps both tyres out of the ground, and says which of them are down.
 */
export function seat(L: Land, x: number, z: number, hd: number, lean: number, steer: number, held?: [y: number, pitch: number]): Seat {
  const fx = Math.sin(hd), fz = -Math.cos(hd), rx = -fz, rz = fx, cl = Math.cos(lean), sl = Math.sin(lean);
  const W = [[0, ...REAR], [TRAIL * Math.sin(steer), FRONT[0], HEAD + TRAIL * Math.cos(steer), FRONT[2], FRONT[3]]];
  const at: Seat['at'] = [0, 0, 0, 0], need = [0, 0];
  let th = held ? held[1] : 0, c = Math.cos(th), s = Math.sin(th);
  /** For the pitch th: how high the pitching point must be for each tyre to touch (less what its axle stands over or under it). */
  const feel = () => W.forEach(([X, y1, z1, R, rs], i) => {
    const al = z1 * c - y1 * s, side = X * cl + rs * sl, ax = x + fx * al + rx * side, az = z + fz * al + rz * side;
    const g = heightAt(L, ax, az), slope = (heightAt(L, ax + fx * 0.12, az + fz * 0.12) - heightAt(L, ax - fx * 0.12, az - fz * 0.12)) / 0.24;
    at[i * 2] = ax; at[i * 2 + 1] = az;
    need[i] = g + (R + rs) * (Math.hypot(1, slope) - 1) + rs + cl * R + sl * X;   // (on a slope the tyre touches a little to one side of its axle)
  });
  const rise = (i: number) => cl * (W[i][1] * c + W[i][2] * s);
  if (held) {
    feel(); const p0 = held[0] + cl * PIV, p = Math.max(p0, need[0] - rise(0), need[1] - rise(1));
    return { y: p - cl * PIV, pitch: th, at, on: [need[0] - rise(0) > p - 0.012, need[1] - rise(1) > p - 0.012] };
  }
  let p = 0;
  for (let it = 0; it < 3; it++) {   // (where the tyres stand depends a little on the pitch, and the pitch on where they stand)
    feel(); th = Math.asin(clamp(((need[1] - need[0]) / cl - (W[1][1] - W[0][1]) * c) / (W[1][2] - W[0][2]), -0.9, 0.9)); c = Math.cos(th); s = Math.sin(th);
    p = (need[0] - rise(0) + need[1] - rise(1)) / 2;
  }
  return { y: p - cl * PIV, pitch: th, at, on: [true, true] };
}

export class Track {
  readonly buf = new Uint8Array(TN * TN * 4);
  /** The cell the square is centred on. */
  private ci: number; private cj: number;
  private all = true; private dirty: Patch[] = [];
  constructor(x: number, z: number) { this.ci = Math.floor(x / TC); this.cj = Math.floor(z / TC); this.wipe(0, 0, TN, TN); }
  /** The middle of the square (m). */
  get cx() { return (this.ci + 0.5) * TC; }
  get cz() { return (this.cj + 0.5) * TC; }
  private wipe(x: number, y: number, w: number, h: number) {
    const b = this.buf;
    for (let j = y; j < y + h; j++) for (let i = x, k = (j * TN + x) * 4; i < x + w; i++, k += 4) { b[k] = 0; b[k + 1] = 128; b[k + 2] = 128; b[k + 3] = 0; }
  }
  /** Cells i0..i1 by j0..j1 (the land's own, ends included) as patches of the drum, which a span may lap round. */
  private mark(i0: number, j0: number, i1: number, j1: number, wipe = false) {
    if (this.all && !wipe) return;   // (the whole square is to go to the picture anyway)
    const spans = (a: number, b: number): [number, number][] => { const n = Math.min(b - a + 1, TN), s = mod(a); return s + n <= TN ? [[s, n]] : [[s, TN - s], [0, s + n - TN]]; };
    for (const [px, w] of spans(i0, i1)) for (const [py, h] of spans(j0, j1)) { if (wipe) this.wipe(px, py, w, h); if (!this.all) this.dirty.push([px, py, w, h]); }
  }
  /** Follow the bike to a place: what comes into the square is bare ground again. */
  move(x: number, z: number) {
    const ni = Math.floor(x / TC), nj = Math.floor(z / TC), di = ni - this.ci, dj = nj - this.cj, H = TN / 2;
    if (!di && !dj) return;
    if (Math.abs(di) >= TN || Math.abs(dj) >= TN) { this.all = true; this.dirty = []; this.wipe(0, 0, TN, TN); this.ci = ni; this.cj = nj; return; }
    if (di > 0) this.mark(this.ci + H, this.cj - H, ni + H - 1, this.cj + H - 1, true); else if (di < 0) this.mark(ni - H, this.cj - H, this.ci - H - 1, this.cj + H - 1, true);
    this.ci = ni;
    if (dj > 0) this.mark(this.ci - H, this.cj + H, this.ci + H - 1, nj + H - 1, true); else if (dj < 0) this.mark(this.ci - H, nj - H, this.ci + H - 1, this.cj - H - 1, true);
    this.cj = nj;
  }
  /** A tyre rolled from a to b (m): `half` its mark's half width, `press` how hard 0..1, `skid` how far it tore the turf 0..1,
   *  `run` how far along its track it was at a (m). A harder mark is written over a lighter one, never the other way. */
  roll(ax: number, az: number, bx: number, bz: number, half: number, press: number, skid: number, run: number) {
    const soft = 0.02, r = half + soft, H = TN / 2, b = this.buf;
    const i0 = Math.max(Math.floor((Math.min(ax, bx) - r) / TC), this.ci - H), i1 = Math.min(Math.floor((Math.max(ax, bx) + r) / TC), this.ci + H - 1);
    const j0 = Math.max(Math.floor((Math.min(az, bz) - r) / TC), this.cj - H), j1 = Math.min(Math.floor((Math.max(az, bz) + r) / TC), this.cj + H - 1);
    if (i1 < i0 || j1 < j0) return;
    const ux = bx - ax, uz = bz - az, uu = ux * ux + uz * uz, len = Math.sqrt(uu), w = (2 * Math.PI) / TREAD;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const px = (i + 0.5) * TC - ax, pz = (j + 0.5) * TC - az, u = uu > 1e-9 ? (px * ux + pz * uz) / uu : 0, s = clamp(u, 0, 1), d = Math.hypot(px - ux * s, pz - uz * s);
      if (d >= r) continue;
      const e = Math.min(1, (r - d) / (2 * soft)), c = e * e * (3 - 2 * e), k = (mod(j) * TN + mod(i)) * 4, v = Math.round(255 * press * c), t = Math.round(255 * skid * c);
      if (v >= b[k]) { const a = (run + u * len) * w; b[k] = v; b[k + 1] = Math.round(128 + 127 * Math.cos(a)); b[k + 2] = Math.round(128 + 127 * Math.sin(a)); }
      if (t > b[k + 3]) b[k + 3] = t;
    }
    this.mark(i0, j0, i1, j1);
  }
  /** What changed since this was last asked (the whole square the first time, and after a jump further than the square is wide). */
  patches(): Patch[] { const d = this.all ? [[0, 0, TN, TN] as Patch] : this.dirty; this.all = false; this.dirty = []; return d; }
}
