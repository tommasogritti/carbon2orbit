// Eyes over the hill: the rules of the `eyes` mechanic, with no Phaser in it, so every graphics tier plays the same game.
// A hand-held tube is aimed and fired from a hill; the rocket climbs about 760 m; a camera comes down under a small
// parachute, drifting with the wind and swinging, and the player points it and takes pictures. What a picture shows is
// worked out here from one camera (the same one the 3D renderer draws through): which stretches of the fire's edge are
// in the frame and not hidden by smoke, whether the fire crew and the ways out are, and whether it is sharp.
//
// Units: metres, x east, z south, y up from sea level; the land is a 3 km square centred on the origin (land.ts lays it out).
// The scenario (the fire, the crew, the tracks, the wind and its turn) is the game's own and comes from `Scenario`.
import { Land, buildLand, LandSpec, mulberry } from './land';
export { mulberry };

export type V2 = [number, number];
export type V3 = [number, number, number];
const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
const sstep = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const norm2 = (v: V2): V2 => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };
export const norm3 = (v: V3): V3 => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot3 = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** A way out for the crew: a name for the phone, its path from the crew, and the point a picture must show to judge it. */
export interface Route { id: string; name: string; path: V2[]; check: V2 }
/** Everything about one telling (spec §10.26): the land, where things are, the wind and its turn, the rules' numbers. */
export interface Scenario {
  land: LandSpec; theme?: string;
  launch: V2; climb: number; climbTime: number; maxLean: number;        // the hill top; how high the rocket goes (m) and how long it takes (s); the tube's greatest lean (rad)
  sink: number; maxTilt: number; fov: number; shots: number; interval: number; // m/s under the parachute; how far the camera can look off straight down (rad); the picture's vertical field of view (deg, the whole screen); pictures; s between them
  fire: { c: V2; a: number; b: number; head: number; rate: number; seed: number }; // the fire: centre, half length along the first wind and half width, the head's share of the length ahead of the centre, the head's speed (m/s)
  wind: { d0: V2; d1: V2; turn: [number, number]; top: number; low: number };    // blowing towards d0, turning to d1 between two times after launch (s); speed high up and near the ground (m/s)
  crew: V2; routes: Route[];
  people: number; seeRoute: number;                                    // heights above the ground (m) under which people, and a route's state, can be made out
  stars: { edge3: number; edge2: number; edge1: number; spare: number };
}
/** The phases of the level. */
export type Phase = 'aim' | 'climb' | 'chute' | 'down';
/** One picture, as the phone shows it. */
export interface Photo { t: number; h: number; at: V2; quad: V2[]; edge: number; hidden: number; blur: boolean; crew: 0 | 1 | 2; route?: { id: string; ok: boolean; why: string }; news: string[]; fire: number; smoke: number; newly: number[] }

export const EDGE_N = 72;          // the fire's edge in stretches of 5° round its centre: the phone's map fills in by these
const FIRE_N = 180;                // the edge's shape, 2° a step
const CREW_TAU = 1.3;              // how much smoke the appliance still shows through (its light bar flashes); the edge hides under 0.85
export const SMOKE_N = 8;          // where the smoke comes from: eight places on the edge
const SHARP = 0.15;                // rad/s of swing above which a picture blurs
const FRAME_X = 98, FRAME_Y = 73.5; // the picture's half size on the 320 × 180 screen (4:3, centred): the brackets

/** A camera: where it is and its axes (right, up, forward), the screen's tangent of half its height. */
export interface Cam { p: V3; r: V3; u: V3; f: V3; tan: number }

