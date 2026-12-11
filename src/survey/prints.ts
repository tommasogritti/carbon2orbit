// The prints the crabs leave in the sand of "Go Find the Launch Site" in XG, for the picture alone. Each foot leaves one where it
// comes down (crabs.ts: tread): a prick with a short tail from a leg that leads, a scratch with a little heap behind it from one
// that pushes. The last LOG of them are kept as a list, and those within some ten metres of the bike are pressed into a square
// of sand that travels with it, a centimetre to a texel, which the picture reads (gfx3d/survey.ts: crabMark): how deep the sand
// is pressed or heaped, and how trodden it is for a hand's width round, which is what is left of a trail seen from further off.
// The square wraps round like a drum, as the tyres' does (track.ts). A wave that runs over a print smooths it away.
// No Phaser, no WebGL here.
import type { Patch } from './track';
import { sheetOver, reach, type Lap } from './shore';

/** Texels a side of the square, metres a texel, and how many prints are kept. */
export const PN = 2048, PC = 0.01, LOG = 16384;
/** The square follows the bike this many texels at a time; the side of the cells the list is sorted into (m); and what a texel's count is worth (m). */
const STEP = 64, CELL = 1, DEEP = 0.00005;
const mod = (a: number) => ((a % PN) + PN) % PN, clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** One print: where, the way the foot was going (a unit vector), how long and how wide it is (m), how deep (m), how much sand it heaps behind it (m), and its place in the waves' train. */
interface Print { x: number; z: number; ux: number; uz: number; long: number; wide: number; deep: number; heap: number; lap: Lap; key: string }

