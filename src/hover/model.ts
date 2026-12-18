// A first flight in a personal eVTOL: the rules of the `hover` mechanic, with no Phaser in it, so every graphics tier
// plays the same game and `npm run hover` can fly it headless.
//
// The aircraft is flown as its maker describes the Jetson ONE: a flight computer that holds a hover hands-free, one hand
// for direction and height. Here ↑ and ↓ ask for more or less speed ahead (let go, and it slows to a hover), ← and → turn
// it, A climbs and B descends (let go, and it holds its height), C lands it where it is (a radar auto-land). Its numbers are
// the maker's: eight motors, a software limit of 102 km/h, a pilot of up to 95 kg, about 20 minutes on a charge. The
// battery here runs about five times as fast, the course and its gates are the game's own, and so is the 40 m ceiling.
//
// Units: metres, seconds, x east, z south, y up from sea level; the mat it starts on is the origin. A heading is radians
// from north, clockwise (east is π/2), so the nose points along (sin ψ, 0, −cos ψ).
import { Land, LandSpec, Oak, buildLand, segDist, mulberry } from './land';
export { mulberry };

export type V2 = [number, number];
export type V3 = [number, number, number];
const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
const wrap = (a: number) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const toward = (v: number, to: number, step: number) => (v < to ? Math.min(to, v + step) : Math.max(to, v - step));

/** A gate of the course: two marks `w` each side of its middle, across the way it is flown through (`dir`, degrees from north, clockwise),
 *  passed between at a height over the ground from `lo` to `hi`. `flags`: two poles with flags; `tape`: two poles with a
 *  tape across at `hi` to fly under; `balloons`: two marker balloons tethered at the middle of the band. */
/** A marker balloon's radius (m). */
export const BALLOON_R = 1.6;
export interface Gate { at: V2; dir: number; w: number; lo: number; hi: number; kind: 'flags' | 'tape' | 'balloons'; say: string }
/** Everything about one telling (spec §10.31). */
export interface Scenario {
  land: LandSpec;
  mat: V2; mat2: V2;                       // the mat it starts on; the second aircraft's mat
  hover: { lo: number; hi: number; hold: number };   // the hover check after lift-off: a height band (m) to hold, still, for `hold` s
  gates: Gate[];
  landing: { r: number; sink: number; drift: number; centre: number };   // on the mat: within r of its middle; soft: sink and drift (m/s) at touchdown, and within `centre` m of the middle
  par: number;                             // seconds from lift-off to touchdown for the third mark
  ceiling: number; fence: number;          // the game's ceiling over the ground, and how far from the mat it lets you go (m)
  battery: { hover: number; speed: number; climb: number; warn: number; low: number };   // % a second at a hover, more for each m/s of speed and of climb; warnings
  wind: { to: V2; speed: number; gust: number };
  cattle: [number, number, number][];      // herds: where they graze and how many
  egg: V2;                                 // a present under the oaks (the easter egg)
}
export type Phase = 'ground' | 'spin' | 'fly' | 'landed' | 'done' | 'fail';
export interface Input { fwd: number; turn: number; up: number; down: number; auto: boolean }
export interface Ev { k: 'spin' | 'lift' | 'hover' | 'gate' | 'miss' | 'hit' | 'hard' | 'wire' | 'warn' | 'low' | 'egg' | 'touch' | 'auto' | 'ceiling' | 'fence' | 'done' | 'fail' | 'order' | 'check' | 'wrong' | 'wires' | 'under' | 'herd'; s?: string; i?: number }
export interface Cow { x: number; z: number; hd: number; v: number; graze: number; run: number; seed: number }
/** The power line: a pole (x, z) every span along `land.power`, the wires' height at the poles, their sag mid-span. */
export interface Pole { x: number; z: number }
/** Towards the sun, the same in every tier: late in the afternoon, low in the west (azimuth 258°, 16° up), so the oaks
 *  throw long shadows across the gold, the hills have shape, and the run down the creek is flown into the light. */
export const SUN: V3 = (() => { const az = (258 * Math.PI) / 180, el = (16 * Math.PI) / 180; return [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)] as V3; })();
/** The camp at the field's edge, round its spot: two trailers, a van and a pickup, each x, z (m off the spot), heading (rad), half its width and half its length (m). */
export const CAMP: [number, number, number, number, number][] = [[-6, 4, 0.3, 1.3, 4.5], [1, 8, 0.22, 1.3, 4.5], [9, 2, -0.4, 1.2, 3], [14, -6, 1.1, 1.05, 2.9]];
/** The windsock's pole by the camp (m off the camp's spot), and its height. */
export const SOCK: [number, number, number] = [-14, -10, 5.5];
export const WIRE_TOP = 11.2, WIRE_SAG = 1.7, WIRE_SPREAD = 0.95, POLE_SPAN = 72;
export const CRAFT_R = 1.35;               // how far the arms and props reach from the middle (m): the craft is 2.7 m across
export const VMAX = 102 / 3.6;             // the maker's software limit
const ACC = 4.2, BRAKE = 3.4, YAW = 1.25, CLIMB = 3.0, SINK = 2.4, SINK_HIGH = 5, SOFT_SINK = 0.95, VACC = 3.5;
const STEP = 1 / 120;

