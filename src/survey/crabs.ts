// The crabs on the shore of "Go Find the Launch Site" in XG: purple rock crabs, which live in groups round the crevices where the
// bare platform meets the sand, and walk out over the sand to feed. For the picture alone: the rules know nothing of them, and no
// crab is ever run over. How they go about, run and step is after what is written of shore crabs (docs/PROJECT_SPEC.md §10.30):
//  - Left alone, a crab goes sideways in short straight bouts with long pauses between, mostly with the same side leading, a claw to its mouth and then the other.
//  - It sees the bike coming from a long way off, stops dead and stands taller. When the bike is a second or two away it runs, not
//    straight off but for its refuge (its own crevice, or rock or water if they are nearer), in dashes with a dead stop between.
//  - On rock it goes down a crevice, and later looks out before it comes up; on sand there is nowhere to go down, so it stops well clear and lies low.
//  - Only one that the bike stands right over puts its claws up. A sheet of water over it makes it clamp down until the water has drained.
// Each foot leaves its print where it comes down in sand (prints.ts), and the way out from the crevice of every crab first seen
// is there already, from before. No Phaser, no WebGL.
import { at, heightAt, type Land } from './land';
import { STOCK_N, STOCK_OWN } from './stockPose';
import { lap, reach, sandK, sheetOver, type Lap } from './shore';
import { Prints } from './prints';

/** The bike, as a crab sees it: where, which way it is going (rad) and how fast (m/s), and how high over the ground (m). */
export interface Seen { x: number; z: number; crs: number; v: number; up: number }
/** What it is doing: at rest or feeding; on a bout of walking; stopped and watching; in a dash; stopped between dashes; down a crevice; looking out of it; lying low in the open; claws up at a bike over it. */
export const REST = 0, WALK = 1, WATCH = 2, DASH = 3, CATCH = 4, HID = 5, PEEK = 6, LOW = 7, CLAWS = 8;
export interface Crab {
  key: string; hx: number; hz: number; x: number; z: number; own: number; size: number; grown: number;
  /** The way it faces (rad), which side leads (1 its right), and the way it is going (a unit vector; not always square to it: a shuffle to its food). */
  hd: number; lead: number; dx: number; dz: number; turn: number;
  v: number; step: number; stride: number; act: number; t: number; left: number; jolt: number; picks: number;
  claw: number; sink: number; low: number; go: number; run: number; tall: number; lap: Lap; sand: number; far: number; way: boolean;
}
/** The side of a group's cell (m); how far round the bike crabs are kept in mind, and dropped; how far they are drawn from the camera (m). */
const CELL = 8, NEAR = 24, GONE = 32, DRAW = 30;
const TAU = Math.PI * 2, clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), mix = (a: number, b: number, k: number) => a + (b - a) * k, wrap = (a: number) => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };
/** 0..1 for a cell and a number, always the same. */
const hash = (i: number, j: number, k: number) => { let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1442695041)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// ---- the legs, as the picture steps them too (gfx3d/survey.ts: crabSD): four pairs, 0 the foremost. At size 1 (m): how far out each pair stands and how far ahead its feet come down
const OUT = [0.868, 0.978, 0.912, 0.802].map((k) => k * 0.17), FORE = [0.091, 0.021, -0.049, -0.119];
/** Where a leg is in the step, against the crab's own count of steps: the pairs one after the other by turns, a side against the other. */
const phase = (i: number, right: boolean) => 0.5 * (i % 2) + 0.1 * Math.floor(i / 2) + (right ? 0 : 0.5);
/** The length of a step (m) at a speed, and the share of it a foot is on the ground, from a walk to a run. */
const strideOf = (v: number, size: number) => size * clamp(0.1 + 0.13 * v, 0.11, 0.34), duty = (run: number) => mix(0.65, 0.38, run);

