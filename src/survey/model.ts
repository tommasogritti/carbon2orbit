// The rules of "Go Find the Launch Site" in XG (scenes/Survey.ts draws them; scripts/survey-sim.mjs plays them without a
// picture): a trail bike on the real ground of the Māhia Peninsula's tip, five survey marks to ride to in any order, and a
// stake to plant at the site. Nothing here knows about Phaser or the renderer.
// Metres, seconds, radians; x east, z south, headings clockwise from north.
import { at, heightAt, WALL, type Clear, type Land } from './land';
import { buildProps, drag, girth, propAt, solid, tall, PC, ROCK, type Props } from './props';
import { Stock } from './stock';

export interface Params {
  data?: string;
  par: number;
  start: [x: number, z: number, headingDeg: number];
  marks: [x: number, z: number, note: string][];
  site: [x: number, z: number];
  egg?: [number, number]; secret?: [number, number];
  egg2?: [number, number];   // a second egg (the Humanity Star on the shore under the western rim)
  powerups?: [code: string, x: number, z: number][];
  flocks?: [x: number, z: number, n: number][];
  herds?: [x: number, z: number, n: number][];   // beef cattle, where each herd grazes and how many (stock.ts)
  /** The words that are the level's own: what the site is called on the screen, the last shot's three pairs of lines, the result's title and its closing sentences. */
  story: { site: string; lines: [string, string][]; title: string; end: string };
  /** The last shot: the pad's heading (rad), and where the camera ends up from the site (m east, up, south) with its field of view (degrees). */
  shot?: { pad?: number; cam?: [number, number, number]; fov?: number };
}
/** `hop`: Space, as long as it is held: he crouches and the springs go down (`PUMP_SECS`), and they jump when it is let go.
 *  `slide`: Shift or C. On the ground the back wheel let go; in the air, with an arrow, a trick (the bot does neither). */
export interface Input { thr: number; brake: number; steer: number; hop: boolean; act: boolean; slide?: boolean }

const G = 9.81;
export const VMAX = 27, KNOB_SECS = 40;
/** How long a spill lasts (s): the rider is thrown, comes down and lies there, and is then back on the bike where it last stood safe. */
export const STUN = 2.6;
/** How far the wheels can drop after the ground, on their springs, before they are off it (m). */
const FREE = 0.14;
/** A slide (`Input.slide`): the back wheel is let go and swung round past the way the bike is going. How far round it can go
 *  before it goes down (rad, about 75°), how fast the back comes round at full lock (rad/s), and the grip a sliding tyre still
 *  has on grass (a share of its weight): what turns the bike's path after its nose. All game values. */
export const SLIP_MAX = 1.3, SLIDE_YAW = 1.9, SLIDE_MU = 0.55;
/** The sea. Its surface is at 0, and the shore under the cliffs, the sand and the platform the sea has cut, lies dry above it as
 *  the picture draws it: a bike rides it as it rides the land. Water is ridden through, slowly: at `WADE` (m) deep the bike makes
 *  `WADE_K` of its top speed, and deeper it slows on, to `DROWN_K` at `DROWN`, about where a trail bike's air box is; a bike
 *  going faster than the water lets it is held back hard. Every pool on the platform is shallower than that (the deepest is
 *  0.8 m). Deeper than `DROWN`, the water reaches the engine's intake and drowns it: a spill, though nobody is thrown (the
 *  picture's Sink, thrown.ts). All game values. */
export const WADE = 0.3, WADE_K = 0.4, DROWN = 0.9, DROWN_K = 0.15;
/** How far inside the edge of the land's square (m) the ride ends: past that line there is only the far country drawn for the
 *  horizon (land.ts, at: a 300 m grid with nothing on it), and over the last 256 m the land fades into it. The bike is held at the
 *  line and turned along it, as at a wall of scrub. From `EDGE_WARN` (m) short of it, heading out, the scene says to turn back. */
export const EDGE = 200, EDGE_WARN = 150;
/** A jump. Space held, the rider crouches and presses the springs down, all the way in `PUMP_SECS`; let go, they throw the bike up,
 *  by `HOP` m/s for a tap (`HOP_K` on knobbly tyres) and by up to `PUMP` more for a whole pump, and more again the faster the ground
 *  was lifting the bike at that moment (`PUMP_RAMP` of its rise): so a pump is worth most let go at the top of a ramp. Held on past
 *  the top, the springs let go by themselves with the wheels already light: `LATE` of it. No jump leaves the ground faster than
 *  `RISE_MAX`. He lands a pumped jump standing, ready for it, and can take `HARD_PUMP` (m/s, square to the ground) where he is
 *  thrown off at `HARD` otherwise. All game values. */
export const PUMP_SECS = 0.55, HOP = 3.5, HOP_K = 4.4, PUMP = 2.7, PUMP_RAMP = 0.35, LATE = 0.55, RISE_MAX = 11.5, HARD = 11.5, HARD_PUMP = 14;
/** Tricks: how fast the bike goes round nose over tail and flat round (rad/s), how fast it levels itself once the keys are let go,
 *  and how far from level it can be when the wheels touch (rad, about 50°). Game values: about a second a turn. */
export const FLIP_W = 7.2, TWIST_W = 6.8, LEVEL_W = 5.5, TRICK_OK = 0.9;
const TURN = 2 * Math.PI, MANY = ['', '', 'DOUBLE ', 'TRIPLE ', 'QUADRUPLE '];
const wrap = (a: number) => { a = (a + Math.PI) % (2 * Math.PI); return (a < 0 ? a + 2 * Math.PI : a) - Math.PI; };
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** The places a level keeps clear of what the game puts on the land (its humps and banks, land.ts; what stands on it, props.ts):
 *  everywhere the ride sends a rider to, and the flocks' ground. */
