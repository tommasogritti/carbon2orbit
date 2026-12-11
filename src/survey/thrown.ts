// What is thrown in "Go Find the Launch Site" in XG, for the picture only (the rules keep the bike as a point on the ground and
// never read this): the turf, earth and stones the back tyre flings up behind it, and in a spill the bike going over and its
// rider thrown clear of it, or in deep water the bike stalled and settling. No Phaser, no WebGL here.
import { at, heightAt, type Land } from './land';

type V3 = [number, number, number];
type Ground = (x: number, z: number) => number;
const G = 9.81, clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), sstep = (a: number, b: number, x: number) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
/** The same sequence every time, so a spill looks the same twice over. */
function rng(seed: number) { let s = seed >>> 0; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }

/** A thing as the picture turns it (gfx3d/surveyRider.ts: bikeDir, manDir): by its heading, then leant about its length, then
 *  pitched about its width. Returns what says where a point of the thing (in its own frame: x right, y up, z forward) is from
 *  its origin, in the world. */
function frame(hd: number, lean: number, pitch: number): (x: number, y: number, z: number) => V3 {
  const ch = Math.cos(hd), sh = Math.sin(hd), cl = Math.cos(lean), sl = Math.sin(lean), cp = Math.cos(pitch), sp = Math.sin(pitch);
  // each of the world's axes in the thing's frame, as the shader works it out
  const local = (x: number, y: number, z: number): V3 => { const x1 = ch * x + sh * z, z1 = sh * x - ch * z, x2 = cl * x1 - sl * y, y2 = sl * x1 + cl * y; return [x2, cp * y2 - sp * z1, sp * y2 + cp * z1]; };
  const X = local(1, 0, 0), Y = local(0, 1, 0), Z = local(0, 0, 1);
  return (x, y, z) => [X[0] * x + X[1] * y + X[2] * z, Y[0] * x + Y[1] * y + Y[2] * z, Z[0] * x + Z[1] * y + Z[2] * z];
}

// The bike's outline, for standing it on the ground however it lies (as gfx3d/surveyRider.ts builds it; it pitches about a point
// PIV over its ground point): balls in its own frame (x, y, z, radius: the bar ends, the lamp, the tank, the seat, the carrier,
// the back guard, the silencer, the engine's covers, the mirrors), and its two wheels (the axle's height and place along it,
// the tyre's ring and its section).
const PIV = 0.32;
const HULL: [number, number, number, number][] = [[0.395, 1.095, 0.3, 0.02], [-0.395, 1.095, 0.3, 0.02], [0, 0.905, 0.53, 0.085], [0, 0.99, 0.13, 0.11], [0, 0.93, -0.4, 0.07], [0.115, 0.925, -1.04, 0.012], [-0.115, 0.925, -1.04, 0.012], [0, 0.76, -1.13, 0.03], [0.17, 0.685, -0.74, 0.04], [0.1, 0.42, 0, 0.1], [-0.1, 0.42, 0, 0.1], [0.325, 1.3, 0.27, 0.04], [-0.325, 1.3, 0.27, 0.04]];
const WHEELS: [number, number, number, number][] = [[0.31, -0.68, 0.246, 0.056], [0.33, 0.72, 0.272, 0.046]];
/** The rider's, about his middle, sprawled: his head, shoulders, hips, the pack on his back, his knees and his boots. */
const MAN: [number, number, number, number][] = [[0, 0.5, 0.07, 0.15], [0.2, 0.21, 0.03, 0.1], [-0.2, 0.21, 0.03, 0.1], [0.1, -0.22, -0.02, 0.14], [-0.1, -0.22, -0.02, 0.14], [0, 0.03, -0.25, 0.15], [0.14, -0.64, 0.03, 0.07], [-0.14, -0.64, 0.03, 0.07], [0.15, -1.02, 0.08, 0.08], [-0.2, -0.98, 0.1, 0.08]];
/** A point of the bike (in its own frame) from its ground point, in the world. */
function bikePoint(hd: number, lean: number, pitch: number) {
  const out = frame(hd, lean, pitch), oy = PIV - PIV * Math.cos(pitch), oz = -PIV * Math.sin(pitch);
  return (x: number, y: number, z: number) => out(x, y - oy, z - oz);
}
/** How high the bike's ground point has to be, lying as it does, for nothing of it to be under the ground. */
function bikeRest(ground: Ground, x: number, z: number, hd: number, lean: number, pitch: number) {
  const pt = bikePoint(hd, lean, pitch), o = pt(0, 0, 0), uy = pt(0, 1, 0)[1] - o[1], uz = pt(0, 0, 1)[1] - o[1], n = Math.hypot(uy, uz) || 1; let y = -1e9;
  const need = (lx: number, ly: number, lz: number, r: number) => { const w = pt(lx, ly, lz); y = Math.max(y, ground(x + w[0], z + w[2]) - w[1] + r); };
  for (const [lx, ly, lz, r] of HULL) need(lx, ly, lz, r);
  for (const [cy, cz, R, rs] of WHEELS) need(0, cy - (R * uy) / n, cz - (R * uz) / n, rs);   // (a wheel is a ring: it touches where its plane dips lowest)
  return y;
}
function manRest(ground: Ground, x: number, z: number, hd: number, roll: number, flip: number) {
  const out = frame(hd, roll, flip); let y = -1e9;
  for (const [lx, ly, lz, r] of MAN) { const w = out(lx, ly, lz); y = Math.max(y, ground(x + w[0], z + w[2]) - w[1] + r); }
  return y;
}