export class Crabs {
  /** Those kept in mind now. */
  readonly live = new Map<string, Crab>();
  readonly prints = new Prints();
  /** A ring that holds the ones drawn: its middle (x, z), its size (m; 0: none), and how many. */
  ring = new Float32Array(4);
  private groups = new Map<string, Omit<Crab, 'lap'>[]>(); private trod = new Map<string, number>(); private scan = 0; private seed = 5; private ran = false;
  constructor(private L: Land) {}
  private rnd() { return (this.seed = (this.seed * 1664525 + 1013904223) >>> 0) / 4294967296; }
  private sandAt(x: number, z: number) { return sandK(x, z, heightAt(this.L, x, z)); }
  /** Whether a crab can stand here: the shore, not a face and nothing growing; down to `low` (m). */
  private fits(x: number, z: number, low = 0.02) { const L = this.L, [h, , grow] = at(L, x, z); return h > low && h < 1.5 && grow < 0.3 && Math.hypot(heightAt(L, x + 0.6, z) - heightAt(L, x - 0.6, z), heightAt(L, x, z + 0.6) - heightAt(L, x, z - 0.6)) < 0.5; }
  /** The group of a cell: three to seven round a spot on the rock, most where sand lies within a few steps of it, now and then out on the bare platform. */
  private group(i: number, j: number) {
    const key = i + ',' + j, had = this.groups.get(key); if (had) return had; const out: Omit<Crab, 'lap'>[] = []; this.groups.set(key, out);
    const x = (i + 0.15 + 0.7 * hash(i, j, 1)) * CELL, z = (j + 0.15 + 0.7 * hash(i, j, 2)) * CELL; if (!this.fits(x, z) || this.sandAt(x, z) > 0.35) return out;
    let edge = false; for (let a = 0; a < 8 && !edge; a++) for (const r of [1.5, 3]) if (this.sandAt(x + r * Math.cos(a * 0.785), z + r * Math.sin(a * 0.785)) > 0.6) edge = true;
    if (hash(i, j, 3) > (edge ? 0.75 : 0.15)) return out;
    for (let k = 0, n = 3 + Math.floor(5 * hash(i, j, 4)); k < n; k++) { const q = (m: number) => hash(i * 7 + k, j * 13 - k, m), a = q(5) * TAU, r = 0.35 + 1.1 * q(6), hx = x + r * Math.cos(a), hz = z + r * Math.sin(a); if (!this.fits(hx, hz)) continue;
      out.push({ key: key + ',' + k, hx, hz, x: hx, z: hz, own: q(7), size: 0.75 + 0.5 * q(8) ** 1.5, grown: 0, hd: q(9) * TAU, lead: q(10) < 0.5 ? -1 : 1, dx: 1, dz: 0, turn: 0, v: 0, step: q(7) * 9, stride: 0.1, act: REST, t: 6 * q(11), left: 0, jolt: -1, picks: 9 * q(12), claw: 0, sink: 0, low: 0, go: 0, run: 0, tall: 0, sand: 0, far: 0, way: edge }); }
    return out;
  }
  /** Bring to mind the crabs round a place, and drop the ones left behind (`up`: as a ride begins, so they are there already; else one or two at a time, so that no frame has many trails to tread). */
  look(cx: number, cz: number, up: boolean) {
    const L = this.L; for (const [k, c] of this.live) if (Math.hypot(c.x - cx, c.z - cz) > GONE) this.live.delete(k);
    let shore = false; for (let a = 0; a < 8 && !shore; a++) for (const r of [0, 9, 18, 24]) if (heightAt(L, cx + r * Math.cos(a * 0.785), cz + r * Math.sin(a * 0.785)) < 1.6) { shore = true; break; }
    if (!shore) return; const n = Math.ceil(NEAR / CELL) + 1, ci = Math.floor(cx / CELL), cj = Math.floor(cz / CELL);
    let room = up ? 1e9 : 1; for (let j = cj - n; j <= cj + n; j++) for (let i = ci - n; i <= ci + n; i++) for (const g of this.group(i, j)) if (!this.live.has(g.key) && Math.hypot(g.hx - cx, g.hz - cz) < NEAR && room-- > 0) {
      const c: Crab = { ...g, lap: lap(L, g.hx, g.hz) }; if (c.way) this.wander(c); c.lap = lap(L, c.x, c.z); c.sand = sandK(c.x, c.z, c.lap.h); c.grown = up ? 1 : 0; this.live.set(g.key, c); }
  }
  /** Walk a crab out of its crevice on to the sand, as it has since the tide: it stands at the end of its trail. The same every time; and the trail is not trodden twice. */
  private wander(c: Crab) {
    const had = this.trod.get(c.key), fresh = had === undefined || had < this.prints.made - 12000; let s = Math.floor(c.own * 1e9); const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; if (fresh) this.trod.set(c.key, this.prints.made);
    let best = 0, way = 0; for (let a = 0; a < 12; a++) { const b = (a * TAU) / 12 + c.own, x = Math.sin(b), z = -Math.cos(b), q = [1, 2, 3].reduce((t, r) => t + (this.fits(c.hx + x * r, c.hz + z * r, 0.06) ? this.sandAt(c.hx + x * r, c.hz + z * r) : -1), 0.3 * rnd()); if (q > best) { best = q; way = b; } }
    if (best < 1) return; let left = 2.5 + 5 * rnd(); c.hd = way - (c.lead * Math.PI) / 2;
    while (left > 0) {   // bout after bout: a new heading, and back towards home when it is far enough out
      const far = Math.hypot(c.x - c.hx, c.z - c.hz), home = Math.atan2(c.hx - c.x, -(c.hz - c.z)); if (rnd() < 0.2) c.lead = -c.lead; const now = c.hd + (c.lead * Math.PI) / 2, to = far > 3.5 || this.sandAt(c.x + 0.4 * Math.sin(now), c.z - 0.4 * Math.cos(now)) < 0.4 && far > 1 ? home + (rnd() - 0.5) : now + (rnd() < 0.5 ? -1 : 1) * (0.17 + 0.5 * rnd());
      const h1 = to - (c.lead * Math.PI) / 2, d = wrap(h1 - c.hd); for (let k = 0; k < 6; k++) { c.hd += d / 6; if (fresh) this.tread(c, 0, (Math.abs(d) / 6) * 0.12, c.lap, 0); else c.step += c.lead * 0.1; }
      c.dx = Math.sin(to); c.dz = -Math.cos(to); const bout = 0.15 + 0.5 * rnd(); let p: Lap | undefined;
      for (let l = 0; l < bout; l += 0.03) { const x = c.x + c.dx * 0.03, z = c.z + c.dz * 0.03; if (!this.fits(x, z, 0.05)) break; c.x = x; c.z = z; if (!p || l % 0.15 < 0.03) { p = lap(this.L, x, z); c.sand = sandK(x, z, p.h); } if (fresh) this.tread(c, 0.03, 0.03, p, 0); else c.step += (c.lead * 0.03) / strideOf(0.1, c.size); }
      left -= bout + 0.05; }
  }
  /** It has gone `on` (m) the way it is going, on feet that have gone `walked`: move the step along, and leave a print for every foot that came down on the way, if it is on sand the last wave has left. */
  private tread(c: Crab, on: number, walked: number, p: Lap, run: number) {
    c.stride = strideOf(c.v || 0.1, c.size); const dir = c.lead, was = c.step, now = (c.step += (dir * walked) / c.stride), be = duty(run), A = (be * c.stride) / 2; if (c.sand < 0.4 || p.h < 0.03) return;
    const ch = Math.cos(c.hd), sh = Math.sin(c.hd), damp = p.h < reach(p) + 0.12, firm = damp ? 1 : 0.7;
    for (const right of [true, false]) for (let i = 0; i < 4; i++) { if (i === 3 && run > 0.6) continue;   // (running, it carries its last pair)
      const f = phase(i, right), o = dir > 0 ? 0 : be, a = was + f - o, b = now + f - o; if (Math.floor(a) === Math.floor(b)) continue;
      const k = 1 - ((dir > 0 ? Math.floor(b) : Math.floor(a)) - a) / (b - a || 1), leads = right === dir > 0, X = (right ? 1 : -1) * OUT[i] * c.size + dir * A, Z = (FORE[i] - (leads ? 0 : 0.015)) * c.size, x = c.x - c.dx * on * k + ch * X + sh * Z, z = c.z - c.dz * on * k + sh * X - ch * Z;
      const soft = damp ? 1 : 1.5, j = 0.8 + 0.4 * this.rnd();   // in dry sand a print slumps wider and shallower
      if (leads) this.prints.add(x, z, c.dx, c.dz, (0.014 + 0.006 * run) * c.size, 0.0075 * soft * c.size, 0.0042 * firm * j * (1 - 0.4 * run), 0, p); else this.prints.add(x, z, c.dx, c.dz, mix(0.032, 0.06, run) * c.size, 0.0065 * soft * c.size, 0.0038 * firm * j * (1 + 0.45 * run), (0.0016 + 0.0016 * run) * firm, p); }
  }
  /** Where a crab in a fright makes for: its crevice if that is near, or the nearest rock or water; none on open sand. */
  private refuge(c: Crab): [number, number] | undefined {
    if (Math.hypot(c.hx - c.x, c.hz - c.z) < 4) return [c.hx - c.x, c.hz - c.z];
    for (const r of [1, 2, 3.5]) for (let a = 0; a < 8; a++) { const x = Math.cos(a * 0.785 + c.own) * r, z = Math.sin(a * 0.785 + c.own) * r, h = heightAt(this.L, c.x + x, c.z + z); if (h < 0.02 || (h < 1.5 && sandK(c.x + x, c.z + z, h) < 0.25)) return [x, z]; }
    return undefined;
  }
  /** Off it goes: for its refuge and away from the bike's line, in a dash of a metre or so. `again`: from a stop, on much the same line. */
  private dash(c: Crab, bike: Seen, again: boolean) {
    const fx = Math.sin(bike.crs), fz = -Math.cos(bike.crs), off = (c.x - bike.x) * -fz + (c.z - bike.z) * fx, s = Math.sign(off) || (c.own < 0.5 ? -1 : 1), ref = this.refuge(c); let x = -fz * s, z = fx * s;
    if (again) { const a = Math.atan2(c.dz, c.dx) + (this.rnd() - 0.5) * 0.7; x = Math.cos(a); z = Math.sin(a); }
    else if (ref) { const l = Math.hypot(...ref) || 1, u = ref[0] / l, w = ref[1] / l, across = (u * -fz + w * fx) * s < 0 && Math.abs(off) < 2.5 ? 0.15 : 0.6; x = u * across + x * (1 - across); z = w * across + z * (1 - across); }   // (but not through under its wheels)
    const l = Math.hypot(x, z) || 1; c.dx = x / l; c.dz = z / l; const way = Math.atan2(c.dx, -c.dz); if (!again || this.rnd() < 0.25) c.lead = Math.cos(way - c.hd - Math.PI / 2) >= 0 ? 1 : -1;
    c.turn = way - (c.lead * Math.PI) / 2; c.act = DASH; c.left = 0.6 + 1.2 * this.rnd(); c.jolt = -1;
  }
  /** `t`: the picture's clock, for the waves. */
  step(dt: number, bike: Seen, t: number) {
    this.prints.move(bike.x, bike.z); if ((this.scan -= dt) <= 0) { this.look(bike.x, bike.z, !this.ran); this.ran = true; this.scan = 0.04; } if (!this.live.size && !this.prints.made) return;
    const L = this.L, fx = Math.sin(bike.crs), fz = -Math.cos(bike.crs), all = [...this.live.values()], moving = bike.v > 0.8;
    for (const c of all) {
      const rx = c.x - bike.x, rz = c.z - bike.z, d = Math.hypot(rx, rz) || 1e-3, along = rx * fx + rz * fz, off = -rx * fz + rz * fx, miss = Math.abs(off), tta = along > 0 && moving ? along / bike.v : 1e9, rock = c.sand < 0.35;
      const threat = moving && (tta < 1 + 1.2 * c.own && miss < 4 || (bike.v < 3 || along > -1.5) && d < 2 + 2 * c.own), busy = c.act === DASH || c.act === CATCH || c.act === HID || c.act === PEEK; let want = 0; c.t -= dt; c.grown = Math.min(1, c.grown + dt * 2.5);
      const wet = c.lap.h < reach(c.lap) ? sheetOver(c.lap, t) : -1, under = wet > 0.004 && c.lap.h > 0.02;
      // ---- what it makes of the bike
      if (c.jolt >= 0 && (c.jolt -= dt) < 0 && !busy) { this.dash(c, bike, false); for (const o of all) if (o !== c && o.jolt < 0 && (o.act <= WATCH || o.act === LOW) && Math.hypot(o.x - c.x, o.z - c.z) < 1.2) o.jolt = 0.08 + 0.12 * this.rnd(); }   // (one that runs sets off those beside it)
      if (!busy && c.jolt < 0 && threat) c.jolt = 0.05 + 0.2 * this.rnd();
      else if (c.act <= WALK && moving && along > -1 && miss < 8 && (tta < 3.5 || d < 14)) { c.act = WATCH; c.t = 1.5 + 2 * c.own; }
      if (!moving && d < 1.2 && !busy && c.act !== CLAWS) { c.act = CLAWS; c.t = 1; }
      // a wheel is coming down on it: into the rock, or out from under in one quick sidestep
      const beneath = bike.up < 0.5 && miss < 0.3 && along > -0.95 && along < 0.95 + 0.22 * bike.v && moving; if (beneath && !rock && c.act !== HID) { const s = Math.sign(off) || 1; c.act = DASH; c.dx = -fz * s; c.dz = fx * s; c.left = 0.45; c.v = Math.max(c.v, 2.4); }
      // ---- what it does
      if (c.act === REST) { c.picks += dt; if (c.t <= 0) this.bout(c, 1); }
      else if (c.act === WALK) { want = c.left > 0 ? (Math.hypot(c.x - c.hx, c.z - c.hz) > (c.way ? 4.5 : 1.5) ? 0.25 : 0.08 + 0.07 * c.own) : 0; if (Math.abs(wrap(c.turn - c.hd)) > 0.15) want *= 0.2; if (c.left <= 0) { c.act = REST; c.t = this.rnd() < 0.14 ? 10 + 20 * this.rnd() : 2 + 8 * this.rnd() ** 1.5; c.picks = this.rnd() * 3; } }
      else if (c.act === WATCH) { if (c.t <= 0) { c.act = REST; c.t = 1 + 3 * this.rnd(); } }
      else if (c.act === DASH) { want = (1.2 + 0.7 * c.own) * Math.sqrt(c.size); if (c.left <= 0) { const home = Math.hypot(c.x - c.hx, c.z - c.hz) < 0.4; if (rock && (home || (threat && c.own < 0.6))) { c.act = HID; c.t = 6 + 14 * c.own; } else if (c.lap.h < 0) { c.act = HID; c.t = 8 + 10 * c.own; } else { c.act = CATCH; c.t = 0.15 + 0.35 * this.rnd(); } } }
      else if (c.act === CATCH) { if (c.t <= 0) { if (moving && along > -3 && (miss < 5 || d < 4)) this.dash(c, bike, true); else { c.act = LOW; c.t = d > 4 ? 3 + 3 * c.own : 8 + 12 * c.own; } } }
      else if (c.act === HID) { if (c.t <= 0 && (d > 4 || !moving)) { c.act = PEEK; c.t = 1 + 2 * c.own; } }
      else if (c.act === PEEK) { if (threat) { c.act = HID; c.t = 4 + 6 * c.own; } else if (c.t <= 0) { c.act = REST; c.t = 1 + 2 * this.rnd(); } }
      else if (c.act === LOW) { if (c.t <= 0) this.bout(c, 2); }
      else if (c.act === CLAWS) { c.turn = Math.atan2(-rx, rz); c.dx = rx / d; c.dz = rz / d; want = d < 1 ? 0.1 : 0; if (moving || d > 1.5) { c.act = LOW; c.t = 2 + 3 * c.own; } }
      // a sheet of water over it: it holds on where it is
      if (under && c.act !== DASH) want = 0; c.low += (((under && c.act !== DASH) || c.act === LOW || c.act === CATCH ? 1 : 0) - c.low) * Math.min(1, dt * 10); c.tall += ((c.act === WATCH ? 1 : 0) - c.tall) * Math.min(1, dt * 8);
      // ---- and how it gets there
      const dh = clamp(wrap(c.turn - c.hd), -1, 1) * Math.min(1, dt * 12), turned = c.act === REST || c.act === LOW || c.act === WATCH || under ? 0 : clamp(dh, (c.act === DASH ? -14 : -3) * dt, (c.act === DASH ? 14 : 3) * dt); c.hd += turned;
      c.v += (want - c.v) * Math.min(1, dt * (want > c.v ? 14 : 22)); let on = 0;
      if (c.v > 0.004) { const nx = c.x + c.dx * c.v * dt, nz = c.z + c.dz * c.v * dt; if (this.fits(nx, nz, c.act === DASH || c.lap.h < 0.03 ? -0.25 : 0.02)) { c.x = nx; c.z = nz; on = c.v * dt; c.left -= on; if (c.act === DASH && c.lap.h < -0.12) c.left = 0; } else { c.left = 0; c.v = 0; } }
      c.lap.h = heightAt(L, c.x, c.z); if (on) { if (Math.hypot(c.x - c.lap.x, c.z - c.lap.z) > 0.15) { c.lap = lap(L, c.x, c.z); c.sand = sandK(c.x, c.z, c.lap.h); } }
      const run = clamp((c.v - 0.3) / 1.2, 0, 1), walked = on + Math.abs(turned) * 0.12 * c.size; if (walked > 1e-5) this.tread(c, on, walked, { ...c.lap }, run);
      c.run += (run - c.run) * Math.min(1, dt * 12); c.go += ((walked / dt > 0.02 ? 1 : 0) - c.go) * Math.min(1, dt * 14);
      c.claw += ((c.act === CLAWS ? 0.85 + 0.15 * Math.sin(t * 5 + c.own * 30) : 0.06) - c.claw) * Math.min(1, dt * 7);
      const down = c.act === HID ? 1 : c.act === PEEK ? 0.55 : beneath && rock ? 1 : 0; c.sink += clamp(down - c.sink, -1.2 * dt, 6 * dt);
    }
    // two that meet step round each other
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const a = all[i], b = all[j], x = a.x - b.x, z = a.z - b.z, r = 0.16 * (a.size + b.size), l = Math.hypot(x, z); if (l >= r || l < 1e-4 || a.sink > 0.5 || b.sink > 0.5) continue; const k = Math.min(r - l, 0.4 * dt) / l / 2; a.x += x * k; a.z += z * k; b.x -= x * k; b.z -= z * k; }
    this.prints.wash(dt, t);
  }
  /** The next bout of walking: sideways, turned a little from the last, mostly with the same side leading; or a shuffle forward to something it has seen; or, too far out, back towards home. */
  private bout(c: Crab, calm: number) {
    const far = Math.hypot(c.x - c.hx, c.z - c.hz), r = this.rnd; c.act = WALK; if (calm < 2 && r.call(this) < 0.2) { c.turn = c.hd; c.dx = Math.sin(c.hd); c.dz = -Math.cos(c.hd); c.left = 0.05 + 0.05 * this.rnd(); return; }
    if (this.rnd() < 0.3) c.lead = -c.lead; let way = c.hd + (c.lead * Math.PI) / 2 + (this.rnd() < 0.5 ? -1 : 1) * (0.17 + 0.53 * this.rnd()), bout = 0.15 + 0.45 * this.rnd();
    if (far > (c.way ? 4 : 1.2) || c.lap.h < 0.03) { way = Math.atan2(c.hx - c.x, -(c.hz - c.z)) + (this.rnd() - 0.5) * 0.6; c.lead = Math.cos(way - c.hd - Math.PI / 2) >= 0 ? 1 : -1; bout = Math.min(far, 0.3 + 0.5 * this.rnd()); }
    c.turn = way - (c.lead * Math.PI) / 2; c.dx = Math.sin(way); c.dz = -Math.cos(way); c.left = bout;
  }
  /** Write those nearest the camera, which looks the way `hd` (rad), into the stock's texture, in the rows after theirs (survey.ts,
   *  crabSet): 0 where it stands and its size, 1 the way it faces (cos, sin), its steps and its claws, 2 the ground's rise ahead
   *  and to its right, how far down its crevice it is and a number of its own, 3 how much it is stepping, which claw is at its
   *  mouth, how far its feet swing to each side and how much of that is a run, 4 how high it holds its shell and how far it leans back. */
  draw(rows: Float32Array, cx: number, cz: number, hd: number) {
    const L = this.L, put = (i: number, r: number, v: number[]) => rows.set(v, ((STOCK_OWN + r) * STOCK_N + i) * 4), near: Crab[] = [];
    for (const c of this.live.values()) { const x = c.x - cx, z = c.z - cz; c.far = Math.hypot(x, z); if (c.far < DRAW && c.sink < 0.98 && x * Math.sin(hd) - z * Math.cos(hd) > 0.35 * c.far - 1.5) near.push(c); }   // (those behind the camera are no loss)
    near.sort((a, b) => a.far - b.far); this.ring.fill(0); if (!near.length) return;
    const edge = near.length > STOCK_N ? near[STOCK_N].far : DRAW; if (near.length > STOCK_N) near.length = STOCK_N;   // where more are in sight than can be drawn, the furthest come up by degrees
    near.forEach((c, i) => { const ch = Math.cos(c.hd), sh = Math.sin(c.hd), e = 0.12, rise = (x: number, z: number) => clamp((heightAt(L, c.x + x * e, c.z + z * e) - heightAt(L, c.x - x * e, c.z - z * e)) / (2 * e), -0.6, 0.6);
      const feeds = c.act === REST && c.picks % 6.5 < 4.2, k = c.grown * clamp((edge - c.far) / 2.5 + 0.05, 0.02, 1);
      put(i, 0, [c.x, heightAt(L, c.x, c.z), c.z, c.size * k]); put(i, 1, [ch, sh, c.step - Math.floor(c.step / 64) * 64, c.claw]); put(i, 2, [rise(sh, -ch), rise(ch, sh), clamp(c.sink, 0, 1), c.own]);
      put(i, 3, [c.go, feeds ? Math.sin(c.picks * TAU * (0.5 + 0.25 * c.own)) : 0, (duty(c.run) * c.stride) / 2 / c.size, c.run]); put(i, 4, [0.045 + 0.008 * c.go * (1 - c.run) + 0.023 * c.run + 0.014 * c.tall - 0.017 * c.low, 0.42 * clamp((c.claw - 0.1) / 0.8, 0, 1), 0, 0]); });
    const x = near.reduce((s, c) => s + c.x / near.length, 0), z = near.reduce((s, c) => s + c.z / near.length, 0); this.ring.set([x, z, Math.max(...near.map((c) => Math.hypot(c.x - x, c.z - z))) + 0.35, near.length]);
  }
}
