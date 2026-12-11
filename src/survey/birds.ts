// The birds over the land, for the picture alone (like thrown.ts: nothing is hit by them, and the rules and the bot know nothing
// of them): black-backed gulls (karoro) that go by in a loose string, as they do on their way to roost, along the shore on the
// wind the cliffs turn up or straight across the headland; and a harrier (kāhu) that quarters the pasture, up and down it and low, with a rise at every turn. How
// they fly is the game's own; their size and the way they hold their wings (a gull's bent at the wrist, a harrier's in a shallow
// V) are the birds'. Each flies over the land and not with the camera: what the bike does makes no difference to them.
import { at, heightAt, type Land } from './land';

/** How many birds the picture is handed (gfx3d/survey.ts, uBird): the gulls, then the harrier. */
export const BIRDS = 5;
const GULLS = 4, TAU = Math.PI * 2, STEP = 15;   // (STEP: between the points of the shoreline, m)
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const wrap = (a: number) => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };

export class Birds {
  /** Where each bird is and which way it goes: x, y, z, heading (rad). */
  at = new Float32Array(BIRDS * 4);
  /** How each flies: its kind (1 a gull, 2 a harrier, 0 none), the beat of its wings (rad), its bank (rad; plus: the right wing
   *  up), and how much it is gliding, 0..1. */
  how = new Float32Array(BIRDS * 4);
  private t = 0; private cam = [NaN, NaN, 0];   // (the camera: where it was, and how fast it goes)
  private line: [number, number][] = [];
  private g = { s: 0, dir: 1, on: false, wait: 2, v: 12, over: false, x: 0, z: 0, a: 0 };   // the string of gulls: how far along the shore its first is, and which way it goes; or (over) how far along a line across the land, from where, and its bearing
  private h = { x: 0, z: 0, hd: 0, ax: 0, az: 0, tx: 0, tz: 0, turn: 0, on: false };   // the harrier: where it is, the middle of the ground it works, and where it is making for
  private b = Array.from({ length: BIRDS }, () => ({ x: 0, y: 0, z: 0, hd: 0, bank: 0, gl: 1, ph: Math.random() * TAU, set: false }));
  constructor(private L: Land) { this.line = this.shoreline(); }