/** How each kind of spill goes: the share of its speed the bike keeps along the ground (and the most of it, m/s), how fast it is
 *  thrown aside (m/s), the share the rider keeps (and the most), and how hard he is thrown up. */
const HOW: Record<string, [number, number, number, number, number, number]> = {
  tree: [0.1, 2, 1.6, 0.34, 6.5, 1], rock: [0.12, 2.4, 1.3, 0.4, 7, 1.1], scrub: [0.06, 1.2, 0, 0.3, 5, 1.05], sheep: [0.4, 7, 1, 0.55, 9, 0.9], cow: [0.2, 4.5, 1.2, 0.5, 9, 1],   // (a cow stands her ground: the bike stops, more or less)
 
  hard: [0.5, 9, 0.5, 0.6, 9, 0.8], trick: [0.45, 9, 0.8, 0.55, 9, 0.6],   // (trick: landed before it was the right way up)
  cliff: [0.5, 9, 0, 0.6, 9, 0.75], sea: [0.3, 5, 0, 0.5, 7, 0.75],
  slide: [0.75, 11, 0.9, 0.6, 9, 0.35],   // slid out (a lowside): the bike goes down on the side it leant to and slides on along its path; the rider low, after it
};
/** The bike at the moment it went: where the picture stood it, how fast it was going along its path and upward (m/s), the way the
 *  path ran (`crs`: in a slide not the way the bike pointed, `hd`), why it went, and where what it hit stands. */
export interface Fall { x: number; y: number; z: number; hd: number; crs?: number; lean: number; pitch: number; v: number; vy: number; why: string; hitAt?: [number, number] }

/**
 * A spill as the picture shows it. The bike goes over its front wheel, comes down on its side and slides and turns to a stop,
 * its wheels still going round. The rider is thrown up and on, turning head over heels with his arms and legs flying, comes
 * down (onto the top of thick scrub, where that is what he went into) and slides to rest, sprawled.
 */