export class EyesModel {
  land: Land; sc: Scenario;
  phase: Phase = 'aim'; t = 0; tl = -1; clock = 0;                      // seconds in the level; since launch (-1 before); the scenario's clock (stands still while aiming)
  lean: V2 = [0, 0];                                                    // the tube's lean: tan of its angle off vertical, east and south
  pos: V3 = [0, 0, 0]; vel: V3 = [0, 0, 0]; apex: V3 = [0, 0, 0];
  swing: V2 = [0, 0]; swingV: V2 = [0, 0];                             // the camera's swing under the parachute, rad east and south
  aim: V2 = [0, 0]; aimV: V2 = [0, 0];                                 // where it looks: tan off straight down, east and south
  fireR = new Float32Array(FIRE_N); fireC: V2; burnt = 0;
  mapped = new Uint8Array(EDGE_N); smokeDir: V2; trail: V2[] = [];
  photos: Photo[] = []; shotsLeft: number; lastShot = -9; crewFound = false; wayOut?: { id: string; t: number }; routeSeen: Record<string, { ok: boolean; t: number; why: string }> = {};
  crewPos: V2; crewGo = 0; landedAt = -1; gustK = 1;
  constructor(sc: Scenario) {
    this.sc = sc; this.land = buildLand(sc.land); this.fireC = [...sc.fire.c]; this.smokeDir = norm2(sc.wind.d0); this.shotsLeft = sc.shots; this.crewPos = [...sc.crew];
    const f = sc.fire, d0 = norm2(sc.wind.d0), rnd = mulberry(f.seed);
    const ph = [rnd() * 6.28, rnd() * 6.28, rnd() * 6.28];
    for (let i = 0; i < FIRE_N; i++) {
      const th = (i / FIRE_N) * Math.PI * 2, dx = Math.cos(th), dz = Math.sin(th);
      const u = dx * d0[0] + dz * d0[1], v = -dx * d0[1] + dz * d0[0];   // along the wind and across it
      const a = u > 0 ? f.a * (1 + f.head) : f.a * (1 - f.head);          // the head runs further ahead than the back lies behind
      let r = 1 / Math.sqrt((u * u) / (a * a) + (v * v) / (f.b * f.b));
      r *= 1 + 0.09 * Math.sin(th * 3 + ph[0]) + 0.06 * Math.sin(th * 5 + ph[1]) + 0.04 * Math.sin(th * 9 + ph[2]);
      this.fireR[i] = r;
    }
    this.place();
  }
  /** Back at the start of the hill, tube upright. */
  place() { const [x, z] = this.sc.launch; this.pos = [x, this.land.h(x, z) + 1.4, z]; this.vel = [0, 0, 0]; }

