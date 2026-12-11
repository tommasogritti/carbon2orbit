// How each head of stock holds herself this frame, worked out once for the picture (gfx3d/survey.ts, uStockT): her legs through
// her stride, her neck and head, the ground under her. Lengths are in units of the shapes in the shader, a sheep's 0.8 m and a
// cow's 1 m (times her own size). In her own frame: ahead +z, her right +x, her feet at y 0.
import { heightAt, type Land } from './land';
import { stride, type Beast, type Stock } from './stock';

/** How many are drawn, the nearest; how many groups they can be of; how many rows the picture is given of each; and how many rows
 *  there are with the crabs', which come after them in the same texture (crabs.ts). */
export const STOCK_N = 24, STOCK_G = 4, STOCK_OWN = 11, STOCK_ROWS = STOCK_OWN + 5;
const TAU = Math.PI * 2, REACH = 320, clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), mix = (a: number, b: number, t: number) => a + (b - a) * t, fract = (x: number) => x - Math.floor(x);
/** A sheep's measures, and a cow's: a unit (m), how far ahead of her feet her middle is, the ball that holds her (its height and its
 *  size, m); a leg's place out from her middle and the height it leaves her body, and how far ahead (fore, hind); the longest reach
 *  of a foot; how high one lifts at a walk; how low she lies; the height of a foot's joint. (The shader has the legs' places too.) */
const M = [
  { unit: 0.8, mid: 0.17, ballY: 0.45, ballR: 0.76, x: 0.135, hip: 0.5, z: [0.37, -0.44], reach: 0.34, lift: 0.055, down: 0.3, foot: 0.035, w: 0.4 },
  { unit: 1, mid: 0.2, ballY: 0.84, ballR: 1.4, x: 0.175, hip: 0.86, z: [0.5, -0.62], reach: 0.42, lift: 0.07, down: 0.55, foot: 0.115, w: 0.55 },
];

export class StockPose {
  /** The rows (a texture STOCK_N wide), and the rings round the groups: middle x, z, size (0: none), from + to / 100. */
  rows = new Float32Array(STOCK_N * 4 * STOCK_ROWS); rings = new Float32Array(STOCK_G * 4);
  private put(i: number, row: number, a: number, b: number, c: number, d: number) { const k = (row * STOCK_N + i) * 4, r = this.rows; r[k] = a; r[k + 1] = b; r[k + 2] = c; r[k + 3] = d; }