export class Spill {
  t = 0;
  /** The bike as the picture stands it: its ground point, heading, lean and pitch; how much further its wheels have turned (rad), and how fast they still turn (as a speed over the ground, m/s). */
  bike: V3; hd: number; lean: number; pitch: number; spin = 0; wheel: number;
  /** The rider: his middle, the way he faces, how far he has turned head over heels and rolled about his length, how far his limbs have waved (rad), and how far he has come to rest 0..1. */
  man: V3; yaw: number; flip: number; roll = 0; wave = 0; lie = 0;
  /** What has just happened, for the sound: 'thud' the rider came down, 'knock' the bike struck the ground. */
  ev: string[] = [];
  /** The side the bike goes down on and its rider is thrown to: 1 its right, -1 its left. */
  readonly side: number;
  private bv: V3; private bw: number; private byaw: number; private rest0: number;
  private mv: V3; private mw: number; private landed = false; private target = 0; private slid = false;
  private bed: Ground; private top: Ground; private off?: [x: number, z: number, r: number];
  constructor(L: Land, f: Fall) {
    const fx = Math.sin(f.crs ?? f.hd), fz = -Math.cos(f.crs ?? f.hd), rx = -fz, rz = fx, v = Math.max(Math.abs(f.v), 3), dir = f.v < 0 ? -1 : 1, how = HOW[f.why] || HOW.hard;
    // which side it goes: away from what it hit; else the way it was leaning
    const hit = f.hitAt ? (f.hitAt[0] - f.x) * rx + (f.hitAt[1] - f.z) * rz : 0; this.side = Math.abs(hit) > 0.05 ? -Math.sign(hit) : f.lean < 0 ? -1 : 1;
    // what a thing comes down on: the ground, or the sea's top over deep water; and for the rider the top of thick scrub, which catches him
    this.bed = (x, z) => Math.max(heightAt(L, x, z), -0.25);
    this.top = (x, z) => { const [h, , grow] = at(L, x, z); return Math.max(h, -0.25) + 0.75 * Math.max(0, grow - 0.5); };
    if (f.hitAt && (f.why === 'rock' || f.why === 'tree')) this.off = [f.hitAt[0], f.hitAt[1], f.why === 'rock' ? 1.7 : 0.8];   // a rock or a trunk stands where it stood: the bike comes down beside it, not in it
    this.bike = [f.x, f.y, f.z]; this.hd = f.hd; this.lean = f.lean; this.pitch = f.pitch; this.wheel = v; this.rest0 = bikeRest(this.bed, f.x, f.z, f.hd, f.lean, f.pitch);
    const bu = Math.min(v * how[0], how[1]) * dir, bl = how[2] * this.side * (0.7 + 0.02 * v);
    this.bv = [fx * bu + rx * bl, Math.min(0.2 * v, 3.5) + 0.3 * Math.max(f.vy, 0), fz * bu + rz * bl];
    this.bw = -clamp(0.55 * v, 4.5, 10) * dir; this.byaw = this.side * (0.8 + 0.07 * v);
    // the rider leaves the seat: on, up, and a little to the side the bike goes
    const seat = bikePoint(f.hd, f.lean, f.pitch)(0, 1.2, -0.16), mu = Math.min(v * how[3], how[4]) * dir, ml = how[2] * this.side * 0.8;
    this.man = [f.x + seat[0], f.y + seat[1], f.z + seat[2]]; this.yaw = f.hd; this.flip = f.pitch;
    this.mv = [fx * mu + rx * ml, clamp(3.4 + 0.2 * v, 4.4, 7.2) * how[5], fz * mu + rz * ml]; this.mw = -(5.5 + 0.12 * v) * dir;
    if (f.why === 'slide') { this.slid = true; this.bw *= 0.15; this.byaw *= 1.7; this.mw *= 0.45; }   // slid out, it goes down on its side and slides on, turning, rather than over its front wheel; the rider rolls rather than tumbles
  }
  step(dt: number) {
    const t = (this.t += dt), b = this.bike, m = this.man;
    // ---- the bike
    const k = Math.exp(-dt / (this.slid ? 0.8 : 0.45)); this.bv[0] *= k; this.bv[2] *= k; b[0] += this.bv[0] * dt; b[2] += this.bv[2] * dt;
    if (this.off) { const dx = b[0] - this.off[0], dz = b[2] - this.off[1], d = Math.hypot(dx, dz) || 1e-3, push = Math.min(this.off[2] - d, 3.5 * dt); if (push > 0) { b[0] += dx / d * push; b[2] += dz / d * push; } }
    this.hd += this.byaw * dt; this.byaw *= Math.exp(-dt / 0.5);
    this.pitch += this.bw * dt; this.bw *= Math.exp(-dt / 0.55);
    this.lean += (this.side * 1.24 - this.lean) * (1 - Math.exp(-dt * (1.2 + 4 * Math.min(t, 1))));
    this.spin += (this.wheel / 0.31) * dt; this.wheel *= Math.exp(-dt / 0.9);
    const rest = bikeRest(this.bed, b[0], b[2], this.hd, this.lean, this.pitch);
    this.bv[1] -= G * dt; b[1] += this.bv[1] * dt;
    if (b[1] <= rest) {   // on the ground: going over, it is carried up by whatever of it is under it; coming down hard, it knocks and bounces a little
      if (this.bv[1] < -2.2) { this.ev.push('knock'); this.bv[1] *= -0.28; } else this.bv[1] = clamp((rest - this.rest0) / Math.max(dt, 1e-3), 0, 3.5);
      b[1] = rest;
    }
    this.rest0 = rest;
    // ---- the rider
    if (!this.landed) {
      this.mv[1] -= G * dt; m[0] += this.mv[0] * dt; m[1] += this.mv[1] * dt; m[2] += this.mv[2] * dt;
      this.flip += this.mw * dt; this.roll = 0.35 * Math.sin(t * 4.3) * this.side; this.wave += 9 * dt;
      const low = manRest(this.top, m[0], m[2], this.yaw, this.roll, this.flip);
      if (m[1] <= low && (this.mv[1] < 0 || t > 0.3)) {   // down: he goes on round to the next way of lying flat, on his front or on his back
        this.landed = true; m[1] = low; this.ev.push('thud');
        const s = Math.sign(this.mw) || -1; this.target = s * (Math.PI / 2 + Math.PI * Math.max(0, Math.ceil((s * this.flip - Math.PI / 2) / Math.PI)));
      }
    } else {
      const k2 = Math.exp(-dt * 3.2); this.mv[0] *= k2; this.mv[2] *= k2; m[0] += this.mv[0] * dt; m[2] += this.mv[2] * dt;
      this.flip += (this.target - this.flip) * (1 - Math.exp(-dt * 9)); this.roll *= Math.exp(-dt * 6);
      this.lie += (1 - this.lie) * (1 - Math.exp(-dt * 5)); this.wave += 9 * dt * (1 - this.lie);
      m[1] += (manRest(this.top, m[0], m[2], this.yaw, this.roll, this.flip) - m[1]) * (1 - Math.exp(-dt * 16));
    }
  }
}