  // ------------------------------------------------------------------ the scenario: wind, fire, smoke
  /** Which way the wind blows at a time after launch (unit, towards), and how hard at a height above the ground. */
  windDir(tl: number): V2 { const k = sstep(this.sc.wind.turn[0], this.sc.wind.turn[1], tl), a = norm2(this.sc.wind.d0), b = norm2(this.sc.wind.d1); return norm2([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]); }
  windSpeed(agl: number, t: number) { const w = this.sc.wind; return (w.low + (w.top - w.low) * clamp(agl / 600, 0, 1)) * (1 + 0.12 * Math.sin(t * 0.37) + 0.08 * Math.sin(t * 1.13 + 2)); }
  /** The turn has begun (for the call). */ turning() { return this.tl >= this.sc.wind.turn[0]; }
  /** The fire's edge at an angle (rad), as a radius from its centre. */
  fireAt(th: number) { const u = (((th / (Math.PI * 2)) % 1) + 1) % 1 * FIRE_N, i = Math.floor(u) % FIRE_N, k = u - Math.floor(u); return this.fireR[i] * (1 - k) + this.fireR[(i + 1) % FIRE_N] * k; }
  edgePoint(i: number, n = EDGE_N): V2 { const th = ((i + 0.5) / n) * Math.PI * 2, r = this.fireAt(th); return [this.fireC[0] + Math.cos(th) * r, this.fireC[1] + Math.sin(th) * r]; }
  /** How hard the fire burns at a place on its edge, 0..1: hardest at the head. */
  edgeHeat(th: number) { const w = this.smokeDir, c = Math.cos(th) * w[0] + Math.sin(th) * w[1]; return 0.22 + 0.78 * Math.max(0, c) ** 2; }
  /** Whether the fire burns at a point (inside its edge). */
  inFire(x: number, z: number) { const dx = x - this.fireC[0], dz = z - this.fireC[1]; return Math.hypot(dx, dz) < this.fireAt(Math.atan2(dz, dx)); }
  /** How far a point is outside the edge (negative inside). */
  fireDist(x: number, z: number) { const dx = x - this.fireC[0], dz = z - this.fireC[1]; return Math.hypot(dx, dz) - this.fireAt(Math.atan2(dz, dx)); }
  private stepFire(dt: number) {
    const w = this.smokeDir, f = this.sc.fire, L = this.land;
    for (let i = 0; i < FIRE_N; i++) {
      const th = (i / FIRE_N) * Math.PI * 2, dx = Math.cos(th), dz = Math.sin(th), r = this.fireR[i];
      const x = this.fireC[0] + dx * r, z = this.fireC[1] + dz * r, ahead = Math.max(0, dx * w[0] + dz * w[1]);
      let v = 0.03 + f.rate * ahead ** 2.2;
      v *= L.fuel(x + dx * 4, z + dz * 4);                                 // a track, the firebreak, the stream or grazed pasture stop it or slow it
      this.fireR[i] = r + v * dt;
    }
    // keep the edge from crinkling: a little smoothing round it
    const s = this.fireR.slice(), k = Math.min(0.3, dt * 0.6); for (let i = 0; i < FIRE_N; i++) this.fireR[i] = s[i] * (1 - k) + (s[(i + 1) % FIRE_N] + s[(i + FIRE_N - 1) % FIRE_N]) * k * 0.5;
  }
  /** The smoke's sources: eight places round the edge, with how much each gives off (x, y, z, strength). Shared with the renderer. */
  smokeSources(): number[] {
    const o: number[] = [], L = this.land;
    for (let k = 0; k < SMOKE_N; k++) {
      const th = ((k + 0.5) / SMOKE_N) * Math.PI * 2, r = this.fireAt(th) * 0.92, x = this.fireC[0] + Math.cos(th) * r, z = this.fireC[1] + Math.sin(th) * r;
      o.push(x, L.h(x, z), z, this.edgeHeat(th));
    }
    return o;
  }
  /** The smoke's density at a point, 0 and up (the same sum the renderer marches through). */
  smokeAt(x: number, y: number, z: number, src = this.smokeSources()) {
    const w = this.smokeDir; let s = 0;
    for (let k = 0; k < SMOKE_N; k++) {
      const sx = src[k * 4], sy = src[k * 4 + 1], sz = src[k * 4 + 2], I = src[k * 4 + 3];
      const dx = x - sx, dz = z - sz, d = dx * w[0] + dz * w[1]; if (d < -60) continue;
      const dd = Math.max(d, 0), ex = dx - w[0] * d, ez = dz - w[1] * d, e2 = ex * ex + ez * ez;
      const R = 40 + 0.28 * dd, yc = sy + 12 + 150 * (1 - Math.exp(-dd / 350)), Rv = 30 + 0.24 * dd;
      const g = Math.exp(-e2 / (R * R) - ((y - yc) * (y - yc)) / (Rv * Rv)) * Math.exp(-dd / 1100) * sstep(-60, 10, d);
      s += I * g;
    }
    return s;
  }
  /** How much smoke lies between the camera and a point on the ground (optical depth). */
  smokeBetween(a: V3, b: V3, src = this.smokeSources()) {
    let tau = 0; const n = 14, dx = (b[0] - a[0]) / n, dy = (b[1] - a[1]) / n, dz = (b[2] - a[2]) / n, ds = Math.hypot(dx, dy, dz);
    for (let i = 0; i < n; i++) { const k = i + 0.5; tau += this.smokeAt(a[0] + dx * k, a[1] + dy * k, a[2] + dz * k, src) * ds * 0.013; }
    return tau;
  }