export class Prints {
  /** The square, two bytes a texel: the sand's height (128 is level), and how trodden it is; and the same, a texel at a time, to level it by. */
  readonly buf = new Uint8Array(PN * PN * 2); private two = new Uint16Array(this.buf.buffer); private level = new Uint16Array(new Uint8Array([128, 0]).buffer)[0];
  /** How many prints have been made since the start. */
  made = 0;
  private log: (Print | undefined)[] = new Array(LOG); private cells = new Map<string, Set<number>>();
  private ci = 1e9; private cj = 1e9; private dirty: Patch[] = []; private seen = 0;
  /** The square for the picture: 1 / its side (per m), its middle (x, z), and half its side (m); all nought while there is no print. */
  box: [number, number, number, number] = [0, 0, 0, 0];
  constructor() { this.two.fill(this.level); }
  /** Follow the bike to a place. */
  move(x: number, z: number) {
    const ni = Math.round(x / PC / STEP) * STEP, nj = Math.round(z / PC / STEP) * STEP; if (ni === this.ci && nj === this.cj) return;
    const di = ni - this.ci, dj = nj - this.cj, H = PN / 2, oi = this.ci; this.ci = ni; this.cj = nj; if (!this.made) return; this.box = [1 / (PN * PC), ni * PC, nj * PC, H * PC];
    if (Math.abs(di) >= PN || Math.abs(dj) >= PN) { this.fresh(ni - H, nj - H, ni + H - 1, nj + H - 1); return; }
    if (di) this.fresh(di > 0 ? oi + H : ni - H, nj - H, di > 0 ? ni + H - 1 : oi - H - 1, nj + H - 1);
    if (dj) this.fresh(ni - H, dj > 0 ? nj + H - dj : nj - H, ni + H - 1, dj > 0 ? nj + H - 1 : nj - H - dj - 1);
  }
  /** Ground that has come into the square: level, and then what the list holds of it. */
  private fresh(i0: number, j0: number, i1: number, j1: number) {
    const a = mod(i0), n = i1 - i0 + 1, w = Math.min(n, PN - a); for (let j = j0; j <= j1; j++) { const k = mod(j) * PN; this.two.fill(this.level, k + a, k + a + w); if (n > w) this.two.fill(this.level, k, k + n - w); }
    this.touch(i0, j0, i1, j1); const c = (v: number) => Math.floor((v * PC) / CELL);
    for (let j = c(j0 - 12); j <= c(j1 + 12); j++) for (let i = c(i0 - 12); i <= c(i1 + 12); i++) for (const n of this.cells.get(i + ',' + j) ?? []) this.press(this.log[n % LOG]!, i0, j0, i1, j1);
  }
  private touch(i0: number, j0: number, i1: number, j1: number) {
    const spans = (a: number, b: number): [number, number][] => { const n = Math.min(b - a + 1, PN), s = mod(a); return s + n <= PN ? [[s, n]] : [[s, PN - s], [0, s + n - PN]]; };
    for (const [x, w] of spans(i0, i1)) for (const [y, h] of spans(j0, j1)) this.dirty.push([x, y, w, h]);
  }
  /** Leave a print. */
  add(x: number, z: number, ux: number, uz: number, long: number, wide: number, deep: number, heap: number, lap: Lap) {
    if (!this.made) this.box = [1 / (PN * PC), this.ci * PC, this.cj * PC, (PN / 2) * PC];
    const n = this.made++; this.drop(n - LOG); const key = Math.floor(x / CELL) + ',' + Math.floor(z / CELL), p: Print = { x, z, ux, uz, long, wide, deep, heap, lap, key }; this.log[n % LOG] = p;
    const c = this.cells.get(key); if (c) c.add(n); else this.cells.set(key, new Set([n]));
    const H = PN / 2; this.press(p, this.ci - H, this.cj - H, this.ci + H - 1, this.cj + H - 1, true);
  }
  private drop(n: number) { const p = n >= 0 ? this.log[n % LOG] : undefined; if (!p) return; const c = this.cells.get(p.key); if (c) { c.delete(n); if (!c.size) this.cells.delete(p.key); } this.log[n % LOG] = undefined; }
  /** Press one into the square, within some of it; or smooth it out again. */
  private press(p: Print, a0: number, b0: number, a1: number, b1: number, mark = false, smooth = false) {
    const R = 0.075, b = this.buf, i0 = Math.max(a0, Math.floor((p.x - R) / PC)), i1 = Math.min(a1, Math.floor((p.x + R) / PC)), j0 = Math.max(b0, Math.floor((p.z - R) / PC)), j1 = Math.min(b1, Math.floor((p.z + R) / PC)); if (i1 < i0 || j1 < j0) return;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = (mod(j) * PN + mod(i)) * 2; if (smooth) { b[k] = 128; b[k + 1] = 0; continue; }
      // along the way the foot was going, and across it; the print lies behind the place it is named by, deepest at its fore end
      const dx = (i + 0.5) * PC - p.x, dz = (j + 0.5) * PC - p.z, al = dx * p.ux + dz * p.uz, ac = dx * -p.uz + dz * p.ux, s = clamp(-al / p.long, 0, 1), w = p.wide * (1 - 0.6 * s), d = Math.hypot(ac, al + s * p.long), far = Math.hypot(dx, dz);
      const pit = p.deep * (1 - 0.65 * s) * Math.exp(-((d / w) ** 2)), rim = 0.3 * p.deep * Math.exp(-(((d - w * 2.1) / w) ** 2)), bx = al + p.long + p.wide * 1.6, heap = p.heap * Math.exp(-((bx * bx + ac * ac) / (p.wide * p.wide * 2.4)));
      const h = Math.round((rim + heap - pit) / DEEP), o = b[k] - 128; b[k] = clamp(128 + (h < 0 ? Math.min(o, h) : o < 0 ? o : Math.max(o, h)), 0, 255);
      b[k + 1] = Math.max(b[k + 1], Math.round(255 * clamp(p.deep / 0.004, 0.4, 1) * (1 - (far / R) ** 2) * (far < R ? 1 : 0)));
    }
    if (mark) this.touch(i0, j0, i1, j1);
  }
  /** The waves at a time of the picture's clock: every print is looked at four times a second. */
  wash(dt: number, t: number) {
    const H = PN / 2; for (let k = Math.min(LOG, this.made, Math.ceil(LOG * dt * 4)); k > 0; k--) { const i = this.seen; this.seen = (i + 1) % Math.min(LOG, this.made); const p = this.log[i]; if (!p || p.lap.h >= reach(p.lap) || sheetOver(p.lap, t) <= 0) continue;
      this.press(p, this.ci - H, this.cj - H, this.ci + H - 1, this.cj + H - 1, true, true); const n = this.made - 1 - ((((this.made - 1 - i) % LOG) + LOG) % LOG); this.drop(n); }
  }
  /** What changed since this was last asked. (It starts out level, and the picture is given the whole of it then.) */
  patches(): Patch[] { const d = this.dirty; this.dirty = []; return d; }
}