/**
 * The engine drowned in deep water (model.ts, DROWN): nobody is thrown. The bike is carried on against the water for a metre or
 * so and stops, its back wheel spinning down; then it settles a hand's depth into the soft bed and tips slowly over to the side
 * it was leaning, its rider still on it with a foot down.
 */
export class Sink {
  t = 0;
  /** The bike as the picture stands it, as in Spill; how much further its wheels have turned (rad), and how fast they still turn (m/s). */
  bike: V3; hd: number; lean: number; pitch: number; spin = 0; wheel: number;
  private v: number; private readonly side: number; private readonly p0: number; private readonly L: Land;
  constructor(L: Land, f: Fall) {
    this.L = L; this.bike = [f.x, f.y, f.z]; this.hd = f.crs ?? f.hd; this.lean = f.lean; this.pitch = this.p0 = f.pitch;
    this.v = clamp(f.v, -3, 4); this.wheel = Math.abs(f.v) + 2; this.side = f.lean < -0.02 ? -1 : 1;
  }
  step(dt: number) {
    const t = (this.t += dt), b = this.bike, k = Math.exp(-dt / 0.35);
    b[0] += Math.sin(this.hd) * this.v * dt; b[2] -= Math.cos(this.hd) * this.v * dt; this.v *= k;
    b[1] = heightAt(this.L, b[0], b[2]) - 0.14 * sstep(0.2, 1.6, t);   // (the bike's ground point: a hand's depth into the sand)
    this.lean += (this.side * 0.32 * sstep(0.5, 2.2, t) - this.lean) * (1 - Math.exp(-dt * 3));
    this.pitch = this.p0 - 0.05 * sstep(0.2, 1.6, t);   // (the front, heavier, a little lower)
    this.spin += (this.wheel / 0.31) * dt; this.wheel *= Math.exp(-dt / 0.3);
  }
}