  // ------------------------------------------------------------------ the flight
  /** Where the parachute opens for a lean of the tube: straight up its line, and a little into the wind (an unguided rocket weathercocks). */
  apexFor(lean: V2): V3 { const [x, z] = this.sc.launch, w = norm2(this.sc.wind.d0), c = this.sc.climb; return [x + c * lean[0] - 30 * w[0], this.land.h(x, z) + c, z + c * lean[1] - 30 * w[1]]; }
  /** The drift that follows from an opening point, ignoring the swing: points every `dt` seconds with their height above the ground (for the phone's dotted line, and the bot). */
  drift(a: V3, dt = 2, tl0 = this.sc.climbTime): [number, number, number][] {
    const o: [number, number, number][] = []; let x = a[0], y = a[1], z = a[2], tl = tl0;
    for (let i = 0; i < 400; i++) {
      const g = this.land.h(x, z), agl = y - g; o.push([x, z, agl]); if (agl <= 0.5) break;
      const w = this.windDir(tl), s = this.windSpeed(agl, tl); x += w[0] * s * dt; z += w[1] * s * dt; y -= this.sc.sink * dt; tl += dt;
    }
    return o;
  }
  /** The tube's lean from the keys or a target (rad a second). */
  steerLean(ix: number, iz: number, dt: number) {
    const m = Math.tan(this.sc.maxLean), sp = 0.32;
    let lx = this.lean[0] + ix * sp * dt, lz = this.lean[1] + iz * sp * dt; const l = Math.hypot(lx, lz); if (l > m) { lx *= m / l; lz *= m / l; }
    this.lean = [lx, lz];
  }
  setLean(l: V2) { const m = Math.tan(this.sc.maxLean), n = Math.hypot(l[0], l[1]); this.lean = n > m ? [(l[0] * m) / n, (l[1] * m) / n] : [l[0], l[1]]; }
  launch() { if (this.phase !== 'aim') return false; this.phase = 'climb'; this.tl = 0; this.apex = this.apexFor(this.lean); return true; }
  /** Where the rocket is on its way up, 0..1 of the climb. */
  climbAt(k: number): V3 { const [x, z] = this.sc.launch, g = this.land.h(x, z) + 1.4, e = 1 - (1 - k) ** 2.2; return [x + (this.apex[0] - x) * e, g + (this.apex[1] - g) * e, z + (this.apex[2] - z) * e]; }
  /** Steer where the camera looks (tan off straight down, a second). */
  steerAim(ix: number, iz: number, dt: number) {
    const m = Math.tan(this.sc.maxTilt), acc = 9, top = 0.75;
    const tv: V2 = [ix * top, iz * top];
    for (let k = 0; k < 2; k++) this.aimV[k] += clamp(tv[k] - this.aimV[k], -acc * dt, acc * dt);
    let ax = this.aim[0] + this.aimV[0] * dt, az = this.aim[1] + this.aimV[1] * dt; const l = Math.hypot(ax, az); if (l > m) { ax *= m / l; az *= m / l; this.aimV = [0, 0]; }
    this.aim = [ax, az];
  }
  /** Above the ground under the camera, m. */ agl() { return this.pos[1] - this.land.h(this.pos[0], this.pos[2]); }