/** The line the course is meant to be flown along: the mat, each gate's approach, the gate and beyond it, back to the mat. */
export function coursePath(sc: Scenario): V2[] {
  const out: V2[] = [sc.mat];
  for (const g of sc.gates) { const [nx, nz] = gateN(g); out.push([g.at[0] - nx * 20, g.at[1] - nz * 20], g.at, [g.at[0] + nx * 12, g.at[1] + nz * 12]); }
  out.push(sc.mat);
  return out;
}

export class HoverModel {
  land: Land; sc: Scenario;
  phase: Phase = 'ground'; t = 0; flown = 0; spin = 0;
  p: V3; v: V3 = [0, 0, 0]; hd = 0; yawV = 0; u = 0;              // where it is (the skids' height), its velocity, heading, turn rate; the speed ahead it is asked for
  bank = 0; pitch = 0; agl = 0;                                     // how far it leans (rad, for the pictures); the skids' height over the ground
  stage = 0;                                                        // 0 the hover check, 1..n the gates, n + 1 landing on the mat
  holdT = 0; battery = 100; strikes = 0; hitT = -9; auto = false; wireHit = false; egg = false;
  passed: number[] = []; /** when each gate was passed, s from lift-off */ land0?: { sink: number; drift: number; off: number; t: number };
  touchV = 0; lastIn: Input = { fwd: 0, turn: 0, up: 0, down: 0, auto: false };
  ev: Ev[] = []; poles: Pole[] = []; cows: Cow[] = []; gust: V2 = [0, 0]; private warned = new Set<string>(); private ceilT = -9; private fenceT = -9;
  missT = -9; lastMiss = '';
  /** The land a course is flown over: the level's, with the oaks kept off the course (its gates, and the line between them). */
  static landSpec(sc: Scenario): LandSpec {
    const path = coursePath(sc), clear = [...sc.land.clear, ...sc.gates.map((g) => g.at), sc.egg], lane: V2[] = [];
    for (let i = 0; i + 1 < path.length; i++) { const [a, b] = [path[i], path[i + 1]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4); for (let k = 0; k <= n; k++) lane.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]); }
    return { ...sc.land, clear, lane };
  }
  /** `land`, when given, is landSpec's land already built (the XG tier builds it a few milliseconds a frame, behind its loading card). */
  constructor(sc: Scenario, land?: Land) {
    this.sc = sc;
    this.land = land || buildLand(HoverModel.landSpec(sc));
    const L = this.land;
    this.p = [sc.mat[0], L.h(sc.mat[0], sc.mat[1]), sc.mat[1]];
    this.hd = (sc.gates[0] ? Math.atan2(sc.gates[0].at[0] - sc.mat[0], -(sc.gates[0].at[1] - sc.mat[1])) : 0) * 0.6;
    // the power line's poles, every span along it
    const pw = sc.land.power;
    for (let i = 0; i + 1 < pw.length; i++) { const [a, b] = [pw[i], pw[i + 1]], len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(len / POLE_SPAN)); for (let k = i ? 1 : 0; k <= n; k++) this.poles.push({ x: a[0] + ((b[0] - a[0]) * k) / n, z: a[1] + ((b[1] - a[1]) * k) / n }); }
    const r = mulberry(91);
    for (const [x, z, n] of sc.cattle) for (let i = 0; i < n; i++) this.cows.push({ x: x + (r() - 0.5) * 40, z: z + (r() - 0.5) * 30, hd: r() * 6.28, v: 0, graze: r() * 9, run: 0, seed: r() });
  }
  /** The line the course is meant to be flown along: the mat, each gate's approach, the gate and beyond it, back to the mat. */
  path(): V2[] { return coursePath(this.sc); }
  /** The spans of the power line (pole i to pole i + 1) that the course's line crosses: they carry orange marker balls. */
  crossedSpans(): Set<number> {
    if (this.crossed) return this.crossed;
    const path = this.path(), P = this.poles, out = new Set<number>();
    const cross = (ax: number, az: number, bx: number, bz: number, cx: number, cz: number, dx: number, dz: number) => {
      const o = (px: number, pz: number, qx: number, qz: number, rx: number, rz: number) => Math.sign((qx - px) * (rz - pz) - (qz - pz) * (rx - px));
      return o(ax, az, bx, bz, cx, cz) !== o(ax, az, bx, bz, dx, dz) && o(cx, cz, dx, dz, ax, az) !== o(cx, cz, dx, dz, bx, bz); };
    for (let i = 0; i + 1 < P.length; i++) for (let k = 0; k + 1 < path.length; k++) if (cross(P[i].x, P[i].z, P[i + 1].x, P[i + 1].z, path[k][0], path[k][1], path[k + 1][0], path[k + 1][1])) { out.add(i); break; }
    return (this.crossed = out);
  }
  private crossed?: Set<number>;
  /** The gate being flown to, or undefined once all are passed. */
  gate(): Gate | undefined { return this.stage >= 1 && this.stage <= this.sc.gates.length ? this.sc.gates[this.stage - 1] : undefined; }
  /** Where to head next: the gate, or the mat. */
  target(): V2 { const g = this.gate(); return g ? g.at : this.sc.mat; }
  speed() { return Math.hypot(this.v[0], this.v[2]); }
  ground(x: number, z: number) { return this.land.h(x, z); }
  /** A wire's height over a point of the line's span, and how far it is across from the line (for each of the three). */
  wireAt(x: number, z: number): { d: number; y: number; along: number } | undefined {
    let best: { d: number; y: number; along: number } | undefined;
    for (let i = 0; i + 1 < this.poles.length; i++) {
      const a = this.poles[i], b = this.poles[i + 1], ex = b.x - a.x, ez = b.z - a.z, l2 = ex * ex + ez * ez, t = ((x - a.x) * ex + (z - a.z) * ez) / l2;
      if (t < 0 || t > 1) continue;
      const d = ((x - a.x) * -ez + (z - a.z) * ex) / Math.sqrt(l2);
      if (!best || Math.abs(d) < Math.abs(best.d)) {
        const ya = this.ground(a.x, a.z) + WIRE_TOP, yb = this.ground(b.x, b.z) + WIRE_TOP;
        best = { d, y: ya + (yb - ya) * t - WIRE_SAG * 4 * t * (1 - t), along: t };
      }
    }
    return best;
  }

  // ------------------------------------------------------------------ the step
  step(dt: number, inp: Input) {
    this.lastIn = inp;
    // The whole frame's time, in equal steps no longer than STEP. A fixed step left over time for the next frame, so the
    // aircraft moved one, two or three steps' worth from one frame to the next as the frame times wavered, and stood
    // still on some frames of a 144 Hz screen: it read as judder and small jumps.
    dt = Math.min(dt, 0.1); if (dt <= 0) return;
    const n = Math.ceil(dt / STEP - 1e-6), h = dt / n;
    for (let i = 0; i < n; i++) this.sub(h, inp);
  }
  private say(e: Ev) { this.ev.push(e); }
  private sub(dt: number, inp: Input) {
    const sc = this.sc, L = this.land;
    this.t += dt;
    this.herd(dt);
    if (this.phase === 'done' || this.phase === 'fail') { this.spin = Math.max(0, this.spin - dt * 0.6); this.settle(dt); return; }
    // ---- on the ground: A spins the motors up, then lifts it off
    if (this.phase === 'ground' || this.phase === 'landed') {
      if (inp.up > 0 && this.battery > sc.battery.low * 0.5) {
        if (this.spin < 1) { if (this.spin === 0) this.say({ k: 'spin' }); this.phase = 'spin'; }
        else this.phase = 'fly';
      }
      this.u = 0; this.v = [0, 0, 0]; this.settle(dt);
      if (this.phase === 'landed') this.spin = Math.max(0.35, this.spin - dt * 0.3);
      return;
    }
    if (this.phase === 'spin') {
      this.spin = Math.min(1, this.spin + dt / 1.6);
      if (this.spin >= 1) { this.phase = 'fly'; this.say({ k: 'lift' }); }
      this.settle(dt); return;
    }
    // ---- flying: the flight computer turns the stick into a speed ahead, a turn rate and a climb rate
    this.flown += dt;
    const hands = Math.abs(inp.fwd) > 0.05 || Math.abs(inp.turn) > 0.05 || inp.up > 0.05 || inp.down > 0.05;
    if (inp.auto && !this.auto) { this.auto = true; this.say({ k: 'auto' }); }
    else if (this.auto && hands && this.battery > sc.battery.low * 0.5) this.auto = false;
    if (this.battery <= sc.battery.low * 0.5 && !this.auto) { this.auto = true; this.say({ k: 'auto', s: 'battery' }); }
    const fwd = this.auto ? 0 : inp.fwd, turn = this.auto ? 0 : inp.turn;
    if (fwd > 0.02) this.u = Math.min(VMAX, this.u + ACC * fwd * dt * (this.u < 0 ? 2 : 1));
    else if (fwd < -0.02) this.u = Math.max(-4, this.u + (this.u > 0 ? BRAKE * 1.6 : 1.5) * fwd * dt);
    else this.u = toward(this.u, 0, BRAKE * dt);
    this.yawV += (turn * YAW - this.yawV) * Math.min(1, dt / 0.22);
    this.hd = wrap(this.hd + this.yawV * dt);
    const f: V2 = [Math.sin(this.hd), -Math.cos(this.hd)], r: V2 = [Math.cos(this.hd), Math.sin(this.hd)];
    // the air: a light breeze and its gusts, which the flight computer mostly takes out
    const gk = 0.5 + 0.5 * Math.sin(this.t * 0.31) * Math.sin(this.t * 0.73 + 1.3);
    this.gust = [sc.wind.to[0] * sc.wind.speed * (0.6 + sc.wind.gust * gk), sc.wind.to[1] * sc.wind.speed * (0.6 + sc.wind.gust * gk)];
    // horizontal: towards the asked velocity, no faster than the motors can tilt it
    const want: V2 = [f[0] * this.u, f[1] * this.u];
    let ax = (want[0] - this.v[0]) * 1.6, az = (want[1] - this.v[2]) * 1.6; const am = Math.hypot(ax, az), AM = 9;
    if (am > AM) { ax *= AM / am; az *= AM / am; }
    ax += (this.gust[0] - this.v[0]) * 0.012; az += (this.gust[1] - this.v[2]) * 0.012;
    // the fence of the training area: past it, the flight computer turns it back
    const dm = Math.hypot(this.p[0] - sc.mat[0], this.p[2] - sc.mat[1]);
    if (dm > sc.fence) { const k = (dm - sc.fence) * 0.6; ax -= ((this.p[0] - sc.mat[0]) / dm) * k; az -= ((this.p[2] - sc.mat[1]) / dm) * k; if (this.t - this.fenceT > 6) { this.fenceT = this.t; this.say({ k: 'fence' }); } }
    // vertical: climb, descend, or hold the height; gently near the ground (the radar), and never over the ceiling
    const gy = this.ground(this.p[0], this.p[2]); this.agl = this.p[1] - gy;
    let vy = this.auto ? (this.speed() > 0.6 ? 0 : -SOFT_SINK) : inp.up * CLIMB - inp.down * (SINK + (SINK_HIGH - SINK) * clamp((this.agl - 6) / 4, 0, 1));   // it comes down faster from high up
    if (vy < 0 && this.agl < 2.6) vy = Math.max(vy, -0.5 - 0.55 * Math.max(0, this.agl - 0.3));   // the radar: it eases the last metres down
    if (this.agl > sc.ceiling - 2 && vy > 0) { vy = Math.min(vy, (sc.ceiling - this.agl) * 0.8); if (this.agl > sc.ceiling - 0.6 && this.t - this.ceilT > 6) { this.ceilT = this.t; this.say({ k: 'ceiling' }); } }
    // ground effect and the tilt of a turn cost a little height that the computer catches up
    const ay = clamp((vy - this.v[1]) * 3.2, -VACC, VACC);
    this.v[0] += ax * dt; this.v[2] += az * dt; this.v[1] += ay * dt;
    const sp = Math.hypot(this.v[0], this.v[2]); if (sp > VMAX) { this.v[0] *= VMAX / sp; this.v[2] *= VMAX / sp; }
    const prev: V3 = [...this.p] as V3;
    this.p[0] += this.v[0] * dt; this.p[1] += this.v[1] * dt; this.p[2] += this.v[2] * dt;
    // what it looks like: banked into the turn, nose down to speed up (the scenes draw these)
    const latA = ax * r[0] + az * r[1], fwdA = ax * f[0] + az * f[1];
    this.bank += (clamp(latA / 9.8 + this.yawV * this.speed() / 9.8 * 0.5, -0.7, 0.7) - this.bank) * Math.min(1, dt / 0.25);
    this.pitch += (clamp(fwdA / 9.8 + this.u * 0.006, -0.4, 0.45) - this.pitch) * Math.min(1, dt / 0.25);
    // the battery
    this.battery = Math.max(0, this.battery - dt * (sc.battery.hover + sc.battery.speed * sp + sc.battery.climb * Math.max(0, this.v[1])));
    if (this.battery < sc.battery.warn && !this.warned.has('w')) { this.warned.add('w'); this.say({ k: 'warn' }); }
    if (this.battery < sc.battery.low && !this.warned.has('l')) { this.warned.add('l'); this.say({ k: 'low' }); }
    this.collide(prev);
    if (this.phase !== 'fly') return;
    this.gates(prev);
    this.wires(prev);
    // the ground
    const g2 = this.ground(this.p[0], this.p[2]); this.agl = this.p[1] - g2;
    if (this.agl <= 0 && this.v[1] > 0.05) { this.p[1] = g2; this.agl = 0; }   // lifting off
    else if (this.agl <= 0) {
      const sink = -this.v[1], drift = Math.hypot(this.v[0], this.v[2]);
      this.p[1] = g2; this.agl = 0;
      if (sink > 2.2 || drift > 3.5) this.strike('hard', 'A hard touchdown');
      this.touch(sink, drift);
      return;
    }
    // the hover check, after lift-off: still, in the band, for a few seconds
    if (this.stage === 0) {
      const still = sp < 1.0 && Math.abs(this.v[1]) < 0.5 && this.agl >= sc.hover.lo && this.agl <= sc.hover.hi;
      this.holdT = still ? this.holdT + dt : Math.max(0, this.holdT - dt * 2);
      if (this.holdT >= sc.hover.hold) { this.stage = 1; this.say({ k: 'hover' }); }
    }
    // the present under the oaks
    if (!this.egg && Math.hypot(this.p[0] - sc.egg[0], this.p[2] - sc.egg[1]) < 7 && this.agl < 7) { this.egg = true; this.say({ k: 'egg' }); }
  }
  /** Touched down: on the mat after the last gate is the end of the flight; anywhere else it waits, motors idling, for A. */
  private touch(sink: number, drift: number) {
    const sc = this.sc, off = Math.hypot(this.p[0] - sc.mat[0], this.p[2] - sc.mat[1]);
    this.v = [0, 0, 0]; this.u = 0; this.yawV = 0; this.auto = false; this.touchV = sink;
    if (this.stage > sc.gates.length && off <= sc.landing.r) {
      this.land0 = { sink, drift, off, t: this.flown }; this.phase = 'done'; this.say({ k: 'done' }); return;
    }
    if (this.battery <= 0.01 || this.battery <= sc.battery.low * 0.5) { this.phase = 'fail'; this.say({ k: 'fail', s: 'battery' }); return; }
    this.phase = 'landed'; this.say({ k: 'touch', s: off <= sc.landing.r ? 'mat' : 'grass' });
  }
  /** The craft at rest: on the ground under it. */
  private settle(dt: number) { const g = this.ground(this.p[0], this.p[2]); this.p[1] += (g - this.p[1]) * Math.min(1, dt * 10); this.agl = this.p[1] - g; this.bank *= 0.95; this.pitch *= 0.95; }
  private strike(k: Ev['k'], s: string) {
    if (this.t - this.hitT < 1.4) return;
    this.hitT = this.t; this.strikes++; this.say({ k, s });
  }

  // ------------------------------------------------------------------ what it can hit
  /** The crown of an oak as the rules have it: an ellipsoid a little inside the drawn one (its edge is leaves). */
  crown(o: Oak) { const g = this.ground(o.x, o.z), rv = (o.h - o.hb) / 2; return { c: [o.x, g + o.hb + rv, o.z] as V3, r: o.r * 0.9, rv: rv * 0.92, g }; }
  private collide(prev: V3) {
    const L = this.land, q: V3 = [this.p[0], this.p[1] + 0.55, this.p[2]];
    for (const o of L.oaksNear(q[0], q[2], 14)) {
      const cr = this.crown(o), R = CRAFT_R;
      const dx = (q[0] - cr.c[0]) / (cr.r + R), dy = (q[1] - cr.c[1]) / (cr.rv + R), dz = (q[2] - cr.c[2]) / (cr.r + R), d = Math.hypot(dx, dy, dz);
      let n: V3 | undefined;
      if (d < 1) n = norm([dx / (cr.r + R), dy / (cr.rv + R), dz / (cr.r + R)]);
      const tr = 0.25 + 0.07 * o.r, hd = Math.hypot(q[0] - o.x, q[2] - o.z);
      if (!n && hd < tr + R && q[1] < cr.g + o.hb + 1.2) n = [(q[0] - o.x) / (hd || 1), 0, (q[2] - o.z) / (hd || 1)];
      if (!n) continue;
      // pushed back out, the way in taken off its speed
      const vn = this.v[0] * n[0] + this.v[1] * n[1] + this.v[2] * n[2];
      if (vn < 0) { this.v[0] -= vn * n[0] * 1.4; this.v[1] -= vn * n[1] * 1.4; this.v[2] -= vn * n[2] * 1.4; }
      this.v[0] *= 0.6; this.v[2] *= 0.6; this.u *= 0.4;
      this.p[0] = prev[0] + n[0] * 0.08; this.p[2] = prev[2] + n[2] * 0.08; this.p[1] = Math.max(prev[1], this.p[1]);
      this.strike('hit', o.kind === 3 ? 'Into the big oak’s branches' : o.kind === 1 ? 'Into a valley oak’s branches' : 'Into an oak’s branches');
    }
    // the power line's poles, and the wires
    for (const pl of this.poles) { const hd = Math.hypot(this.p[0] - pl.x, this.p[2] - pl.z); if (hd < CRAFT_R + 0.25 && this.p[1] < this.ground(pl.x, pl.z) + WIRE_TOP + 0.5) this.bump(pl.x, pl.z, CRAFT_R + 0.25, 'Into a power pole'); }
    const w = this.wireAt(q[0], q[2]);
    if (w && Math.abs(w.d) < WIRE_SPREAD + CRAFT_R && q[1] > w.y - 0.45 - 0.7 && q[1] < w.y + 0.55 + 0.6) {
      this.wireHit = true; this.v = [0, 0, 0]; this.u = 0; this.p = prev; this.strikes++; this.say({ k: 'wire' });
      this.phase = 'fail'; this.say({ k: 'fail', s: 'wire' });
    }
    // the camp's trailers, van and pickup, the water tank, the second aircraft on its mat, the cattle
    const sp = this.sc.land, gy = this.ground(q[0], q[2]);
    for (const [ox, oz, h, hw, hl] of CAMP) {
      const cx = sp.camp[0] + ox, cz = sp.camp[1] + oz, dx = q[0] - cx, dz = q[2] - cz, c = Math.cos(h), s = Math.sin(h);
      const u = dx * c + dz * s, w = -dx * s + dz * c;   // across it, along it
      if (Math.abs(u) < hw + CRAFT_R && Math.abs(w) < hl + CRAFT_R * 0.6 && this.p[1] - this.ground(cx, cz) < 3.2) { const k = clamp(w, -hl, hl); this.bump(cx - s * k, cz + c * k, hw + CRAFT_R, 'Into a trailer at the camp'); }
    }
    if (Math.hypot(q[0] - sp.tank[0], q[2] - sp.tank[1]) < 4 + CRAFT_R && this.p[1] - this.ground(sp.tank[0], sp.tank[1]) < 4.6) this.bump(sp.tank[0], sp.tank[1], 4 + CRAFT_R, 'Into the water tank');
    { const sx = sp.camp[0] + SOCK[0], sz = sp.camp[1] + SOCK[1]; if (Math.hypot(q[0] - sx, q[2] - sz) < 0.4 + CRAFT_R && this.p[1] - this.ground(sx, sz) < SOCK[2] + 0.3) this.bump(sx, sz, 0.4 + CRAFT_R, 'Into the windsock’s pole'); }
    for (const b of sp.bales || []) if (Math.hypot(q[0] - b[0], q[2] - b[1]) < 0.85 + CRAFT_R && this.p[1] - this.ground(b[0], b[1]) < 1.5) this.bump(b[0], b[1], 0.85 + CRAFT_R, 'Into a hay bale');
    if (Math.hypot(q[0] - this.sc.mat2[0], q[2] - this.sc.mat2[1]) < 2 * CRAFT_R && this.p[1] - this.ground(this.sc.mat2[0], this.sc.mat2[1]) < 1.6) this.bump(this.sc.mat2[0], this.sc.mat2[1], 2 * CRAFT_R, 'Into the other aircraft');
    if (this.p[1] - gy < 1.9) for (const c of this.cows) if (Math.hypot(q[0] - c.x, q[2] - c.z) < 1.2 + CRAFT_R) { this.bump(c.x, c.z, 1.2 + CRAFT_R, 'Into a cow'); c.run = 1; }
    // the gates' poles and balloons
    for (let i = 0; i < this.sc.gates.length; i++) {
      const g = this.sc.gates[i], [nx, nz] = gateN(g), tx = -nz, tz = nx, gy = this.ground(g.at[0], g.at[1]);
      for (const s of [-1, 1]) {
        const mx = g.at[0] + tx * g.w * s, mz = g.at[1] + tz * g.w * s, hd = Math.hypot(q[0] - mx, q[2] - mz);
        if (g.kind === 'balloons') { const by = gy + (g.lo + g.hi) / 2; if (Math.hypot(hd, q[1] - by) < BALLOON_R + R0) this.bump(mx, mz, BALLOON_R + R0, 'Into a marker balloon'); }
        else if (hd < 0.15 + R0 && q[1] < gy + g.hi + 1.2) this.bump(mx, mz, 0.15 + R0, 'Into a gate post');
      }
    }
  }
  /** Glanced off something round and upright at (x, z): pushed out to `r` from it, the speed into it reversed and the rest kept. */
  private bump(x: number, z: number, r: number, s: string) {
    const dx = this.p[0] - x, dz = this.p[2] - z, d = Math.hypot(dx, dz) || 1, nx = dx / d, nz = dz / d, vn = this.v[0] * nx + this.v[2] * nz;
    this.p[0] = x + nx * (r + 0.05); this.p[2] = z + nz * (r + 0.05);
    if (vn < 0) { this.v[0] -= 1.4 * vn * nx; this.v[2] -= 1.4 * vn * nz; }
    this.v[0] *= 0.6; this.v[2] *= 0.6; this.u *= 0.4; this.strike('hit', s);
  }
  /** Crossing a gate's line: the one being flown to counts if it was crossed between the marks and in the band; any other says which comes first. */
  private gates(prev: V3) {
    const sc = this.sc;
    for (let i = 0; i < sc.gates.length; i++) {
      const g = sc.gates[i], [nx, nz] = gateN(g), s0 = (prev[0] - g.at[0]) * nx + (prev[2] - g.at[1]) * nz, s1 = (this.p[0] - g.at[0]) * nx + (this.p[2] - g.at[1]) * nz;
      if (s0 > 0 && s1 <= 0 && i + 1 === this.stage) {   // through the gate being flown to, the wrong way
        const k = s0 / (s0 - s1), lat = (prev[0] + (this.p[0] - prev[0]) * k - g.at[0]) * -nz + (prev[2] + (this.p[2] - prev[2]) * k - g.at[1]) * nx;
        if (Math.abs(lat) < g.w && this.t - this.missT > 1) { this.missT = this.t; this.lastMiss = 'wrong'; this.say({ k: 'wrong', i }); }
        continue;
      }
      if (!(s0 < 0 && s1 >= 0)) continue;
      const k = -s0 / (s1 - s0), cx = prev[0] + (this.p[0] - prev[0]) * k, cz = prev[2] + (this.p[2] - prev[2]) * k, cy = prev[1] + (this.p[1] - prev[1]) * k;
      const lat = (cx - g.at[0]) * -nz + (cz - g.at[1]) * nx, alt = cy - this.ground(g.at[0], g.at[1]);
      if (Math.abs(lat) > g.w + 6) continue;   // well wide of it: not an attempt
      if (i + 1 !== this.stage) { if (this.stage === 0) this.say({ k: 'check' }); else if (i + 1 > this.stage) this.say({ k: 'order', i: this.stage }); continue; }   // before the hover check no gate counts: say so
      const why = Math.abs(lat) > g.w - 0.6 ? 'wide' : alt > g.hi ? 'high' : alt < g.lo ? 'low' : '';
      if (why) { this.missT = this.t; this.lastMiss = why; this.say({ k: 'miss', i, s: why }); continue; }
      this.passed.push(this.flown); this.stage++; this.say({ k: 'gate', i });
    }
  }
  /** The power line ahead: a warning when it is being flown at, low; a cheer for passing under it. */
  private wires(prev: V3) {
    for (let i = 0; i + 1 < this.poles.length; i++) {
      const a = this.poles[i], b = this.poles[i + 1], ex = b.x - a.x, ez = b.z - a.z, l = Math.hypot(ex, ez), nx = -ez / l, nz = ex / l;
      const d0 = (prev[0] - a.x) * nx + (prev[2] - a.z) * nz, d1 = (this.p[0] - a.x) * nx + (this.p[2] - a.z) * nz, t = ((this.p[0] - a.x) * ex + (this.p[2] - a.z) * ez) / (l * l);
      if (t < -0.05 || t > 1.05) continue;
      const w = this.wireAt(this.p[0], this.p[2]); if (!w) continue;
      // flown at: within 6 s at this speed, and not well over the wires
      const closing = -Math.sign(d1) * (this.v[0] * nx + this.v[2] * nz);
      if (closing > 2 && Math.abs(d1) / closing < 6 && Math.abs(d1) > 8 && this.p[1] < w.y + 4 && this.t - this.wiresT > 10) { this.wiresT = this.t; this.say({ k: 'wires' }); }
      if (d0 !== 0 && Math.sign(d0) !== Math.sign(d1) && this.p[1] + 1.2 < w.y - WIRE_SPREAD) this.say({ k: 'under' });
    }
  }
  private wiresT = -99; private herdT = -99;
  /** The cattle: grazing, wandering a little, and trotting off from the aircraft when it comes low. */
  private herd(dt: number) {
    for (const c of this.cows) {
      const dx = c.x - this.p[0], dz = c.z - this.p[2], d = Math.hypot(dx, dz), scared = this.phase === 'fly' && d < 45 && this.agl < 22;
      if (scared) { if (c.run === 0 && this.t - this.herdT > 20) { this.herdT = this.t; this.say({ k: 'herd' }); } c.run = Math.min(1, c.run + dt * 2); const a = Math.atan2(dx, -dz); c.hd += wrap(a - c.hd) * Math.min(1, dt * 3); }
      else c.run = Math.max(0, c.run - dt * 0.4);
      c.graze += dt;
      const walk = c.run > 0.05 ? 2.8 * c.run : Math.sin(c.graze * 0.21 + c.seed * 9) > 0.85 ? 0.45 : 0;
      c.v += (walk - c.v) * Math.min(1, dt * 2);
      if (c.run < 0.05) c.hd += Math.sin(c.graze * 0.13 + c.seed * 20) * dt * 0.08;
      c.x += Math.sin(c.hd) * c.v * dt; c.z -= Math.cos(c.hd) * c.v * dt;
    }
  }

  // ------------------------------------------------------------------ the result
  /** The three marks: clean (nothing hit), soft (a gentle touchdown, square on the mat), quick (inside the par). */
  marks() {
    const sc = this.sc, l = this.land0;
    const clean = this.strikes === 0, soft = !!l && l.sink <= sc.landing.sink && l.drift <= sc.landing.drift && l.off <= sc.landing.centre, quick = !!l && l.t <= sc.par;
    const n = (clean ? 1 : 0) + (soft ? 1 : 0) + (quick ? 1 : 0);
    return { clean, soft, quick, stars: n === 3 ? 3 : n === 2 ? 2 : 1 };
  }

  // ------------------------------------------------------------------ the bot: flies each gate's line, slowing for the bends
  bot(): Input {
    const sc = this.sc, out: Input = { fwd: 0, turn: 0, up: 0, down: 0, auto: false };
    if (this.phase === 'ground' || this.phase === 'spin' || this.phase === 'landed') { out.up = 1; return out; }
    if (this.phase !== 'fly') return out;
    const P: V2 = [this.p[0], this.p[2]];
    // the hover check: up to the middle of the band over the mat, and still
    if (this.stage === 0) { const want = (sc.hover.lo + sc.hover.hi) / 2; this.altTo(out, want, true); this.speedTo(out, 0); return out; }
    // landing: a dive for the mat, braking at what the model can do, then down
    if (this.stage > sc.gates.length) {
      const dx = sc.mat[0] - P[0], dz = sc.mat[1] - P[1], d = Math.hypot(dx, dz), hd = Math.atan2(dx, -dz), ahead = Math.cos(wrap(hd - this.hd));
      if (d > 0.6) this.steerTo(out, hd);
      const v = Math.min(24, Math.sqrt(2 * 2.6 * Math.max(0, d - 2.2))) * (ahead > 0.8 ? 1 : 0.2), vAlong = this.v[0] * Math.sin(this.hd) - this.v[2] * Math.cos(this.hd);
      this.speedTo(out, d < 1.5 ? (ahead > 0.9 && d > 0.6 ? Math.min(0.7, d * 0.6) : 0) : v); if (d < 1.5 && vAlong > 0.9) out.fwd = -0.6;   // over it: creep to the middle
      if ((d < 1.0 && this.speed() < 0.35) || (d < 1.4 && this.agl < 2.2 && this.v[1] < -0.2)) out.down = 1;   // and once on the way down, keep going
      else this.altTo(out, this.clearAlt(P, sc.mat, 3), d < 40);
      return out;
    }
    const g = this.gate()!, n = gateN(g), s = (P[0] - g.at[0]) * n[0] + (P[1] - g.at[1]) * n[1], lat = (P[0] - g.at[0]) * -n[1] + (P[1] - g.at[1]) * n[0];
    // past the gate's line without passing it: round again, from well back
    if (s > 2 || (this.botBack && s > -30)) { this.botBack = true; const A: V2 = [g.at[0] - n[0] * 45, g.at[1] - n[1] * 45]; this.steerTo(out, Math.atan2(A[0] - P[0], -(A[1] - P[1]))); this.speedTo(out, 8); this.altTo(out, this.clearAlt(P, g.at, (g.lo + g.hi) / 2), false); return out; }
    this.botBack = false;
    const look = clamp(6 + this.speed() * 0.9, 8, 28) + Math.abs(lat) * 0.15, a = Math.min(s + look, 20);   // a point on the gate's line ahead: it brings the bot onto the line before the gate
    const aim: V2 = [g.at[0] + n[0] * a, g.at[1] + n[1] * a];
    const hd = Math.atan2(aim[0] - P[0], -(aim[1] - P[1])); this.steerTo(out, hd);
    this.speedTo(out, this.botSpeed(P, Math.abs(wrap(hd - this.hd))));
    this.altTo(out, Math.max(this.clearAlt(P, aim, (g.lo + g.hi) / 2), this.clearAlt(P, [P[0] + this.v[0] * 1.3, P[1] + this.v[2] * 1.3], 0, 1.5)), false);
    return out;
  }
  private botBack = false;
  /** The fastest the bot should go: no faster than it can turn into the gates ahead (their lines, as a polyline), and slow while it turns. */
  private botSpeed(P: V2, err: number) {
    const sc = this.sc, pts: V2[] = [P];
    for (let i = this.stage - 1; i < sc.gates.length && pts.length < 9; i++) { const g = sc.gates[i], n = gateN(g); if (i > this.stage - 1 || (P[0] - g.at[0]) * n[0] + (P[1] - g.at[1]) * n[1] < -22) pts.push([g.at[0] - n[0] * 18, g.at[1] - n[1] * 18]); pts.push(g.at); }
    if (pts.length < 9) pts.push(sc.mat);
    let v = 25.5, d = 0;
    for (let i = 1; i + 1 < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], c = pts[i + 1], l1 = Math.hypot(b[0] - a[0], b[1] - a[1]), l2 = Math.hypot(c[0] - b[0], c[1] - b[1]); d += l1;
      const th = Math.abs(wrap(Math.atan2(c[0] - b[0], -(c[1] - b[1])) - Math.atan2(b[0] - a[0], -(b[1] - a[1]))));
      const R = (Math.min(l1, l2) * 0.5) / Math.max(0.02, Math.tan(th / 2)), vk = i + 2 === pts.length && this.stage === sc.gates.length ? Math.min(Math.sqrt(5 * R), Math.sqrt(2 * 3.0 * Math.max(0, l2 - 2))) : Math.sqrt(5 * R);   // out of the last gate: no faster than it can stop on the mat
      v = Math.min(v, Math.sqrt(vk * vk + 2 * 2.6 * Math.max(0, d - 6)));
    }
    return v * (err > 0.9 ? 0.35 : err > 0.45 ? 0.7 : 1);
  }
  /** The height to fly at towards a place: the band's middle, and clear of any oak crown and the wires on the way. */
  private clearAlt(P: V2, to: V2, band: number, room = 3) {
    let want = band; const gy = this.ground(P[0], P[1]), d = Math.hypot(to[0] - P[0], to[1] - P[1]) || 1, ux = (to[0] - P[0]) / d, uz = (to[1] - P[1]) / d;
    for (let k = 0; k <= 10; k++) { const r = Math.min(d, k * (2.5 + this.speed() * 0.22)), x = P[0] + ux * r, z = P[1] + uz * r;
      for (const o of this.land.oaksNear(x, z, 24)) {   // a crown in the way: under it if there is room (the avenue's, the big oak's boughs), else over
        const hd = Math.hypot(o.x - x, o.z - z), cr = this.crown(o), m = room - 1.5, reach = cr.r + CRAFT_R + m; if (hd >= reach) continue;
        const under = cr.c[1] - gy - (cr.rv + CRAFT_R + 0.3) * Math.sqrt(Math.max(0, 1 - (hd / reach) ** 2)) - 0.55;   // the most the craft may fly at under it, there
        if (want < under - 0.8 && hd > 0.25 + 0.07 * o.r + CRAFT_R + 1.2) continue;
        want = Math.max(want, this.ground(o.x, o.z) + o.h + 2.5 - gy); }
      const w = this.wireAt(x, z); if (w && Math.abs(w.d) < 12 && want + gy > w.y - 4.5) want = Math.max(want, w.y + 4 - gy); }   // under the wires where the band is well below them, else over
    return Math.min(want, this.sc.ceiling - 3);
  }
  private steerTo(out: Input, hd: number) { const e = wrap(hd - this.hd); out.turn = clamp(e * 2.4 - this.yawV * 0.3, -1, 1); }
  private speedTo(out: Input, v: number) { const e = v - this.u; out.fwd = e > 0.12 ? clamp(e / 2, 0.1, 1) : e < -0.4 ? clamp(e / 3, -1, -0.1) : 0; }
  private altTo(out: Input, want: number, gentle: boolean) { const e = want - this.agl - this.v[1] * 0.5; if (e > 0.2) out.up = clamp(e * 0.7, 0.12, 1); else if (e < -0.2) out.down = clamp(-e * (gentle ? 0.3 : 0.5), 0.08, 1); }
}
const R0 = CRAFT_R;
/** The way a gate is flown through, as a unit vector (x, z). */
export function gateN(g: Gate): V2 { const a = (g.dir * Math.PI) / 180; return [Math.sin(a), -Math.cos(a)]; }
function norm(v: V3): V3 { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
export { segDist };