  /** The way inland at a place by the shore (a unit vector), from how far it is to the sea. */
  private inland(x: number, z: number): [number, number] {
    const L = this.L, gx = at(L, x + 15, z)[1] - at(L, x - 15, z)[1], gz = at(L, x, z + 15)[1] - at(L, x, z - 15)[1], l = Math.hypot(gx, gz) || 1;
    return [gx / l, gz / l];
  }
  /** The shore from one end of the land to the other, as a line of points a bird could fly: followed from its middle both ways, then drawn out smooth. */
  private shoreline(): [number, number][] {
    const L = this.L, [bx, bz, side] = L.box, inBox = (x: number, z: number) => x > bx + 60 && z > bz + 60 && x < bx + side - 60 && z < bz + side - 60;
    const snap = (x: number, z: number): [number, number] => { for (let k = 0; k < 5; k++) { const c = at(L, x, z)[1]; if (Math.abs(c) < 2) break; const [ix, iz] = this.inland(x, z), s = clamp(c, -60, 60); x -= ix * s; z -= iz * s; } return [x, z]; };
    let x0 = bx + side / 2, z0 = bz + side / 2; for (let k = 0; k < 80 && at(L, x0, z0)[1] > 60; k++) { const [ix, iz] = this.inland(x0, z0); x0 -= ix * 40; z0 -= iz * 40; } [x0, z0] = snap(x0, z0);
    const half = (dir: number) => { const out: [number, number][] = []; let x = x0, z = z0; for (let k = 0; k < 900; k++) { const [ix, iz] = this.inland(x, z), [nx, nz] = snap(x - iz * STEP * dir, z + ix * STEP * dir); if (!inBox(nx, nz) || Math.hypot(nx - x, nz - z) < 3 || (k > 20 && Math.hypot(nx - x0, nz - z0) < STEP)) break; x = nx; z = nz; out.push([x, z]); } return out; };
    let p: [number, number][] = [...half(-1).reverse(), [x0, z0], ...half(1)];
    for (let r = 0; r < 4; r++) p = p.map((_, i) => { let x = 0, z = 0, n = 0; for (let j = Math.max(0, i - 4); j <= Math.min(p.length - 1, i + 4); j++) { x += p[j][0]; z += p[j][1]; n++; } return [x / n, z / n]; });
    return p;
  }
  /** A place on that line, so many metres along it, and the way along it there (the sea is to the right of it); or on the line across the land, which is not quite straight. */
  private along(s: number): [x: number, z: number, tx: number, tz: number] {
    const g = this.g; if (g.over) { const tx = Math.sin(g.a), tz = -Math.cos(g.a), w = 18 * Math.sin(s / 85), k = (18 / 85) * Math.cos(s / 85), l = Math.hypot(1, k); return [g.x + tx * s - tz * w, g.z + tz * s + tx * w, (tx - tz * k) / l, (tz + tx * k) / l]; }
    const p = this.line, f = clamp(s / STEP, 0, p.length - 1.001), i = Math.floor(f), u = f - i, a = p[i], b = p[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, (b[0] - a[0]) / l, (b[1] - a[1]) / l];
  }
  /** Where a bird is now, and from how it moved its heading and its bank. Its height follows what is asked of it, slowly. */
  private put(i: number, x: number, y: number, z: number, dt: number, kind: number, flap: boolean, beat: number) {
    const b = this.b[i];
    if (!b.set) { b.x = x; b.y = y; b.z = z; b.set = true; b.hd = NaN; b.bank = 0; }
    const dx = x - b.x, dz = z - b.z; b.y += (y - b.y) * Math.min(1, dt * 0.7); b.x = x; b.z = z;
    if (Math.hypot(dx, dz) > 1e-4 && dt > 0) {
      const want = Math.atan2(dx, -dz); if (Number.isNaN(b.hd)) b.hd = want;
      const turn = wrap(want - b.hd) * Math.min(1, dt * 4); b.hd = wrap(b.hd + turn);
      b.bank += (clamp((-0.9 * turn) / dt, -0.7, 0.7) - b.bank) * Math.min(1, dt * 2.5);   // it leans into the turn: turning right, its right wing down
    }
    b.gl += ((flap ? 0 : 1) - b.gl) * Math.min(1, dt * 4); b.ph = (b.ph + dt * beat * TAU) % TAU;
    this.at.set([b.x, b.y, b.z, Number.isNaN(b.hd) ? 0 : b.hd], i * 4); this.how.set([kind, b.ph, b.bank, b.gl], i * 4);
  }
  /** On by dt (s), the camera at (cx, cz) looking along camHd. */
  step(dt: number, cx: number, cz: number, camHd: number) {
    const c = this.cam, v = Math.hypot(cx - c[0], cz - c[1]) / Math.max(dt, 1e-3); if (v < 60) c[2] += (v - c[2]) * Math.min(1, dt); c[0] = cx; c[1] = cz; this.t += dt; this.gulls(dt, cx, cz, camHd); this.harrier(dt, cx, cz, camHd);
  }