  step(dt: number) {
    this.t += dt;
    if (this.phase === 'aim' || this.phase === 'down') { if (this.phase === 'down') this.landedAt += dt; return; }
    this.tl += dt; this.clock += dt;
    // the smoke follows the wind with a lag; the fire's head follows the smoke
    const wd = this.windDir(this.tl), k = 1 - Math.exp(-dt / 5); this.smokeDir = norm2([this.smokeDir[0] + (wd[0] - this.smokeDir[0]) * k, this.smokeDir[1] + (wd[1] - this.smokeDir[1]) * k]);
    this.stepFire(dt);
    if (this.wayOut) this.crewGo += dt;
    if (this.phase === 'climb') {
      const k2 = this.tl / this.sc.climbTime; this.pos = this.climbAt(Math.min(1, k2));
      if (k2 >= 1) { this.phase = 'chute'; this.vel = [0, -this.sc.sink * 2, 0]; this.swing = [0.12, -0.08]; this.swingV = [0, 0]; this.trail = []; }
      return;
    }
    // under the parachute: it drifts with the wind at its height, sinks, and swings
    const agl = this.agl(), s = this.windSpeed(agl, this.tl), want: V3 = [wd[0] * s, -this.sc.sink, wd[1] * s], kv = 1 - Math.exp(-dt / 1.4);
    for (let i = 0; i < 3; i++) this.vel[i] += (want[i] - this.vel[i]) * kv;
    for (let i = 0; i < 3; i++) this.pos[i] += this.vel[i] * dt;
    const w0 = (2 * Math.PI) / 2.6, gx = 0.55 * Math.sin(this.tl * 0.83) * Math.sin(this.tl * 0.31 + 1) + 0.35 * Math.sin(this.tl * 1.9), gz = 0.5 * Math.sin(this.tl * 0.71 + 2) * Math.sin(this.tl * 0.23) + 0.3 * Math.sin(this.tl * 2.3 + 1);
    const gust = this.gustK * (0.6 + 0.5 * Math.abs(Math.sin(this.tl * 0.19 + 0.41)));
    for (let i = 0; i < 2; i++) { const g = i ? gz : gx; this.swingV[i] += (-w0 * w0 * this.swing[i] - 2 * 0.07 * w0 * this.swingV[i] + g * gust) * dt; this.swing[i] += this.swingV[i] * dt; }
    if (this.trail.length === 0 || Math.hypot(this.pos[0] - this.trail[this.trail.length - 1][0], this.pos[2] - this.trail[this.trail.length - 1][1]) > 8) this.trail.push([this.pos[0], this.pos[2]]);
    if (this.agl() <= 0.6) { this.pos[1] = this.land.h(this.pos[0], this.pos[2]) + 0.6; this.phase = 'down'; this.landedAt = 0; }
  }