  /** The stock as they stand at time t (s), seen from (cx, cz). */
  set(stock: Stock | null, L: Land, t: number, cx: number, cz: number) {
    this.rings.fill(0); if (!stock) return;
    const near = stock.all.map((q) => ({ q, d: Math.hypot(q.x - cx, q.z - cz) })).filter((q) => q.d < REACH).sort((a, b) => a.d - b.d).slice(0, STOCK_N);
    const order = [...new Set(near.map((n) => n.q.of))].slice(0, STOCK_G); let i = 0;
    order.forEach((of, g) => {
      const a = near.filter((n) => n.q.of === of).map((n) => n.q), x = a.reduce((s, q) => s + q.x / a.length, 0), z = a.reduce((s, q) => s + q.z / a.length, 0);
      this.rings.set([x, z, Math.max(...a.map((q) => Math.hypot(q.x - x, q.z - z))) + 2, i + (i + a.length) / 100], g * 4); for (const q of a) this.pose(q, L, t, i++);
    });
  }
  private pose(q: Beast, L: Land, t: number, i: number) {
    const cow = q.kind > 0, m = M[cow ? 1 : 0], sz = q.size * m.unit, fx = Math.sin(q.hd), fz = -Math.cos(q.hd), y = heightAt(L, q.x, q.z);
    const rise = (x: number, z: number) => clamp((heightAt(L, q.x + x * m.w, q.z + z * m.w) - heightAt(L, q.x - x * m.w, q.z - z * m.w)) / (2 * m.w), -0.5, 0.5), up = rise(fx, fz), across = rise(-fz, fx);
    const go = clamp(q.gait, 0, 1), trot = clamp(q.gait - 1, 0, 1), run = clamp(q.gait - 2, 0, 1), ph = q.step, no = q.seed;
    const bob = -m.down * q.lie + 0.018 * trot * (1 - run) * Math.sin(2 * TAU * ph) + 0.05 * run * Math.sin(TAU * ph), tip = 0.11 * run * Math.sin(TAU * ph + 1.2);
    this.put(i, 0, q.x + fx * m.mid * sz, y + m.ballY * q.size, q.z + fz * m.mid * sz, m.ballR * q.size);
    this.put(i, 1, sz, q.kind, no, q.lie); this.put(i, 2, y, up, bob, tip); this.put(i, 3, q.x, q.z, Math.cos(q.hd), Math.sin(q.hd));
    // her feet: each on the ground, going straight back under her, for its share of the stride, and then swung forward clear of it. At a walk they go one after another, at a trot in diagonal pairs, at a gallop the hind two and then the fore
    const duty = mix(mix(0.65, 0.45, trot), 0.3, run), A = Math.min((stride(cow, q.v) * Math.min(1, q.v / 0.15) * duty * 0.5) / sz, m.reach), H = mix(mix(m.lift, 0.1, trot), 0.16, run) * go;
    for (let k = 0; k < 4; k++) {   // the left fore and hind, then the right: how high the knee and how far ahead, and the same for the foot
      const fore = k % 2 === 0, sd = k >> 1, u = fract(ph + sd * mix(0.5, 0.1, run) + (fore ? mix(0.25, 0.5, trot) : 0)), w = Math.max(u - duty, 0) / (1 - duty), hz = m.z[k % 2], hy = m.hip + bob + tip * hz, lift = H * Math.sin(Math.PI * w);
      const dz = (u < duty ? A * (1 - (2 * u) / duty) : mix(-A, A, w * w * (3 - 2 * w))) + (1 - go) * (cow ? 0.07 : 0.045) * Math.sin(no * 1.7 + k * 2.4);   // (standing, not square on all four)
      const ty = m.foot + lift + across * m.x * (sd * 2 - 1), tz = hz + dz - (cow && !fore ? 0.06 : 0), n = cow ? (fore ? 0.56 : 0.47) : 0.5;
      this.put(i, 4 + k, mix(hy, ty, n) + (fore ? 0.2 : 0.3) * lift, mix(hz, tz, n) + (fore ? 0.015 + 0.5 * lift : (cow ? -0.12 : -0.085) - 0.25 * lift), ty, tz);
    }
    // her neck and head: down to the grass, level as she walks, or up with her face held nose down, as they do
    const lv = clamp(q.head / 0.55, 0, 1), al = clamp((q.head - 0.55) / 0.45, 0, 1), gz = 1 - lv, nod = 0.05 * go * (1 - run) * Math.sin(2 * TAU * ph) + 0.05 * gz * (1 - go) * Math.sin(t * 4.6 + no);
    const th = (cow ? mix(mix(1.16, 0.08, lv), -0.42, al) : mix(mix(1.12, 0.22, lv), -0.16, al)) + nod, pt = cow ? mix(mix(0.36, 0.72, lv), 1, al) : mix(mix(0.3, 0.62, lv), 0.82, al);
    const yaw = mix(0.22 * Math.sin(t * 0.6 + no * 1.3), 0.3 * Math.sin(t * 0.21 + no), al) * (1 - trot);
    if (cow) this.put(i, 8, 1.02 - 0.06 * gz, 0.56, 0.05, 0.5); else this.put(i, 8, 0.72 - 0.05 * gz, 0.42, mix(0.13, 0.08, gz), mix(0.24, 0.37, gz));
    this.put(i, 9, Math.cos(th), Math.sin(th), Math.cos(pt), Math.sin(pt)); this.put(i, 10, Math.cos(yaw), Math.sin(yaw), 0, 0);
  }
}