  /** The gulls: along the shore or over the land, past where the rider is, and on; a while after they have gone, some more. */
  private gulls(dt: number, cx: number, cz: number, camHd: number) {
    const L = this.L, t = this.t, g = this.g; if (this.line.length < 40) return;
    if (!g.on) {
      for (let i = 0; i < GULLS; i++) this.how[i * 4] = 0; if ((g.wait -= dt) > 0) return;
      g.v = 11 + 2 * Math.random(); g.on = true; for (let i = 0; i < GULLS; i++) this.b[i].set = false;
      g.over = at(L, cx, cz)[1] > 230 || Math.random() < 0.4;
      if (g.over) {   // across in front of him, where he will have got to by the time they come
        const side = Math.random() < 0.5 ? 1 : -1, d = 50 + 40 * Math.random() + (this.cam[2] * 150) / g.v; g.a = camHd + side * (1.1 + 0.7 * Math.random()); g.x = cx + Math.sin(camHd) * d - Math.sin(g.a) * 150; g.z = cz - Math.cos(camHd) * d + Math.cos(g.a) * 150; g.s = 0; g.dir = 1;
      } else {        // more often from behind him and on ahead: they are longer in sight
        let best = 1e9, s0 = 0; this.line.forEach((q, i) => { const d = Math.hypot(q[0] - cx, q[1] - cz); if (d < best) { best = d; s0 = i * STEP; } });
        const [, , tx, tz] = this.along(s0), ahead = tx * Math.sin(camHd) - tz * Math.cos(camHd) > 0 ? 1 : -1; g.dir = Math.random() < 0.65 ? ahead : -ahead; g.s = s0 - g.dir * (g.dir === ahead ? 130 : 300);
      }
    }
    g.s += g.dir * g.v * dt; let near = 1e9; const end = (this.line.length - 2) * STEP;
    for (let i = 0; i < GULLS; i++) {
      const s = g.s - g.dir * ([0, 13, 31, 47][i] + 5 * Math.sin(0.23 * t + i * 1.7)), [x0, z0, tx, tz] = this.along(s), out = 7 + 4 * Math.sin(0.27 * t + i * 2.3) + i * 2.5, x = x0 - tz * out, z = z0 + tx * out;
      const up = g.over ? Math.max(0, heightAt(L, x, z), heightAt(L, x + tx * 20 * g.dir, z + tz * 20 * g.dir)) + 13 : Math.max(6, Math.max(0, heightAt(L, x0 + tz * 24, z0 - tx * 24)) * 0.8 + 5, heightAt(L, x, z) + 4);   // where the land inside the shore is a cliff, they ride the wind up its face
      const cyc = (t + i * 2.9) % (6.5 + i * 1.1); this.put(i, x, up + 2.5 * Math.sin(0.33 * t + i * 1.3) + i * 1.4, z, dt, 1, cyc < (g.over ? 4 : 1.9), 2.9); near = Math.min(near, Math.hypot(x - cx, z - cz));
    }
    if ((g.over ? g.s > 620 : g.s <= 60 || g.s >= end) || (near > 420 && g.s > 0)) { g.on = false; g.wait = 3 + 8 * Math.random(); }
  }
  /** The harrier: over a patch of open ground ahead, in long legs, each a little across from the last. */
  private harrier(dt: number, cx: number, cz: number, camHd: number) {
    const L = this.L, h = this.h, fx = Math.sin(camHd), fz = -Math.cos(camHd), land = (x: number, z: number) => at(L, x, z)[1] > 70;
    const off = Math.hypot(h.ax - cx, h.az - cz), behind = (h.ax - cx) * fx + (h.az - cz) * fz < 0;
    if (!h.on || off > 520 || (behind && off > 280)) {   // he has left it: another patch, further on, and it comes in to it from beyond
      h.on = false; this.how[GULLS * 4] = 0;
      for (let k = 0; k < 4 && !h.on; k++) { const a = camHd + (Math.random() - 0.5) * 1.1, d = 150 - 20 * k, x = cx + Math.sin(a) * d, z = cz - Math.cos(a) * d, bx = x + Math.sin(a) * 170, bz = z - Math.cos(a) * 170;
        if (land(x, z)) { h.ax = x; h.az = z; const o = land(bx, bz) ? 1 : 0.2; h.x = x + (bx - x) * o; h.z = z + (bz - z) * o; h.hd = a + Math.PI; h.tx = x; h.tz = z; h.turn = 0; h.on = true; this.b[GULLS].set = false; } }
      if (!h.on) return;
    }
    if (Math.hypot(h.tx - h.x, h.tz - h.z) < 30) for (let k = 0; k < 8; k++) {   // the end of a leg: back across the patch
      const a = Math.atan2(h.ax - h.x, -(h.az - h.z)) + (Math.random() - 0.5) * 1.5, d = Math.hypot(h.ax - h.x, h.az - h.z) + 45 + 45 * Math.random(), x = h.x + Math.sin(a) * d, z = h.z - Math.cos(a) * d; h.tx = h.ax; h.tz = h.az; if (land(x, z) && d > 60) { h.tx = x; h.tz = z; break; } }
    const e = wrap(Math.atan2(h.tx - h.x, -(h.tz - h.z)) - h.hd); h.turn += (clamp(e * 0.8, -0.32, 0.32) - h.turn) * Math.min(1, dt * 1.6); h.hd = wrap(h.hd + h.turn * dt);   // (9 m/s and 0.32 rad/s: a turn 28 m in radius)
    h.x += Math.sin(h.hd) * 9 * dt; h.z -= Math.cos(h.hd) * 9 * dt;
    const g0 = heightAt(L, h.x, h.z), g1 = heightAt(L, h.x + Math.sin(h.hd) * 16, h.z - Math.cos(h.hd) * 16), floor = Math.max(g0, g1, 0);
    this.put(GULLS, h.x, floor + 5.5 + 1.5 * Math.sin(0.4 * this.t) + 24 * Math.abs(h.turn), h.z, dt, 2, this.t % 7 < 1.5 || Math.abs(h.turn) > 0.22, 2.1);
    const b = this.b[GULLS]; if (b.y < floor + 2.5) { b.y = floor + 2.5; this.at[GULLS * 4 + 1] = b.y; }
  }
  /** None to be seen (the last shot, where the years run past). */
  hide() { for (let i = 0; i < BIRDS; i++) { this.how[i * 4] = 0; this.b[i].set = false; } this.g.on = this.h.on = false; }
}