  // ------------------------------------------------------------------ the camera and the pictures
  /** The camera hanging under the parachute: it looks where it is aimed, tipped by the swing; the top of the picture is north. */
  cam(): Cam {
    const f = norm3([this.aim[0] + this.swing[0], -1, this.aim[1] + this.swing[1]]);
    let r = cross(f, [0, 0, -1]); const rl = Math.hypot(r[0], r[1], r[2]); r = rl > 1e-4 ? [r[0] / rl, r[1] / rl, r[2] / rl] : [1, 0, 0];
    // a little roll with the swing, as the camera turns on its lines
    const roll = 0.35 * (this.swing[0] * 0.6 - this.swing[1] * 0.4), u0 = cross(r, f), cr = Math.cos(roll), sr = Math.sin(roll);
    const r2: V3 = [r[0] * cr + u0[0] * sr, r[1] * cr + u0[1] * sr, r[2] * cr + u0[2] * sr], u2: V3 = [u0[0] * cr - r[0] * sr, u0[1] * cr - r[1] * sr, u0[2] * cr - r[2] * sr];
    return { p: [...this.pos] as V3, r: r2, u: u2, f, tan: Math.tan(((this.sc.fov / 2) * Math.PI) / 180) };
  }
  /** Where a point falls on the 320 × 180 screen through a camera, or null behind it. */
  project(c: Cam, p: V3): V2 | null {
    const v: V3 = [p[0] - c.p[0], p[1] - c.p[1], p[2] - c.p[2]], z = dot3(v, c.f); if (z < 1) return null;
    return [160 + (dot3(v, c.r) / (z * c.tan)) * 90, 90 - (dot3(v, c.u) / (z * c.tan)) * 90];
  }
  inFrame(c: Cam, p: V3, m = 0) { const s = this.project(c, p); return !!s && Math.abs(s[0] - 160) < FRAME_X - m && Math.abs(s[1] - 90) < FRAME_Y - m; }
  /** Where a screen point's ray meets the ground. */
  ground(c: Cam, sx: number, sy: number): V3 {
    const x = ((sx - 160) / 90) * c.tan, y = ((90 - sy) / 90) * c.tan, d = norm3([c.r[0] * x + c.u[0] * y + c.f[0], c.r[1] * x + c.u[1] * y + c.f[1], c.r[2] * x + c.u[2] * y + c.f[2]]);
    let t = 0, p: V3 = [...c.p] as V3; const L = this.land;
    for (let i = 0; i < 64; i++) { const g = L.h(p[0], p[2]), hh = p[1] - g; if (hh < 0.5) break; t += Math.max(hh * 0.6, 1); p = [c.p[0] + d[0] * t, c.p[1] + d[1] * t, c.p[2] + d[2] * t]; if (t > 6000) break; }
    return p;
  }
  /** The picture's corners on the ground (for the 2D view and the phone). */
  footprint(c = this.cam()): V2[] { return [[160 - FRAME_X, 90 - FRAME_Y], [160 + FRAME_X, 90 - FRAME_Y], [160 + FRAME_X, 90 + FRAME_Y], [160 - FRAME_X, 90 + FRAME_Y]].map(([x, y]) => { const g = this.ground(c, x, y); return [g[0], g[2]] as V2; }); }
  swingRate() { return Math.hypot(this.swingV[0], this.swingV[1]); }
  sharp() { return this.swingRate() < SHARP; }
  canShoot() { return this.phase === 'chute' && this.shotsLeft > 0 && this.t - this.lastShot >= this.sc.interval; }
  /** Whether a route is safe now, and why not. */
  routeState(r: Route, src = this.smokeSources()): { ok: boolean; why: string } {
    let fire = 1e9, smoke = 0;
    for (let i = 0; i + 1 < r.path.length; i++) {
      const [ax, az] = r.path[i], [bx, bz] = r.path[i + 1], n = Math.max(2, Math.ceil(Math.hypot(bx - ax, bz - az) / 25));
      for (let k = 0; k <= n; k++) { const x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n; fire = Math.min(fire, this.fireDist(x, z)); const g = this.land.h(x, z); smoke = Math.max(smoke, this.smokeAt(x, g + 2, z, src)); }
    }
    if (fire < 40) return { ok: false, why: 'fire across it' };
    if (smoke > 0.28) return { ok: false, why: 'smoke over it' };
    return { ok: true, why: 'clear' };
  }
  /** Take a picture: what it shows, and what it adds to the map. */
  shoot(): Photo | null {
    if (!this.canShoot()) return null;
    this.lastShot = this.t; this.shotsLeft--;
    const c = this.cam(), src = this.smokeSources(), agl = this.agl(), blur = !this.sharp(), news: string[] = [];
    let edge = 0, hidden = 0, fireIn = 0, smokeIn = 0; const newly: number[] = [];
    for (let i = 0; i < EDGE_N; i++) {
      const [x, z] = this.edgePoint(i), p: V3 = [x, this.land.h(x, z) + 1, z]; if (!this.inFrame(c, p, 3)) continue;
      fireIn++;
      if (this.smokeBetween(c.p, p, src) > 0.85) { hidden++; continue; }
      if (!blur && !this.mapped[i]) { this.mapped[i] = 1; edge++; newly.push(i); }
    }
    // how smoky the picture is overall, for the thumbnail
    for (const [sx, sy] of [[160, 90], [110, 60], [210, 60], [110, 120], [210, 120]]) { const g = this.ground(c, sx, sy); smokeIn += Math.min(1, this.smokeBetween(c.p, g, src) / 1.2) / 5; }
    let crew: 0 | 1 | 2 = 0; const kp: V3 = [this.crewPos[0], this.land.h(this.crewPos[0], this.crewPos[1]) + 1.5, this.crewPos[1]];
    if (this.inFrame(c, kp, 4) && this.smokeBetween(c.p, kp, src) < CREW_TAU) { crew = agl < this.sc.people && !blur ? 2 : 1; if (crew === 2 && !this.crewFound) { this.crewFound = true; news.push('CREW FOUND'); } else if (crew === 1) news.push(blur ? 'BLURRED: THE CREW?' : 'TOO HIGH TO MAKE OUT PEOPLE'); }
    let route: Photo['route'];
    for (const r of this.sc.routes) {
      const cp: V3 = [r.check[0], this.land.h(r.check[0], r.check[1]) + 1, r.check[1]];
      if (!this.inFrame(c, cp, 4) || blur || agl > this.sc.seeRoute || this.smokeBetween(c.p, cp, src) > 1.6) continue;
      const st = this.routeState(r, src); this.routeSeen[r.id] = { ok: st.ok, t: this.tl, why: st.why }; route = { id: r.id, ok: st.ok, why: st.why };
      news.push(`${r.name}: ${st.ok ? 'CLEAR' : st.why.toUpperCase()}`); break;
    }
    if (!this.wayOut && this.crewFound) { const ok = this.sc.routes.find((r) => { const q = this.routeSeen[r.id]; return q?.ok && this.tl - q.t < 30; }); if (ok) { this.wayOut = { id: ok.id, t: this.tl }; news.push('WAY OUT SENT TO THE CREW'); } }
    if (edge) news.unshift(`EDGE +${edge}`);
    // why a picture did or did not add to the map, in plain words (said after the picture, never before it)
    if (blur) news.unshift('BLURRED: SHOOT AT THE END OF A SWING');
    else if (!edge && hidden && fireIn) news.push('UNDER SMOKE: TRY FROM UPWIND');
    else if (!edge && !route && !crew && fireIn) news.push('ALREADY MAPPED');
    else if (!fireIn && !route && !crew) news.push('NO EDGE IN THE PICTURE');
    const g = this.ground(c, 160, 90), ph: Photo = { t: this.tl, h: agl, at: [g[0], g[2]], quad: this.footprint(c), edge, hidden, blur, crew, route, news, fire: fireIn, smoke: smokeIn, newly };
    this.photos.push(ph);
    return ph;
  }
  mappedShare() { let n = 0; for (let i = 0; i < EDGE_N; i++) n += this.mapped[i]; return n / EDGE_N; }
  /** The crew's vehicle once the way out is sent: driven along the route. */
  crewAt(): V2 {
    if (!this.wayOut) return this.crewPos;
    const r = this.sc.routes.find((q) => q.id === this.wayOut!.id)!; let d = Math.min(this.crewGo, 60) * 5;
    for (let i = 0; i + 1 < r.path.length; i++) { const [ax, az] = r.path[i], [bx, bz] = r.path[i + 1], l = Math.hypot(bx - ax, bz - az); if (d <= l) return [ax + ((bx - ax) * d) / l, az + ((bz - az) * d) / l]; d -= l; }
    return r.path[r.path.length - 1];
  }
  /** The result: stars from the edge mapped and the way out; an egg for pictures to spare. */
  result() {
    const e = this.mappedShare(), way = !!this.wayOut, S = this.sc.stars, spare = this.shotsLeft;
    const stars = e >= S.edge3 && way ? 3 : (e >= S.edge2 && way) || e >= S.edge3 ? 2 : e >= S.edge1 || way ? 1 : 0;
    return { stars, edge: e, way, spare, egg: stars === 3 && spare >= S.spare };
  }