export function clearOf(p: Params): Clear[] {
  const clear: Clear[] = [[p.site[0], p.site[1], 140], [p.start[0], p.start[1], 26], ...p.marks.map(([x, z]): Clear => [x, z, 15]), ...(p.flocks || []).map(([x, z]): Clear => [x, z, 27]), ...(p.herds || []).map(([x, z]): Clear => [x, z, 30]), ...(p.powerups || []).map(([, x, z]): Clear => [x, z, 13])];
  if (p.egg) clear.push([p.egg[0], p.egg[1], 20]); if (p.secret) clear.push([p.secret[0], p.secret[1], 13]); if (p.egg2) clear.push([p.egg2[0], p.egg2[1], 8]);
  return clear;
}

export class Survey {
  x = 0; z = 0; y = 0; hd = 0; v = 0; vy = 0; vh = 0; yaw = 0;
  air = false; airT = 0; lean = 0; pitch = 0; steer = 0; spin = 0; stand = 0; dust = 0; bog = 0; bush = 0;
  /** How deep the water the wheels are in is, as a share of `WADE` (0 on dry ground). */
  wade = 0;
  /** How far down he has pressed the springs for a jump, 0..1, and whether the jump he is in was pumped. */
  pump = 0; pumped = false;
  /** A trick: how far the bike has gone round since it left the ground, nose over tail (rad, + backwards) and flat (+ to the right),
   *  and how far the rider is stretched out behind it, 0..1. The flight itself keeps to `hd` and `pitch`. */
  flip = 0; twist = 0; stretch = 0; private wf = 0; private wt = 0; private stretchT = 0; private armed = false; private upFree = false; private calm = false;
  /** Tricks landed, the best of them and what it was worth, and the longest flight that ended on two wheels (s). */
  tricks = 0; bestTrick = ''; private bestWorth = 0; bestAir = 0;
  /** In a slide: how far the bike's nose is turned from the way it is going (rad; plus is to the right). The bike goes the way
   *  `hd - slip` points. It is 0, exactly, until the rider slides, and the tyres bring it back to 0 once he lets go. */
  slip = 0; sliding = false;
  t = 0; crashes = 0; found: boolean[]; staked = false; egg = false; egg2 = false; secret = false; power = ''; powerT = 0; got: boolean[];
  stun = 0; why = ''; safe: [number, number, number];
  /** The bike's own weight, what rides on its springs: how high it is and how fast it is rising. On the ground it is the ground's
   *  height and the ground's rate, except where the ground is falling away from under it (sub, below). */
  private by = 0; private bvy = 0;
  /** For the picture of a spill: how fast the bike was going along its heading and upward when it went (m/s), and where the thing it hit stands, if it hit one. */
  fell: [v: number, vy: number] = [0, 0]; fellSlip = 0; hitAt?: [x: number, z: number];
  private safeNext: [number, number, number]; private safeT = 0;
  /** The sheep and the cattle (stock.ts). */
  readonly stock: Stock; ev: string[] = []; private toldT = -9; private bumpT = -9;
  /** What stands on the land (props.ts): kept clear of every place the ride sends a rider to, and of the flocks' ground. */
  readonly props: Props;
  /** The line the ride ends at (EDGE): west, north, east and south (m). */
  readonly lim: [x0: number, z0: number, x1: number, z1: number];
  constructor(readonly L: Land, readonly p: Params) {
    this.props = buildProps(L, clearOf(p)); this.lim = [L.box[0] + EDGE, L.box[1] + EDGE, L.box[0] + L.box[2] - EDGE, L.box[1] + L.box[2] - EDGE];
    [this.x, this.z] = p.start; this.hd = (p.start[2] * Math.PI) / 180; this.y = this.by = heightAt(L, this.x, this.z);
    this.found = p.marks.map(() => false); this.got = (p.powerups || []).map(() => false);
    this.safe = this.safeNext = [this.x, this.z, this.hd];
    this.stock = new Stock(L, this.props, p.flocks, p.herds);
  }
  get allFound() { return this.found.every(Boolean); }
  get nFound() { return this.found.filter(Boolean).length; }
  get done() { return this.staked; }
  get stars() { return this.crashes === 0 && this.t <= this.p.par ? 3 : this.crashes <= 2 ? 2 : 1; }
  /** The ground's slope at the bike: along its heading and across it (rise over run). */
  slopes(x = this.x, z = this.z, hd = this.hd): [number, number] {
    const L = this.L, fx = Math.sin(hd), fz = -Math.cos(hd);
    return [(heightAt(L, x + fx * 0.7, z + fz * 0.7) - heightAt(L, x - fx * 0.7, z - fz * 0.7)) / 1.4, (heightAt(L, x - fz * 0.6, z + fx * 0.6) - heightAt(L, x + fz * 0.6, z - fx * 0.6)) / 1.2];
  }
  step(dt: number, inp: Input) {
    dt = Math.min(dt, 0.05); if (this.staked) return;
    const n = Math.max(1, Math.ceil(dt * 120));
    for (let i = 0; i < n; i++) this.sub(dt / n, i === 0 ? inp : { ...inp, act: false });
    this.flock(dt);
  }
  /** Low dry ground by the sea, with no water within 7 m: somewhere to be put back to after a spill on the shore. */
  private shore(h: number) { const L = this.L, x = this.x, z = this.z; return h > 0.3 && h < 6 && Math.min(heightAt(L, x + 7, z), heightAt(L, x - 7, z), heightAt(L, x, z + 7), heightAt(L, x, z - 7)) > 0.05; }
  private spill(why: string, hitAt?: [number, number]) { this.crashes++; this.stun = STUN; this.why = why; this.fell = [this.v, this.vy]; this.fellSlip = this.slip; this.hitAt = hitAt; this.v = 0; this.vy = 0; this.air = false; this.yaw = 0; this.slip = 0; this.sliding = false; this.pump = 0; this.ev.push('spill:' + why); }
  /** Off the ground, at `vy` m/s upward. */
  private leave(vy: number, cs: number, pumped: boolean, inp: Input) {
    this.air = true; this.airT = 0; this.vh = this.v * cs; this.y = this.by; this.vy = vy; this.pumped = pumped; this.pump = 0;
    this.flip = this.twist = this.wf = this.wt = this.stretchT = 0;
    // keys still held from the ride are not a trick: Shift from a slide, or the throttle, have to be let go and pressed again (after a pump Shift may be held ready)
    this.armed = pumped || !inp.slide; this.upFree = !inp.thr; this.calm = true;
  }
  /** In the air: Shift (or C) and an arrow turn the bike, down backwards, up forwards, left and right flat round; Shift alone, he
   *  stretches out behind it. Let go, and it goes on round, or back, to the nearest way up. */
  private trick(dt: number, inp: Input) {
    if (!inp.slide) { this.armed = true; this.calm = true; } if (!inp.thr) this.upFree = true;
    const on = !!inp.slide && this.armed, f = !on ? 0 : inp.brake ? 1 : inp.thr && this.upFree ? -1 : 0, t = on ? Math.sign(inp.steer) : 0; if (f || t) this.calm = false;
    const go = (a: number, w: number, dir: number, top: number) => { const want = dir ? dir * top : clamp((TURN * Math.round((a + w * 0.12) / TURN) - a) * 9, -LEVEL_W, LEVEL_W); return w + (want - w) * Math.min(1, dt * (dir ? 10 : 14)); };
    this.wf = go(this.flip, this.wf, f, FLIP_W); this.flip += this.wf * dt; this.wt = go(this.twist, this.wt, t, TWIST_W); this.twist += this.wt * dt;
    const out = on && this.calm && this.airT > 0.12; if (out) this.stretchT += dt; this.stretch += ((out ? 1 : 0) - this.stretch) * Math.min(1, dt * (out ? 7 : 11));
  }
  /** What the tricks of this flight are called, and what they are worth beside one another (for the best of the ride). */
  private named(): [string, number] {
    const f = Math.round(this.flip / TURN), t = Math.abs(Math.round(this.twist / TURN)), n = Math.abs(f), out: string[] = []; let w = 0;
    if (n) { out.push((MANY[n] ?? `${n} TIMES `) + (f > 0 ? 'BACKFLIP' : 'FRONT FLIP')); w += n * n * (f > 0 ? 5 : 6); }
    if (t) { out.push(String(360 * t)); w += 4 * t * t; } if (this.stretchT > 0.35) { out.push('SUPERMAN'); w += 2 + this.stretchT; }
    return [out.join(' + '), w * out.length];
  }
  private sub(dt: number, inp: Input) {
    const L = this.L; this.t += dt;
    if (this.stun > 0) {
      this.stun -= dt; this.dust *= 1 - dt * 3;
      if (this.stun <= 0) { [this.x, this.z, this.hd] = this.safe; this.y = this.by = heightAt(L, this.x, this.z); this.bvy = 0; this.lean = 0; this.pitch = 0; this.flip = 0; this.twist = 0; this.stretch = 0; this.ev.push('back'); }
      return;
    }
    if (this.powerT > 0 && (this.powerT -= dt) <= 0) { this.power = ''; this.ev.push('powerOff'); }
    const knob = this.power === 'K', fx = Math.sin(this.hd), fz = -Math.cos(this.hd);
    const [h, coast, grow, wet] = at(L, this.x, this.z), [slope, cross] = this.slopes(), cs = 1 / Math.hypot(1, slope), grad = Math.hypot(slope, cross);
    const [pk, ppx, ppz, ps] = propAt(this.props, this.x, this.z), pd = pk ? Math.hypot(ppx - this.x, ppz - this.z) : 1e9, pg = pk ? girth(pk, ps) : 0;
    this.bush = Math.max(0.8 * clamp(grow / WALL, 0, 1), pk && !solid(pk) && !this.air ? drag(pk) * clamp(1.6 - (1.6 * pd) / pg, 0, 1) : 0); this.bog = !knob && wet > 0.8 && grad < 0.14 && coast > 40 ? 1 : 0; this.wade = this.air ? 0 : clamp(-h / WADE, 0, 1);
    // the wanted turn: tighter when slow, held to what the tyres can take when fast. In a slide the bars swing the back round
    // instead, as fast at any speed; the bike's path follows its nose only as fast as a sliding tyre's grip can turn it, so the
    // nose gets ahead of the path (slip). Let go and the tyres bite: the path swings round to the nose in a fifth of a second.
    const slide = (this.sliding = !!inp.slide && !this.air && this.v > 4);
    const turning = this.air && inp.slide && this.armed;   // (in a trick the arrows turn the bike, not its path)
    const want = turning ? 0 : slide ? inp.steer * SLIDE_YAW * Math.min(1, this.v / 8) : inp.steer * Math.min(2.3, 9 / Math.max(Math.abs(this.v), 2.5)) * Math.min(1, Math.abs(this.v) / 1.5) * (this.v < 0 ? -1 : 1);
    this.yaw += (want * (this.air ? 0.25 : 1) - this.yaw) * Math.min(1, dt * (slide ? 6 : 9));
    this.hd = wrap(this.hd + this.yaw * dt);
    if (slide) { this.slip = wrap(this.slip + this.yaw * dt); const k = Math.min(Math.abs(this.slip), (SLIDE_MU * G / Math.max(this.v, 4)) * dt); this.slip -= Math.sign(this.slip) * k; }
    else if (this.slip !== 0 && !this.air) { this.slip *= Math.exp(-dt * 5); if (Math.abs(this.slip) < 1e-3) this.slip = 0; }
    if (!this.air && Math.abs(this.slip) > SLIP_MAX && this.v > 5) return this.spill('slide');
    this.lean += (clamp(Math.atan((this.v * this.yaw) / G), -0.75, 0.75) - this.lean) * Math.min(1, dt * 7);
    this.steer += ((this.slip !== 0 ? clamp(-0.6 * this.slip, -0.55, 0.55) : clamp(Math.atan((this.yaw * 1.4) / Math.max(Math.abs(this.v), 2)), -0.5, 0.5)) - this.steer) * Math.min(1, dt * 12);   // in a slide, opposite lock: the front wheel points where the bike is going
    const cx = this.slip !== 0 ? Math.sin(this.hd - this.slip) : fx, cz = this.slip !== 0 ? -Math.cos(this.hd - this.slip) : fz;   // the way it is going
    if (!this.air) {
      const vmax = VMAX * (1 - 0.72 * this.bush) * (this.bog ? 0.36 : 1) * (1 - (1 - WADE_K) * this.wade) * (1 - (1 - DROWN_K / WADE_K) * clamp((-h - WADE) / (DROWN - WADE), 0, 1));
      let a = inp.thr * (knob ? 9.2 : 8) * (1 - 0.2 * this.pump) * Math.max(0, 1 - this.v / vmax) - G * slope * cs;   // (crouched over the springs, a little less drive)
      a -= Math.sign(this.v) * (0.45 + 0.006 * this.v * this.v + (Math.abs(this.v) > vmax ? 7 * (Math.abs(this.v) - vmax) : 0) + (inp.brake ? 12 : 0));
      // sliding, the back tyre spins and drives less, and the bike scrubs off speed the more it is turned across its path; as the tyres bite again a little more
      if (slide) a += -inp.thr * (knob ? 9.2 : 8) * Math.max(0, 1 - this.v / vmax) * (1 - 0.55 * Math.cos(this.slip)) - (1.2 + SLIDE_MU * G * Math.abs(Math.sin(this.slip)));
      else if (this.slip !== 0) a -= Math.sign(this.v) * 6 * Math.abs(Math.sin(this.slip));
      const v0 = this.v; this.v += a * dt;
      if (inp.brake && v0 * this.v <= 0) this.v = 0;                                              // the brake holds it
      if (!inp.thr && Math.abs(this.v) < 0.25 && Math.abs(slope) < 0.3) this.v = 0;
      this.v = Math.max(this.v, -4);
      let nx = this.x + cx * this.v * cs * dt, nz = this.z + cz * this.v * cs * dt;
      // scrub and bush that stand as a wall: ridden into fast it is a spill; otherwise the bike is stopped against it, slides
      // along its edge and is turned along it (a bike that is somehow inside may always ride out). As with what stands on the
      // land below, it is the front of the bike that meets it, or its tail, or its middle.
      const way = this.v < 0 ? -0.7 : 0.7;
      for (const off of [way, 0]) {
        const ox = this.x + fx * off, oz = this.z + fz * off, g0 = off ? at(L, ox, oz)[2] : grow;
        if (!(at(L, nx + fx * off, nz + fz * off)[2] > Math.max(WALL, g0))) continue;
        const e = 1.5, gx = at(L, ox + e, oz)[2] - at(L, ox - e, oz)[2], gz = at(L, ox, oz + e)[2] - at(L, ox, oz - e)[2], gl = Math.hypot(gx, gz) || 1, ux = gx / gl, uz = gz / gl;
        const into = Math.max(0, (cx * ux + cz * uz) * Math.sign(this.v));
        if (Math.abs(this.v) * into > 7) return this.spill('scrub');
        if (this.t - this.toldT > 6) { this.toldT = this.t; this.ev.push('wall'); }
        let mx = nx - this.x, mz = nz - this.z; const d = mx * ux + mz * uz; if (d > 0) { mx -= ux * d; mz -= uz * d; }
        nx = this.x + mx; nz = this.z + mz; if (at(L, nx + fx * off, nz + fz * off)[2] > Math.max(WALL, g0)) { nx = this.x; nz = this.z; }
        this.glance(ux, uz, dt, inp); break;
      }
      // the end of the ride (EDGE): the bike is held at the line and turned along it
      { const [x0, z0, x1, z1] = this.lim; if (nx < x0 || nx > x1 || nz < z0 || nz > z1) { const ux = nx < x0 ? -1 : nx > x1 ? 1 : 0, uz = nz < z0 ? -1 : nz > z1 ? 1 : 0, l = Math.hypot(ux, uz); nx = clamp(nx, x0, x1); nz = clamp(nz, z0, z1); this.glance(ux / l, uz / l, dt, inp); } }
      // Over a crest, off a bank or a ledge. The ground can hold the bike up but cannot pull it down: where it falls away faster
      // than a thing falls, the bike's weight goes on along the path of a thing thrown, with the rise it had, and the wheels
      // drop after the ground as far as the springs let them (FREE). Past that the bike is in the air, at the speed its weight
      // has kept, not at the ground's; if the ground comes back up under it first, the springs take it and it is riding again.
      const hn = heightAt(L, nx, nz), vyN = (hn - this.y) / dt;
      this.by += this.bvy * dt - 0.5 * G * dt * dt; this.bvy -= G * dt;
      if (this.by <= hn || this.v <= 2.5) { this.by = hn; this.bvy = vyN; }
      // the pump: down while Space is held, and up when it is let go (or, held on too long, when the wheels leave the ground)
      const was = this.pump, may = this.v > 1 && !(this.allFound && this.nearSite() && this.v < 5), rise = Math.max(Math.min(this.bvy, 6), 0);
      if (inp.hop && may) this.pump = Math.min(1, was + dt / PUMP_SECS); else this.pump = 0;
      const full = clamp((was - 0.2) / 0.8, 0, 1), kick = (knob ? HOP_K : HOP) + full * (PUMP + PUMP_RAMP * rise);
      if (was > 0 && !inp.hop && may) { this.leave(Math.min(rise + kick, Math.max(RISE_MAX, rise + HOP)), cs, full > 0.3, inp); this.ev.push('hop:' + full.toFixed(2)); }
      else if (this.by - hn > FREE) { if (was > 0.2) { this.leave(Math.min(Math.max(this.bvy, 0) + LATE * kick, Math.max(RISE_MAX, this.bvy)), cs, full > 0.3, inp); this.ev.push('hop:' + (LATE * full).toFixed(2)); } else this.leave(this.bvy, cs, false, inp); }
      else { this.y = hn; this.vy = vyN; }
      this.x = nx; this.z = nz;
      this.pitch += (Math.atan(slope) - this.pitch) * Math.min(1, dt * 14);
      if (this.flip !== 0) { this.flip *= Math.exp(-dt * 14); if (Math.abs(this.flip) < 1e-3) this.flip = 0; } this.stretch *= 1 - Math.min(1, dt * 11);   // what was left of a trick as the wheels touched
      if (h < -DROWN) return this.spill('sea');
      // a trunk or a rock above a walk is a spill; slower, the bike is simply stopped against it. A shrub, a flax bush and toetoe give way and only drag (above).
      // It is the front of the bike that meets it (its tail, rolling back), or its middle when it is carried sideways into it.
      for (const [qx, qz] of [[this.x + fx * way, this.z + fz * way], [this.x, this.z]]) {
        const [k, sx, sz, ss] = propAt(this.props, qx, qz); if (!solid(k)) continue;
        const d = Math.hypot(sx - qx, sz - qz), gth = girth(k, ss); if (d >= gth) continue;
        if (Math.abs(this.v) > 6) return this.spill(k === ROCK ? 'rock' : 'tree', [sx, sz]);
        const ux = (qx - sx) / Math.max(d, 0.01), uz = (qz - sz) / Math.max(d, 0.01); this.x += ux * (gth - d); this.z += uz * (gth - d); this.y = this.by = heightAt(L, this.x, this.z); this.glance(-ux, -uz, dt, inp);
        if (this.t - this.bumpT > 1.5) { this.bumpT = this.t; this.ev.push('bump:' + (k === ROCK ? 'rock' : 'tree')); }
        break;
      }
      if (grad > 1.25 && Math.abs(this.v) > 3) return this.spill('cliff');
      // somewhere to come back to: ground it could stand on, a moment ago
      if ((this.safeT += dt) > 1.2 && grad < 0.45 && (coast > 45 || this.shore(h)) && grow < 0.6 && this.v > 2 && pd > pg + 2.5) { this.safeT = 0; this.safe = this.safeNext; this.safeNext = [this.x, this.z, this.hd]; }
    } else {
      this.airT += dt; this.vy -= G * dt; this.y += this.vy * dt; this.trick(dt, inp);
      this.x = clamp(this.x + cx * this.vh * dt, this.lim[0], this.lim[2]); this.z = clamp(this.z + cz * this.vh * dt, this.lim[1], this.lim[3]);
      this.pitch += (clamp(Math.atan2(this.vy, Math.max(this.vh, 3)) * 0.55, -0.5, 0.5) - this.pitch) * Math.min(1, dt * 4);
      const hn = heightAt(L, this.x, this.z);
      // a trunk or a rock stops a bike in the air as it does one on the ground, unless the bike is over the top of it
      { const [k, sx, sz, ss] = propAt(this.props, this.x, this.z); if (solid(k) && Math.hypot(sx - this.x, sz - this.z) < girth(k, ss) && this.y > hn && this.y - hn < tall(k, ss)) return this.spill(k === ROCK ? 'rock' : 'tree', [sx, sz]); }
      // turned well over, it is not the wheels that meet the ground first, but whatever of the bike or its rider hangs lowest: a wheel on its end, or his helmet
      const tf = wrap(this.flip), tt = wrap(this.twist), low = Math.abs(tf) > TRICK_OK ? Math.max(0.7 * Math.abs(Math.sin(tf)) + 0.43 * Math.cos(tf) + 0.33, 0.15 - 0.95 * Math.cos(tf)) - 0.76 : 0;
      if (low > 0 && this.y - hn < low) return this.spill('trick');
      if (this.y <= hn) {
        const [s2] = this.slopes(), c2 = 1 / Math.hypot(1, s2), impact = -(this.vy - this.vh * s2) * c2;
        this.y = this.by = hn; this.bvy = this.vh * s2; this.air = false;
        if (Math.abs(tf) > TRICK_OK || Math.abs(tt) > TRICK_OK || this.stretch > 0.65) return this.spill('trick');
        if (impact > (this.pumped ? HARD_PUMP : HARD)) return this.spill('hard');
        if (solid(pk) && pd < pg) return this.spill(pk === ROCK ? 'rock' : 'tree', [ppx, ppz]);
        if (at(L, this.x, this.z)[2] > WALL) return this.spill('scrub');
        this.v = Math.max(0, this.vh / c2 - Math.max(impact - 3, 0) * 0.25); this.vy = this.vh * s2;
        if (this.airT > 0.3) this.ev.push('land:' + impact.toFixed(1));
        // what he did up there counts now that he is down; and what the bike still lacks of straight it lands with: its nose, which
        // eases down, and the way it points, which is a slide the tyres bring round
        const [name, worth] = this.named(); this.bestAir = Math.max(this.bestAir, this.airT);
        if (name) { this.tricks++; if (worth > this.bestWorth) { this.bestWorth = worth; this.bestTrick = name; } this.v *= 1 - 0.3 * Math.max(Math.abs(tf), Math.abs(tt)) / TRICK_OK; this.ev.push('trick:' + name); }
        this.flip = tf; if (Math.abs(tt) > 0.02) { this.hd = wrap(this.hd + tt); this.slip = wrap(this.slip + tt); } this.twist = 0;
      }
    }
    this.spin += (this.v * dt) / 0.31;
    const rough = this.air || Math.abs(this.v) > 15 || grad > 0.3 ? 1 : 0; this.stand += (rough - this.stand) * Math.min(1, dt * (rough ? 9 : 3));
    const dry = clamp(1.3 - wet * 1.5, 0, 1) * (1 - this.bush);
    this.dust += ((this.air ? 0 : Math.max(clamp((Math.abs(this.v) - 4) / 12, 0, 1) * dry * (0.55 + 0.45 * inp.thr), this.slip !== 0 ? clamp(this.v / 10, 0, 1) * clamp(1.3 - wet * 1.5, 0, 1) * (0.5 + 0.5 * Math.min(1, 2 * Math.abs(this.slip))) : 0)) - this.dust) * Math.min(1, dt * 4);   // a slide throws up more, even off damp ground
    // what the ride is for
    this.p.marks.forEach(([mx, mz], i) => { if (!this.found[i] && Math.hypot(mx - this.x, mz - this.z) < 7) { this.found[i] = true; this.ev.push('mark:' + i); } });
    if (this.p.egg && !this.egg && Math.hypot(this.p.egg[0] - this.x, this.p.egg[1] - this.z) < 9) { this.egg = true; this.ev.push('egg'); }
    if (this.p.egg2 && !this.egg2 && Math.hypot(this.p.egg2[0] - this.x, this.p.egg2[1] - this.z) < 6) { this.egg2 = true; this.ev.push('egg2'); }
    if (this.p.secret && !this.secret && Math.hypot(this.p.secret[0] - this.x, this.p.secret[1] - this.z) < 7) { this.secret = true; this.ev.push('secret'); }
    (this.p.powerups || []).forEach(([code, px, pz], i) => { if (!this.got[i] && Math.hypot(px - this.x, pz - this.z) < 6) { this.got[i] = true; this.power = code; this.powerT = KNOB_SECS; this.ev.push('power:' + code); } });
    if (inp.act && this.allFound && this.nearSite() && Math.abs(this.v) < 5 && !this.air) { this.staked = true; this.v = 0; this.ev.push('stake'); }
  }
  /** Up against something that will not give, which lies the way (ux, uz) points: the more squarely the bike heads at it the more
   *  speed it loses, and it is turned aside (the way it already leans, or the way the bars are held), so that it comes off along it. */
  private glance(ux: number, uz: number, dt: number, inp: Input) {
    const fx = Math.sin(this.hd), fz = -Math.cos(this.hd), into = Math.max(0, (fx * ux + fz * uz) * Math.sign(this.v)), right = -fz * ux + fx * uz;
    this.hd = wrap(this.hd - (Math.abs(right) > 0.05 ? Math.sign(right) : inp.steer < 0 ? 1 : -1) * 2.4 * into * dt);
    this.v *= Math.max(0, 1 - 9 * into * dt); this.slip = 0;   // and it is no longer sliding
  }
  /** What is coming if the bike holds its heading and the speed `v` for the next `secs`: nothing (it keeps its wheels down, or
   *  leaves the ground for less than a moment), or a flight: how far off it begins (m), how long it lasts (s), where it ends, and
   *  how hard it lands (m/s). The ride's own reckoning (the take-off, the fall and the landing in sub, above) run ahead of the
   *  bike, a little more coarsely: for a rider who looks before leaping (the bot). */
  leap(v: number, secs = 1.5): { off: number; air: number; x: number; z: number; hit: number } | null {
    const L = this.L, fx = Math.sin(this.hd), fz = -Math.cos(this.hd), dt = 1 / 60;
    let x = this.x, z = this.z, y = this.y, by = Math.max(this.by, y), bvy = this.bvy, vh = v / Math.hypot(1, this.vy / Math.max(v, 1)), far = 0;
    for (let t = 0; t < secs; t += dt) {
      const nx = x + fx * vh * dt, nz = z + fz * vh * dt, hn = heightAt(L, nx, nz), vyN = (hn - y) / dt;
      by += bvy * dt - 0.5 * G * dt * dt; bvy -= G * dt; if (by <= hn) { by = hn; bvy = vyN; }
      if (by - hn > FREE) {
        let ax = nx, az = nz, ay = by, avy = bvy, air = 0;
        while (air < 4) { air += dt; avy -= G * dt; ay += avy * dt; ax += fx * vh * dt; az += fz * vh * dt; if (ay <= heightAt(L, ax, az)) break; }
        const s2 = (heightAt(L, ax + fx * 0.7, az + fz * 0.7) - heightAt(L, ax - fx * 0.7, az - fz * 0.7)) / 1.4;
        if (air >= 0.3) return { off: far, air, x: ax, z: az, hit: -(avy - vh * s2) / Math.hypot(1, s2) };
        far += Math.hypot(ax - x, az - z); x = ax; z = az; y = by = heightAt(L, x, z); bvy = vh * s2; t += air; continue;
      }
      x = nx; z = nz; y = hn; far += vh * dt; vh = v / Math.hypot(1, vyN / Math.max(v, 1));
    }
    return null;
  }
  nearSite() { return Math.hypot(this.p.site[0] - this.x, this.p.site[1] - this.z) < 16; }
  /** How far the bike is from the line the ride ends at (EDGE), and the way out across its nearest side (a unit vector, x east, z south). */
  toEdge(): [d: number, ux: number, uz: number] {
    const [x0, z0, x1, z1] = this.lim, d: [number, number, number][] = [[this.x - x0, -1, 0], [this.z - z0, 0, -1], [x1 - this.x, 1, 0], [z1 - this.z, 0, 1]];
    return d.reduce((a, b) => (b[0] < a[0] ? b : a));
  }
  /** The stock's own step, and the spill if the bike ran into one of them. */
  private flock(dt: number) { const q = this.stock.step(dt, { x: this.x, z: this.z, crs: this.hd - this.slip + (this.v < 0 ? Math.PI : 0), v: Math.abs(this.v), air: this.air, down: this.stun > 0 }); if (q) this.spill(q.kind ? 'cow' : 'sheep', [q.x, q.z]); }
}