/** How many lumps the picture can show at once (gfx3d/survey.ts: uClod). */
export const CLODS = 64;
/** How long the puff of dust lasts where a lump of earth comes down (s). */
const PUFF = 0.55;
/** How likely each kind of thing is to be thrown: turf, earth, stone, sand, loose blades of grass (or leaves), and water (a tyre in the shallows). */
export type Soil = [turf: number, earth: number, stone: number, sand: number, blade: number, water?: number];
/** Only water. */
export const WATER: Soil = [0, 0, 0, 0, 0, 1];
/** The turf, the earth, the stones and the grass a tyre throws up: each on a path of its own until it meets the ground again. */
export class Roost {
  /** For the picture, the `n` that are in the air, one after another: each one's place and size; from there to its other end (a
   *  lump is drawn out by how it moves, a blade of grass has a length and tumbles), and what it is (0.. turf, 1.. earth,
   *  2.. stone, 3.. sand, 4.. a blade, 5.. a puff of dust, 6.. a clump of spray; the fraction is its own shade, or for a puff
   *  what is left of it); and a ball that holds them all (size 0: there are none). */
  readonly at = new Float32Array(CLODS * 4); readonly was = new Float32Array(CLODS * 4); n = 0; ball: [number, number, number, number] = [0, 0, 0, 0];
  private pos = new Float32Array(CLODS * 4); private tail = new Float32Array(CLODS * 4);   // each one's own place and size (0: none), and the same two things as above
  private v = new Float32Array(CLODS * 3); private drag = new Float32Array(CLODS); private age = new Float32Array(CLODS); private turn = new Float32Array(CLODS * 3);
  private next = 0; private due = 0; private rnd = rng(1915);
  /** Throw `n` of them from a place: (bx, bz) the way they go along the ground, `speed` how hard (m/s), `carry` the velocity of
   *  what throws them, `mix` how likely each kind is. */
  burst(n: number, x: number, y: number, z: number, bx: number, bz: number, speed: number, carry: V3, mix: Soil) {
    const r = this.rnd, sum = mix[0] + mix[1] + mix[2] + mix[3] + mix[4] + (mix[5] || 0) || 1;
    for (let j = 0; j < n; j++) {
      const i = this.next; this.next = (i + 1) % CLODS;
      let u = r() * sum, kind = 0; while (kind < 5 && u > (mix[kind] || 0)) u -= mix[kind++] || 0;
      if (kind === 5) kind = 6;   // (5 is the puff of dust where a lump comes down)
      const el = 0.5 + 0.65 * r(), s = speed * (0.45 + 0.7 * r()) * (kind === 4 ? 0.8 : 1), side = (r() - 0.5) * 1.5, big = r();
      this.pos.set([x + bx * 0.1 - bz * side * 0.05, y + 0.04, z + bz * 0.1 + bx * side * 0.05, kind === 0 ? 0.016 + 0.022 * big * big : kind === 1 ? 0.012 + 0.018 * big * big : kind === 4 ? 0.006 + 0.004 * big : kind === 6 ? 0.035 + 0.05 * big : 0.01 + 0.011 * big], i * 4);
      this.v.set([carry[0] + bx * s * Math.cos(el) - bz * side, carry[1] * 0.5 + s * Math.sin(el), carry[2] + bz * s * Math.cos(el) + bx * side], i * 3);
      this.tail[i * 4 + 3] = kind + 0.999 * r(); this.drag[i] = kind === 4 ? 1.6 : kind === 0 ? 0.35 : kind === 2 ? 0.12 : kind === 6 ? 1.1 : 0.25; this.age[i] = 0;
      this.turn.set([r() * 6.28, (r() < 0.5 ? -1 : 1) * (6 + 12 * r()), kind === 4 ? 0.06 + 0.08 * r() : 0], i * 3);
    }
  }
  /** As burst, but so many a second (`rate`), for as long as it is called. */
  spray(dt: number, rate: number, x: number, y: number, z: number, bx: number, bz: number, speed: number, carry: V3, mix: Soil) {
    this.due = Math.min(this.due + rate * dt, 8); const n = Math.floor(this.due); this.due -= n; if (n) this.burst(n, x, y, z, bx, bz, speed, carry, mix);
  }
  /** One frame for those in the air. `view` is the velocity of whoever is looking: a lump is drawn out by how it moves past him. */
  step(dt: number, L: Land, view: V3) {
    const p = this.pos, w = this.tail, v = this.v, tu = this.turn, SHUT = 0.011; let n = 0, cx = 0, cy = 0, cz = 0;
    for (let i = 0; i < CLODS; i++) {
      const a = i * 4, q = i * 3; if (!p[a + 3]) continue;
      if (w[a + 3] >= 5 && w[a + 3] < 6) {   // a puff of dust where one came down: it spreads, lifts a little and thins away (kind 5, the fraction what is left of it)
        const u = (this.age[i] += dt) / PUFF; if (u >= 1) { p[a + 3] = 0; continue; }
        p[a + 1] += 0.3 * dt; p[a + 3] = 0.05 + 0.3 * Math.sqrt(u); w[a] = w[a + 1] = w[a + 2] = 0; w[a + 3] = 5 + 0.999 * (1 - u);
        this.at.set(p.subarray(a, a + 4), n * 4); this.was.set(w.subarray(a, a + 4), n * 4); n++; cx += p[a]; cy += p[a + 1]; cz += p[a + 2]; continue;
      }
      const k = Math.exp(-dt * this.drag[i]); v[q + 1] = (v[q + 1] - G * dt) * (tu[q + 2] ? k : 1); v[q] *= k; v[q + 2] *= k; p[a] += v[q] * dt; p[a + 1] += v[q + 1] * dt; p[a + 2] += v[q + 2] * dt;
      const gy = heightAt(L, p[a], p[a + 2]);   // (what comes down on the sea stops at its surface)
      if ((this.age[i] += dt) > 1.4 || (v[q + 1] < 0 && p[a + 1] < Math.max(gy, 0) + 0.01)) {
        const kd = Math.floor(w[a + 3]);
        if (this.age[i] <= 1.4 && kd !== 2 && kd !== 4 && kd !== 6 && gy > 0.02 && p[a + 3] > 0.014) { w[a + 3] = 5.999; this.age[i] = 0; p[a + 1] = heightAt(L, p[a], p[a + 2]) + 0.03; p[a + 3] = 0.05; continue; }   // earth, turf, sand: they land in a puff (stones, blades and water do not)
        p[a + 3] = 0; continue; }
      if (w[a + 3] >= 6) p[a + 3] = Math.min(p[a + 3] + 0.45 * dt, 0.3);   // a clump of spray spreads as it flies, from a handful of drops to a mist
      w[a] = (view[0] - v[q]) * SHUT; w[a + 1] = (view[1] - v[q + 1]) * SHUT; w[a + 2] = (view[2] - v[q + 2]) * SHUT;
      if (tu[q + 2]) { const ph = (tu[q] += tu[q + 1] * dt), len = tu[q + 2], up = Math.sin(ph * 0.7 + i); w[a] += Math.cos(ph) * len * (1 - 0.5 * up * up); w[a + 1] += up * len * 0.7; w[a + 2] += Math.sin(ph) * len * (1 - 0.5 * up * up); }   // a blade of grass: it has a length, and turns over as it falls
      this.at.set(p.subarray(a, a + 4), n * 4); this.was.set(w.subarray(a, a + 4), n * 4); n++; cx += p[a]; cy += p[a + 1]; cz += p[a + 2];
    }
    this.n = n; if (!n) { this.ball = [0, 0, 0, 0]; return; }
    cx /= n; cy /= n; cz /= n; let rad = 0;
    for (let i = 0; i < CLODS; i++) { const a = i * 4; if (p[a + 3]) rad = Math.max(rad, Math.hypot(p[a] - cx, p[a + 1] - cy, p[a + 2] - cz) + Math.hypot(w[a], w[a + 1], w[a + 2]) + p[a + 3]); }
    this.ball = [cx, cy, cz, rad + 0.02];
  }
  clear() { this.pos.fill(0); this.n = 0; this.ball = [0, 0, 0, 0]; this.due = 0; }
}