  // ------------------------------------------------------------------ the bot
  /** The bot's lean: try leans over the whole range and keep the one whose drift passes closest over the fire's edge while there is height to map it. */
  botLean(): V2 {
    const m = Math.tan(this.sc.maxLean); let best: V2 = [0, 0], bs = -1e9;
    for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) {
      const l: V2 = [(i / 6) * m, (j / 6) * m]; if (Math.hypot(l[0], l[1]) > m * 1.001) continue;
      const path = this.drift(this.apexFor(l), 2); let s = 0;
      for (const [x, z, agl] of path) {
        const d = this.fireDist(x, z), kd = Math.hypot(x - this.crewPos[0], z - this.crewPos[1]);
        if (agl > 250) s += Math.exp(-((d - 40) ** 2) / (2 * 220 ** 2));           // high up, near the edge: much of it in one frame
        if (agl < this.sc.people && agl > 60) s += 1.6 * Math.exp(-(kd ** 2) / (2 * 200 ** 2)); // lower down, near the crew
      }
      if (s > bs) { bs = s; best = l; }
    }
    return best;
  }
  /** The aim at which a ground point sits in the middle of the picture, and whether the camera can look that far. */
  aimAt(x: number, y: number, z: number): V2 { const h = Math.max(this.pos[1] - y, 1); return [(x - this.pos[0]) / h, (z - this.pos[2]) / h]; }
  /** The bot's target for the camera, and whether a picture now would add anything. */
  botPlan(): { aim: V2; shoot: boolean } {
    const src = this.smokeSources(), agl = this.agl(), m = Math.tan(this.sc.maxTilt) * 0.97, L = this.land, cands: { p: V3; w: number; kind: number }[] = [];
    const reach = (p: V3) => { const a = this.aimAt(p[0], p[1], p[2]); return Math.hypot(a[0], a[1]) <= m; };
    if (!this.crewFound && agl < this.sc.people - 15) { const k = this.crewPos; cands.push({ p: [k[0], L.h(k[0], k[1]) + 1.5, k[1]], w: 30, kind: 1 }); }
    if (!this.wayOut && agl < this.sc.seeRoute - 15) for (const r of this.sc.routes) { const s = this.routeSeen[r.id]; if (s && !s.ok && this.tl - s.t < 25) continue; if (s?.ok && this.tl - s.t < 15) continue; if (!this.routeState(r, src).ok) continue; cands.push({ p: [r.check[0], L.h(r.check[0], r.check[1]) + 1, r.check[1]], w: this.crewFound ? 28 : 8, kind: 2 }); }
    const vis: V3[] = [];
    for (let i = 0; i < EDGE_N; i++) { if (this.mapped[i]) continue; const [x, z] = this.edgePoint(i), p: V3 = [x, L.h(x, z) + 1, z]; if (!reach(p) && Math.hypot(...this.aimAt(...p)) > m * 1.6) continue; if (this.smokeBetween(this.pos, p, src) > 0.8) continue; vis.push(p); }
    // a frame aimed at each unmapped visible point: how many of them it would hold
    const c0 = this.cam(); let best: { aim: V2; score: number } | null = null;
    const trial = (aim: V2) => { const save = this.aim, sw = this.swing; this.aim = aim; this.swing = [0, 0]; const c = this.cam(); this.aim = save; this.swing = sw; return c; };
    for (const p of vis) { const a = this.aimAt(p[0], p[1], p[2]), l = Math.hypot(a[0], a[1]); const aim: V2 = l > m ? [(a[0] * m) / l, (a[1] * m) / l] : a; const c = trial(aim); let n = 0; for (const q of vis) if (this.inFrame(c, q, 14)) n++; const sc = n - 0.8 * Math.hypot(aim[0] - this.aim[0], aim[1] - this.aim[1]); if (!best || sc > best.score) best = { aim, score: sc }; }
    for (const cd of cands) { if (!reach(cd.p)) continue; const aim = this.aimAt(cd.p[0], cd.p[1], cd.p[2]); const sc = cd.w - 0.8 * Math.hypot(aim[0] - this.aim[0], aim[1] - this.aim[1]); if (!best || sc > best.score) best = { aim, score: sc }; }
    if (!best) return { aim: [this.aim[0] * 0.95, this.aim[1] * 0.95], shoot: false };
    // a picture now: only when it is steady and the frame holds something new
    let gain = 0; for (const q of vis) if (this.inFrame(c0, q, 8)) gain++;
    for (const cd of cands) if (this.inFrame(c0, cd.p, 10)) gain += 3;
    const settled = Math.hypot(best.aim[0] - this.aim[0], best.aim[1] - this.aim[1]) < 0.06 || gain >= 3;
    return { aim: best.aim, shoot: gain > 0 && settled && this.sharp() };
  }
}