/** The way from one place to another over ground a bike can cross: A* on a 25 m grid, dearer where it is steep, scrubby or boggy,
 *  and never through scrub that stands as a wall. */
const COSTS = new WeakMap<Land, Map<Props | undefined, Float32Array>>(), C = 25;
/** What it costs to cross each 25 m of the land (0: not to be crossed). A face is a few metres wide and could stand between two
 *  of the grid's points, so every cell is searched for one at the land's own grain; so is a strip of standing scrub. */
function costsOf(L: Land, P?: Props) {
  let byP = COSTS.get(L); if (!byP) COSTS.set(L, (byP = new Map()));
  let costs = byP.get(P); if (costs) return costs;   // (kept for each table of what stands on it, and for none: the two are not the same way)
  const x0 = L.x0, z0 = L.z0, W = Math.floor((L.n * L.step) / C), n = L.n, r = Math.ceil(C / L.step / 2) + 1; costs = new Float32Array(W * W);
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const x = x0 + i * C, z = z0 + j * C, [h, coast, grow, wet] = at(L, x, z), gx = (heightAt(L, x + 8, z) - heightAt(L, x - 8, z)) / 16, gz = (heightAt(L, x, z + 8) - heightAt(L, x, z - 8)) / 16, g = Math.hypot(gx, gz);
    const edge = Math.min(i, j, W - 1 - i, W - 1 - j) < 12, I = Math.round((x - x0) / L.step), J = Math.round((z - z0) / L.step); let face = 0, thick = 0;
    if (!edge) for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const q = ((J + b) * n + I + a) * 4; face = Math.max(face, Math.hypot(L.land[q + 4] - L.land[q - 4], L.land[q + n * 4] - L.land[q - n * 4]) / (2 * L.step)); if (Math.max(Math.abs(a), Math.abs(b)) <= 2) thick = Math.max(thick, L.land[q + 2]); }
    costs[j * W + i] = h < 3 || coast < 55 || g > 0.5 || face > 0.85 || thick > WALL || edge ? 0 : 1 + 14 * g * g + 14 * clamp(grow / 2.5, 0, 1) + (wet > 0.8 && g < 0.14 ? 2.5 : 0) + 1.5 * (1 - clamp((coast - 55) / 60, 0, 1)) + 4 * clamp((face - 0.45) / 0.4, 0, 1);
  }
  // what stands in the way: a way through a grove is a slow one
  if (P) for (let k = 0; k < P.n * P.n; k++) { const b = P.data[k * 4 + 2]; if (P.data[k * 4 + 3] < -1e3) continue;
    const i = Math.round((P.data[k * 4] - x0) / C), j = Math.round((P.data[k * 4 + 1] - z0) / C); if (i < 0 || j < 0 || i >= W || j >= W || !costs[j * W + i]) continue;
    costs[j * W + i] += solid(Math.floor(b)) ? 1.6 : 0.9 * drag(Math.floor(b)) / 0.8; }
  byP.set(P, costs); return costs;
}
export function route(L: Land, from: [number, number], to: [number, number], P?: Props): [number, number][] {
  const x0 = L.x0, z0 = L.z0, W = Math.floor((L.n * L.step) / C), idx = (x: number, z: number) => clamp(Math.round((z - z0) / C), 0, W - 1) * W + clamp(Math.round((x - x0) / C), 0, W - 1);
  const costs = costsOf(L, P).slice();
  const s = idx(from[0], from[1]), e = idx(to[0], to[1]);
  for (const k of [s, e]) if (!costs[k]) costs[k] = 6;
  const gS = new Float32Array(W * W).fill(1e9), prev = new Int32Array(W * W).fill(-1), heap: [number, number][] = [[0, s]]; gS[s] = 0;
  const ex = e % W, ez = Math.floor(e / W);
  const push = (it: [number, number]) => { heap.push(it); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop()!; if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  while (heap.length) {
    const [, k] = pop(); if (k === e) break;
    const i = k % W, j = Math.floor(k / W);
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      if (!a && !b) continue; const ni = i + a, nj = j + b; if (ni < 0 || nj < 0 || ni >= W || nj >= W) continue;
      const q = nj * W + ni; if (!costs[q]) continue;
      const g = gS[k] + Math.hypot(a, b) * (costs[q] + costs[k]) * 0.5;
      if (g < gS[q]) { gS[q] = g; prev[q] = k; push([g + Math.hypot(ni - ex, nj - ez), q]); }
    }
  }
  const out: [number, number][] = [[to[0], to[1]]];
  for (let k = prev[e]; k >= 0 && k !== s; k = prev[k]) out.push([x0 + (k % W) * C, z0 + Math.floor(k / W) * C]);
  out.reverse();
  // ease the grid's corners: each point drawn towards the middle of its neighbours, twice
  for (let pass = 0; pass < 2; pass++) for (let i = 1; i < out.length - 1; i++) out[i] = [(out[i - 1][0] + 2 * out[i][0] + out[i + 1][0]) / 4, (out[i - 1][1] + 2 * out[i][1] + out[i + 1][1]) / 4];
  return out;
}

/** The ride's own rider, for ?auto=1 and the sim: mark to mark along a planned way, easy on the throttle where the ground is steep or stock is near. */
export class Bot {
  path: [number, number][] = []; k = 0; goal = -1; private slow = 0;
  constructor(readonly g: Survey) {}
  step(dt: number): Input {
    const g = this.g, L = g.L, none: Input = { thr: 0, brake: 0, steer: 0, hop: false, act: false };
    if (g.stun > 0 || g.staked) { this.goal = -2; return none; }
    const next = g.found.findIndex((f) => !f), tgt: [number, number] = next >= 0 ? [g.p.marks[next][0], g.p.marks[next][1]] : g.p.site;
    if (next !== this.goal || !this.path.length || (this.slow > 3 && !g.air)) { this.goal = next; this.path = route(L, [g.x, g.z], tgt, g.props); this.k = 0; this.slow = 0; }
    this.slow = Math.abs(g.v) < 1 ? this.slow + dt : 0;
    while (this.k < this.path.length - 1 && Math.hypot(this.path[this.k][0] - g.x, this.path[this.k][1] - g.z) < 16) this.k++;
    const [px, pz] = this.path[this.k], dEnd = Math.hypot(tgt[0] - g.x, tgt[1] - g.z), err = wrap(Math.atan2(px - g.x, -(pz - g.z)) - g.hd);
    const fx = Math.sin(g.hd), fz = -Math.cos(g.hd), h0 = heightAt(L, g.x, g.z), ahead = (heightAt(L, g.x + fx * 22, g.z + fz * 22) - h0) / 22, [s, c] = g.slopes();
    let want = 21;
    if (Math.abs(err) > 0.4) want = Math.min(want, 12); if (Math.abs(err) > 0.9) want = Math.min(want, 5);
    if (ahead < -0.22 || s < -0.27) want = Math.min(want, 13); if (ahead < -0.42) want = Math.min(want, 8);
    if (Math.hypot(s, c) > 0.4) want = Math.min(want, 10);
    for (const sh of g.stock.all) if (Math.hypot(sh.x - g.x, sh.z - g.z) < 22) { want = Math.min(want, 7); break; }
    if (next < 0) { if (dEnd < 60) want = Math.min(want, 8); if (dEnd < 13) want = 0; }
    // what stands ahead: steer round it, the nearer the harder, and ease off when it is close (ahead, and where the turn it is in is taking it:
    // close to, come down to a speed at which it would only be stopped)
    let dodge = 0; const look = 10 + Math.abs(g.v) * 1.3, turn = g.hd + clamp(g.yaw * 0.6, -0.9, 0.9), tx = Math.sin(turn), tz = -Math.cos(turn);
    for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const [k, qx, qz, qs] = propAt(g.props, g.x + a * PC, g.z + b * PC); if (!k) continue;
      const rx = qx - g.x, rz = qz - g.z, along = rx * fx + rz * fz, side = -rx * fz + rz * fx, room = girth(k, qs) + (solid(k) ? 1.7 : 0.7); if (along < -1 || along > look || Math.abs(side) > room) continue;
      // which side to pass it on: the side the way goes, unless it stands well over on that side; then how far across that is
      const near = 1 - Math.max(along, 0) / look, sE = Math.abs(err) < 0.15 ? (side > 0 ? -1 : 1) : Math.sign(err), d = side * sE < 0.6 * room ? sE : -sE;
      dodge += d * ((room + d * side) / room) * (0.6 + 1.8 * near) * (solid(k) ? 1 : 0.55); if (along < 12 && solid(k) && Math.abs(side) < room * 0.7) want = Math.min(want, 9); }
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const [k, qx, qz, qs] = propAt(g.props, g.x + a * PC, g.z + b * PC); if (!solid(k)) continue;
      const rx = qx - g.x, rz = qz - g.z, close = girth(k, qs) + 0.6;
      for (const [ax, az] of [[fx, fz], [tx, tz]]) { const along = rx * ax + rz * az; if (along > -0.5 && along < 7.5 + close && Math.abs(-rx * az + rz * ax) < close) want = Math.min(want, 4.5); } }
    // scrub that stands as a wall: felt for ahead; steer for the side with less of it, and come up to it slowly
    const feel = (ang: number, d: number) => at(L, g.x + Math.sin(g.hd + ang) * d, g.z - Math.cos(g.hd + ang) * d)[2];
    for (const d of [4, 8, 13, 19]) { if (d > look + 3) break; if (feel(0, d) < WALL * 0.8) continue;
      const l = feel(-0.6, d + 2), r = feel(0.6, d + 2), near = 1 - d / (look + 3); dodge += (l < r ? -1 : l > r ? 1 : err >= 0 ? 1 : -1) * (0.9 + 1.8 * near); want = Math.min(want, d < 9 ? 5 : 9); break; }
    for (const sgn of [-1, 1]) if (feel(sgn * 0.45, 5) > WALL * 0.8) dodge -= sgn * 0.7;
    // a hump, a bank or a crest ahead: look before leaping. Where the bike would leave the ground at this speed it may, if
    // the way it would fly and the ground it would come down on are clear; if not, it comes down to a speed that keeps its
    // wheels on the ground (or that flies somewhere clear). Once it is about to go it holds its line.
    let hold = false;
    if (!g.air && g.v > 5) { const fl = g.leap(g.v);
      if (fl && this.clearFor(fl, err, dodge, next < 0 ? dEnd : 1e9)) hold = fl.off < 0.45 * g.v;
      else if (fl) { let safe = 4; for (const vs of [16, 13, 10.5, 8, 6]) { if (vs >= g.v) continue; const f2 = g.leap(vs); if (!f2 || this.clearFor(f2, err, dodge, next < 0 ? dEnd : 1e9)) { safe = vs; break; } }
        want = Math.min(want, Math.sqrt((safe - 1.5) * (safe - 1.5) + 2 * 8 * Math.max(0, fl.off - 4))); } }
    return { thr: g.v < want ? 1 : 0, brake: g.v > want + 1.5 ? 1 : 0, steer: hold ? 0 : clamp(err * 2.2 * (1 - 0.6 * Math.min(1, Math.abs(dodge))) + clamp(dodge, -1.6, 1.6), -1, 1), hop: false, act: next < 0 && dEnd < 13 && Math.abs(g.v) < 4 };
  }
  /** Whether a flight (Survey.leap) is one to take: short and soft enough, begun on a straight line with nothing being steered
   *  round, and with nothing standing along it or for a few lengths past where it comes down: no trunk, no rock, no scrub, no
   *  sheep, no face, no shore, and not the site. */
  private clearFor(fl: { off: number; air: number; x: number; z: number; hit: number }, err: number, dodge: number, dEnd: number) {
    const g = this.g, L = g.L, fx = Math.sin(g.hd), fz = -Math.cos(g.hd);
    if (fl.air > 1.5 || fl.hit > 9.3 || Math.abs(err) > 0.2 || Math.abs(dodge) > 0.3 || Math.abs(g.yaw) > 0.25 || dEnd < 120) return false;
    const len = Math.hypot(fl.x - g.x, fl.z - g.z) + 18, [h, coast] = at(L, fl.x, fl.z), [s, c] = g.slopes(fl.x, fl.z);
    if (h < 3 || coast < 70 || Math.hypot(s, c) > 0.42) return false;
    for (const sh of g.stock.all) { const rx = sh.x - g.x, rz = sh.z - g.z, along = rx * fx + rz * fz; if (along > -10 && along < len + 14 && Math.abs(-rx * fz + rz * fx) < 26) return false; }
    for (let d = Math.max(0, fl.off - 3); d <= len; d += 3) { const qx = g.x + fx * d, qz = g.z + fz * d;
      if (at(L, qx, qz)[2] > WALL * 0.6) return false;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const [k, px, pz, ps] = propAt(g.props, qx + a * PC, qz + b * PC); if (!solid(k)) continue;
        const rx = px - g.x, rz = pz - g.z, along = rx * fx + rz * fz; if (along > fl.off - 4 && along < len + 2 && Math.abs(-rx * fz + rz * fx) < girth(k, ps) + 2.4) return false; } }
    return true;
  }
}
