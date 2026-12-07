// The rules of the `grain` mechanic (spec §10.29), with no Phaser in them, so `node` runs them: scenes/Grain.ts plays them
// in every tier, and its bot and its hints plan with them.
//
// Act one, a small solid motor (`SolidModel`). The grain is a cylinder of propellant cast round a mandrel, which leaves a
// core down its middle. The burning surface moves back at right angles to itself at r = a·Pⁿ (Vieille's law). So the
// cross-section is a distance field: every point of propellant burns when the web burnt, w, reaches its distance to the
// core; the burning perimeter at w is the length of that contour inside the case, taken here as dA/dw from a histogram
// of the field (`Geo`). The same field paints the cut-away, so the picture and the curve cannot disagree. The chamber
// settles where the gas made equals the gas through the throat: ρ·r·Ab = P·At / c*, so P = (ρ·a·c*·Kn)^(1/(1−n)) with
// Kn = Ab / At, and the thrust is F = Cf·(P − Pamb)·At. The ends of the grain are inhibited (they do not burn). A void
// left by a poor cast is extra burning surface when the flame front reaches it: a spike in the pressure, and past the
// case's burst pressure the case splits. Casting (`Cast`) is abstract: bubbles leave the mix under vacuum, the mix
// thickens in the pot, and what is poured too soon, too fast or too late keeps its bubbles.
//
// Act two, a hybrid booster (`HybridModel`): liquid oxidiser from a tank that blows down, through an injector into the
// ports of a solid fuel grain. The fuel regresses at r = a·Gⁿ with G the oxidiser mass flux in the port, so as a port opens
// the flux falls; the mixture ratio drifts through the burn, and c* peaks at a best ratio. The burn ends when the
// oxidiser is gone, when the tank can no longer push it through the injector, or when the web burns through (a failure).
// What that impulse would do for the rocket is worked out by flying it straight up in one dimension (`mach`).
//
// Every number is the game's own (the level's `after` says so): nothing here is a recipe, and no chemical is named.

export const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
export type CoreId = 'tube' | 'star' | 'slots' | 'rod';
export const CORE_NAME: Record<CoreId, string> = { tube: 'TUBE', star: 'STAR', slots: 'SLOTS', rod: 'ROD AND TUBE' };
/** A design: indexes into the spec's lists. */
export interface Design { core: number; bore: number; points: number; depth: number; length: number; throat: number }
/** A void in the cast grain: where it is in the cross-section (m), how big it is drawn (m), and its surface as a share of the burning surface. */
export interface Void { x: number; y: number; r: number; share: number }
export interface Band { t0: number; t1: number; lo: number; hi: number; end: number }
export interface SolidSpec {
  rc: number;                    // the grain's outer radius, m
  cores: CoreId[]; bore: number[]; points: number[]; depth: number[]; length: number[]; throat: number[];   // what the player may choose: bore and throat diameters and lengths in m, depths as shares of the web
  slot: number;                  // a slot's half width, m
  rho: number; cstar: number; cf: number; n: number; a: number; aGuess: number; aBand: [number, number];   // kg/m³, m/s, –, –, the burn-rate coefficient (m/s per Paⁿ), what is guessed before a firing, and how wide the guess is
  pAmb: number; pLimit: number; pBurst: number;   // Pa
  band: Band; impulse: number;   // the envelope: thrust (N) between lo and hi from t0 to t1 s, never over hi, over by `end`; and the least total impulse, N·s
  weeks: { parcel: number; cycle: number; budget: number; s3: number; s2: number };
  start: Design;
}
export interface Trace { dt: number; F: number[]; P: number[]; W: number[]; tb: number; impulse: number; peak: number; burst: number; wMax: number }
export interface Verdict { ok: boolean; burst: boolean; peakOk: boolean; hiOk: boolean; loOk: boolean; endOk: boolean; impOk: boolean; fMax: number; fMin: number; margin: number; why: string }

// ------------------------------------------------------------------ the cross-section
/** How far a point of the cross-section is from the core's wall (m): negative inside the core, positive in the propellant. Exact, so the burn-back is. */
export function coreSDF(kind: CoreId, rb: number, n: number, ro: number, hw: number, x: number, y: number): number {
  const r = Math.hypot(x, y);
  if (kind === 'tube') return r - rb;
  if (kind === 'rod') return r < ro ? ro - r : r - rb;          // a rod of propellant (radius ro) inside a tube's bore: the gap between them is the port
  const s = Math.PI / n; let a = Math.atan2(y, x); a = Math.abs(((a % (2 * s)) + 2 * s) % (2 * s) - s);   // folded into half a sector: 0 at a valley, s at a point's axis
  const px = r * Math.cos(s - a), py = r * Math.sin(s - a);     // the point's axis along +x, py >= 0
  const dc = r - rb;
  if (kind === 'slots') {                                         // the bore and n round-ended slots out to ro
    const t = clamp(px, 0, ro - hw), ds = Math.hypot(px - t, py) - hw;
    return Math.min(dc, ds);
  }
  // star: the bore and a star polygon, its tips at ro and its valleys on the bore
  const vx = rb * Math.cos(s), vy = rb * Math.sin(s), ex = vx - ro, ey = vy, wx = px - ro, wy = py;
  const h = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1), d = Math.hypot(wx - ex * h, wy - ey * h);
  const inside = ex * wy - ey * wx > 0;                           // on the centre's side of the edge from tip to valley
  return Math.min(dc, inside ? -d : d);
}
/** A design's cross-section: its field, and the burning perimeter and port area against the web burnt. */
export interface Geo { G: number; cell: number; field: Float32Array; h: number; perim: Float32Array; wMax: number; area: number; rb: number; ro: number; n: number; kind: CoreId }

// ------------------------------------------------------------------ act one
export class SolidModel {
  sp: SolidSpec; d: Design; aKnown = false; weeks = 0; fires = 0;
  private cache = new Map<string, Geo>();
  constructor(sp: SolidSpec) { this.sp = sp; this.d = { ...sp.start }; this.weeks = sp.weeks.parcel; }
  /** The burn rate the predictions use: the guess until a firing has measured it. */
  aEst() { return this.aKnown ? this.sp.a : this.sp.aGuess; }
  kind(d = this.d) { return this.sp.cores[d.core]; }
  rb(d = this.d) { return this.sp.bore[d.bore] / 2; }
  /** How far the points, slots or rod reach (m): a star's tips and a slot's ends from the centre; a rod's radius. */
  ro(d = this.d) { const sp = this.sp, rb = this.rb(d), k = sp.depth[d.depth]; return this.kind(d) === 'rod' ? (0.3 + 0.5 * k) * rb : rb + k * (sp.rc - rb); }
  at(d = this.d) { const t = this.sp.throat[d.throat]; return (Math.PI * t * t) / 4; }
  /** The cross-section's field and its perimeter table, on a grid G cells across (kept per shape). */
  geo(d = this.d, G = 192): Geo {
    const sp = this.sp, kind = this.kind(d), rb = this.rb(d), ro = this.ro(d), n = sp.points[d.points];
    const key = `${kind}|${rb}|${kind === 'tube' ? 0 : ro}|${kind === 'tube' || kind === 'rod' ? 0 : n}|${G}`, hit = this.cache.get(key); if (hit) return hit;
    const cell = (2 * sp.rc) / G, field = new Float32Array(G * G), h = cell, nb = Math.ceil(sp.rc / h) + 3, cnt = new Float32Array(nb); let area = 0, wMax = 0;
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
      const x = (i + 0.5) * cell - sp.rc, y = (j + 0.5) * cell - sp.rc;
      if (x * x + y * y > sp.rc * sp.rc) { field[j * G + i] = 1e9; continue; }                      // the case: never burns
      const dd = coreSDF(kind, rb, n, ro, sp.slot, x, y); field[j * G + i] = dd;
      if (dd >= 0) { cnt[Math.min(nb - 1, Math.floor(dd / h))]++; area += cell * cell; if (dd > wMax) wMax = dd; }
    }
    // the perimeter at each bin: the propellant between two contours over their spacing, smoothed a little
    const raw = new Float32Array(nb), perim = new Float32Array(nb); for (let b = 0; b < nb; b++) raw[b] = (cnt[b] * cell * cell) / h;
    for (let b = 0; b < nb; b++) perim[b] = b === 0 ? raw[0] : (raw[Math.max(0, b - 1)] + 2 * raw[b] + raw[Math.min(nb - 1, b + 1)]) / 4;
    const g: Geo = { G, cell, field, h, perim, wMax, area, rb, ro, n, kind };
    if (this.cache.size > 900) this.cache.clear(); this.cache.set(key, g); return g;
  }
  /** The burning perimeter (m) with web w burnt. */
  perim(g: Geo, w: number) { const u = w / g.h - 0.5, b = Math.floor(u), f = u - b, p = g.perim, n = p.length; if (b < 0) return p[0]; if (b >= n - 1) return 0; return p[b] * (1 - f) + p[b + 1] * f; }
  /** The distance to the core at a point of the cross-section (m). */
  fieldAt(g: Geo, x: number, y: number) { const i = clamp(Math.floor((x + this.sp.rc) / g.cell), 0, g.G - 1), j = clamp(Math.floor((y + this.sp.rc) / g.cell), 0, g.G - 1); return g.field[j * g.G + i]; }
  /** The propellant's mass, kg. */
  mass(d = this.d) { return this.sp.rho * this.geo(d, 96).area * this.sp.length[d.length]; }
  /** Fire a design: thrust (N), pressure (Pa) and web burnt (m) every `dt` seconds. */
  fire(d: Design, voids: Void[], a: number, G = 192): Trace {
    const sp = this.sp, g = this.geo(d, G), L = sp.length[d.length], At = this.at(d), dt = 0.005, ex = 1 / (1 - sp.n);
    const vd = voids.map((v) => ({ d: this.fieldAt(g, v.x, v.y), r: v.r, s: v.share }));
    const F: number[] = [], P: number[] = [], W: number[] = []; let w = 0, t = 0, I = 0, peak = 0, burst = -1, tb = 0;
    while (t < 9) {
      let extra = 0; for (const v of vd) extra += v.s * Math.max(0, 1 - Math.abs((w - v.d) / v.r));
      const Ab = this.perim(g, w) * L * (1 + extra);
      let p = Math.max(sp.pAmb, (sp.rho * a * sp.cstar * (Ab / At)) ** ex);
      p = sp.pAmb + (p - sp.pAmb) * Math.min(1, t / 0.06);                                         // the igniter's moment
      if (p > sp.pBurst) { burst = t; peak = p; F.push(sp.cf * (p - sp.pAmb) * At); P.push(p); W.push(w); tb = t; break; }
      const f = sp.cf * (p - sp.pAmb) * At; F.push(f); P.push(p); W.push(w); I += f * dt; if (p > peak) peak = p;
      if (f > 0.05 * sp.band.lo) tb = t;
      w += a * p ** sp.n * dt; t += dt;
      if (w > g.wMax + g.h) break;
    }
    F.push(0); P.push(sp.pAmb); W.push(w);
    return { dt, F, P, W, tb, impulse: I, peak, burst, wMax: g.wMax };
  }
  /** Does a trace meet the envelope? `margin`: the least of its clearances, as shares (negative when it fails). */
  judge(tr: Trace): Verdict {
    const sp = this.sp, b = sp.band; let fMax = 0, fMin = 1e9, late = 0;
    tr.F.forEach((f, k) => { const t = k * tr.dt; if (f > fMax) fMax = f; if (t >= b.t0 && t <= b.t1 && f < fMin) fMin = f; if (t >= b.end && f > late) late = f; });
    if (tr.F.length * tr.dt < b.t1) fMin = 0;
    const burst = tr.burst >= 0, peakOk = tr.peak <= sp.pLimit, hiOk = fMax <= b.hi, loOk = fMin >= b.lo, endOk = late < 0.1 * b.lo, impOk = tr.impulse >= sp.impulse;
    const margin = burst ? -1 : Math.min((sp.pLimit - tr.peak) / sp.pLimit, (b.hi - fMax) / b.hi, (fMin - b.lo) / b.lo, (tr.impulse - sp.impulse) / sp.impulse, endOk ? (b.end - tr.tb) / b.end : -0.01);
    const why = burst ? 'the case split' : !peakOk ? 'over the case’s pressure limit' : !hiOk ? 'thrust over the band' : !loOk ? 'thrust under the band' : !endOk ? 'still burning after the band ends' : !impOk ? 'too little total impulse' : '';
    return { ok: !burst && peakOk && hiOk && loOk && endOk && impOk, burst, peakOk, hiOk, loOk, endOk, impOk, fMax, fMin, margin, why };
  }
  /** What the model expects of a design now (no voids, the burn rate as far as it is known). */
  predict(d = this.d, a = this.aEst()) { return this.fire(d, [], a, 96); }
  /** How the thrust changes over the burn: the perimeter at three quarters of the web over the perimeter at the start. */
  shape(d = this.d): 'progressive' | 'neutral' | 'regressive' { const g = this.geo(d, 96), k = this.perim(g, g.wMax * 0.6) / Math.max(1e-9, this.perim(g, g.wMax * 0.08)); return k > 1.18 ? 'progressive' : k < 0.85 ? 'regressive' : 'neutral'; }
  /** Stars for a pass in a given week. */
  stars(weeks = this.weeks) { const w = this.sp.weeks; return weeks <= w.s3 ? 3 : weeks <= w.s2 ? 2 : 1; }
  /** The design that clears the envelope by most at burn rate `a` (the bot's, and the last hint's). */
  plan(a = this.aEst()): { d: Design; margin: number } {
    const sp = this.sp; let best: Design = { ...sp.start }, bm = -1e9;
    for (let core = 0; core < sp.cores.length; core++) {
      const k = sp.cores[core], np = k === 'tube' || k === 'rod' ? 1 : sp.points.length, nd = k === 'tube' ? 1 : sp.depth.length;
      for (let bore = 0; bore < sp.bore.length; bore++) for (let points = 0; points < np; points++) for (let depth = 0; depth < nd; depth++) {
        const d0: Design = { core, bore, points, depth, length: 0, throat: 0 }; if (!this.fits(d0)) continue;
        for (let length = 0; length < sp.length.length; length++) for (let throat = 0; throat < sp.throat.length; throat++) {
          const d = { ...d0, length, throat }, m = this.judge(this.fire(d, [], a, 96)).margin; if (m > bm) { bm = m; best = d; }
        }
      }
    }
    return { d: best, margin: bm };
  }
  /** A core must leave some web: its points or slots stop short of the case, and a rod is thinner than its tube. */
  fits(d: Design) { const k = this.kind(d); return k === 'tube' || k === 'rod' || this.ro(d) <= this.sp.rc - 0.002; }
}

// ------------------------------------------------------------------ casting
/** What the casting step is made of (seconds are the player's, not a process's). */
export interface CastSpec { degas: number; pot: number; thick: number; pour: number; up: number; down: number; ok: number; kGas: number; kFast: number; kThick: number; clean: number }
export const CAST: CastSpec = { degas: 1.8, pot: 17, thick: 0.78, pour: 2.2, up: 1.0, down: 1.8, ok: 0.55, kGas: 0.8, kFast: 2.2, kThick: 1.4, clean: 0.03 };
/** The mix under vacuum, then poured round the mandrel. `gas` 1..0 the bubbles still in it; `pot` 0..1 its pot life gone; `rate` 0..1 how fast it pours; `poured` 0..1; `trapped`: the voids kept, as a share of the burning surface. */
export class Cast {
  c: CastSpec; gas = 1; pot = 0; rate = 0; poured = 0; trapped = 0; t = 0; fast = 0; soon = 0; thick = 0;
  constructor(c: CastSpec = CAST) { this.c = c; }
  get done() { return this.poured >= 1; }
  get set() { return this.pot >= 1 && this.poured < 1; }
  step(dt: number, pour: boolean) {
    const c = this.c; if (this.done || this.set) return;
    this.t += dt; this.gas *= Math.exp(-dt / c.degas); this.pot = Math.min(1, this.pot + dt / c.pot);
    this.rate = clamp(this.rate + (pour ? c.up : -c.down) * dt, 0, 1);
    const dp = Math.min(1 - this.poured, (this.rate * dt) / c.pour); if (dp <= 0) return;
    const th = clamp((this.pot - c.thick) / (1 - c.thick), 0, 1), fa = Math.max(0, this.rate - c.ok);
    this.soon += dp * this.gas * c.kGas; this.fast += dp * fa * c.kFast; this.thick += dp * th * c.kThick;
    this.trapped = this.soon + this.fast + this.thick; this.poured += dp;
  }
  /** What went wrong most, for the read-out. */
  fault() { const m = Math.max(this.soon, this.fast, this.thick); return this.trapped < this.c.clean ? '' : m === this.soon ? 'poured too soon: bubbles were still rising' : m === this.fast ? 'poured too fast: it folded air in' : 'poured too late: it was too thick to flow round the mandrel'; }
}
/** A small seeded generator, so a cast's voids are the same in every tier and for the bot. */
export function rnd(seed: number) { return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** The voids a cast leaves in a grain: up to eight, placed in the propellant. */
export function makeVoids(m: SolidModel, d: Design, trapped: number, seed: number, clean = CAST.clean): Void[] {
  if (trapped < clean) return [];
  const g = m.geo(d), r = rnd(seed * 7919 + 13), n = clamp(Math.ceil(trapped / 0.14), 1, 8), out: Void[] = [], rc = m.sp.rc; let left = trapped;
  for (let k = 0; k < n; k++) {
    const share = k === n - 1 ? left : k === 0 && n > 1 ? trapped * 0.55 : (left / (n - k)) * (0.6 + 0.8 * r()); left = Math.max(0.01, left - share);   // one big void and its smaller neighbours
    for (let tries = 0; tries < 60; tries++) {
      const a = r() * 2 * Math.PI, q = Math.sqrt(r()) * (rc - 0.003), x = Math.cos(a) * q, y = Math.sin(a) * q, dd = m.fieldAt(g, x, y);
      if (dd > 0.0025 && dd < 1e8) { out.push({ x, y, r: 0.0012 + 0.006 * Math.sqrt(share), share }); break; }
    }
  }
  return out;
}

// ------------------------------------------------------------------ act two
export interface HDesign { ports: number; port: number; length: number; inj: number; ox: number }
export interface HybridSpec {
  rg: number;                    // the fuel grain's outer radius, m
  ports: number[]; port: number[]; length: number[]; inj: number[]; ox: number[];   // ports (1, 3, 4 or 7), their starting diameter (m), the grain's length (m), the injector's flow area Cd·A (m²), the oxidiser loaded (kg)
  rhoF: number; rhoOx: number; a: number; aGuess: number; aBand: [number, number]; n: number;   // kg/m³; r = a·Gⁿ in m/s with G in kg/m²s
  p0: number; blow: number;      // the tank's pressure full (Pa), and the share of it lost by the time it is empty
  cstar: number; of: number; lean: number; rich: number; cf: number; throat: number;   // c* at the best mixture ratio (m/s), that ratio, how fast c* falls on either side, the thrust coefficient, the throat's diameter (m)
  pLimit: number; dpMin: number; wMin: number;   // the chamber's limit (Pa); the least injector pressure drop, as a share of the chamber's pressure; the least web (m)
  mass: { launch: number; dart: number; fixed: number; tank: number; case: number };   // kg: the launch mass allowed, the dart, the fittings, tank per kg of oxidiser, case per metre of grain
  flight: { cd: number; d: number; mach: number };   // the drag coefficient and diameter (m) of the rocket flown straight up, and the Mach number wanted when the booster is spent
  stars: { sliver3: number; ox3: number; fires3: number; fires2: number };
  speed: number;                 // how many times faster than life a firing is shown
  start: HDesign;
}
export interface HTrace { dt: number; F: number[]; P: number[]; OF: number[]; R: number[]; end: 'dry' | 'starved' | 'through'; tb: number; impulse: number; peak: number; mach: number; sliver: number; oxLeft: number; fuel0: number; launch: number; r1: number }
export interface HVerdict { ok: boolean; machOk: boolean; peakOk: boolean; through: boolean; q3: boolean; why: string; margin: number }

export class HybridModel {
  sp: HybridSpec; d: HDesign; aKnown = false; fires = 0;
  constructor(sp: HybridSpec) { this.sp = sp; this.d = { ...sp.start }; }
  aEst() { return this.aKnown ? this.sp.a : this.sp.aGuess; }
  /** Where the ports are in the cross-section (m): one in the middle; three or four on a ring; seven as one and six. */
  centres(n: number): [number, number][] {
    const rg = this.sp.rg; if (n <= 1) return [[0, 0]];
    const ring = n === 7 ? 6 : n, rho = n === 7 ? (2 * rg) / 3 : rg / (1 + Math.sin(Math.PI / ring)), out: [number, number][] = n === 7 ? [[0, 0]] : [];
    for (let k = 0; k < ring; k++) { const a = (k * 2 * Math.PI) / ring + Math.PI / 2; out.push([rho * Math.cos(a), rho * Math.sin(a)]); }
    return out;
  }
  /** The radius at which a port meets the case or its neighbour (m). */
  rEnd(n: number) { const rg = this.sp.rg; return n <= 1 ? rg : n === 7 ? rg / 3 : rg - rg / (1 + Math.sin(Math.PI / n)); }
  fuel(d = this.d) { const sp = this.sp, n = sp.ports[d.ports], r0 = sp.port[d.port] / 2; return sp.rhoF * Math.PI * (sp.rg * sp.rg - n * r0 * r0) * sp.length[d.length]; }
  /** The launch mass a design makes, kg. */
  launch(d = this.d) { const m = this.sp.mass; return m.dart + m.fixed + m.tank * this.sp.ox[d.ox] + m.case * this.sp.length[d.length] + this.fuel(d) + this.sp.ox[d.ox]; }
  /** A design can be built: its ports leave a web, and it is within the launch mass. */
  fits(d = this.d) { const sp = this.sp; return this.rEnd(sp.ports[d.ports]) - sp.port[d.port] / 2 >= sp.wMin + 0.004; }
  light(d = this.d) { return this.launch(d) <= this.sp.mass.launch + 1e-9; }
  cstarAt(of: number) { const sp = this.sp, x = (of - sp.of) / sp.of; return sp.cstar * Math.max(0.55, 1 - (x < 0 ? sp.rich : sp.lean) * x * x); }
  /** Fire a design on the stand, and fly its impulse on the rocket. */
  fire(d: HDesign, a: number): HTrace {
    const sp = this.sp, n = sp.ports[d.ports], L = sp.length[d.length], cda = sp.inj[d.inj], m0 = sp.ox[d.ox], At = (Math.PI * sp.throat * sp.throat) / 4, dt = 0.02;
    const rEnd = this.rEnd(n) - sp.wMin, fuel0 = this.fuel(d), launch = this.launch(d), area = (Math.PI * sp.flight.d * sp.flight.d) / 4;
    const F: number[] = [], P: number[] = [], OF: number[] = [], R: number[] = [];
    let r = sp.port[d.port] / 2, mox = m0, pc = 1e5, t = 0, I = 0, peak = 0, burnt = 0, end: HTrace['end'] = 'dry', v = 0, h = 0, m = launch;
    while (t < 90) {
      const pt = sp.p0 * (1 - sp.blow * (1 - mox / m0)); let mo = 0, mf = 0, of = 0;
      for (let k = 0; k < 4; k++) {                                // the chamber's pressure and the flow through the injector settle each other
        mo = cda * Math.sqrt(2 * sp.rhoOx * Math.max(pt - pc, 0));
        const G = mo / (n * Math.PI * r * r); mf = sp.rhoF * n * 2 * Math.PI * r * L * a * G ** sp.n; of = mo / Math.max(mf, 1e-9);
        pc = 0.5 * pc + 0.5 * Math.max(1e5, ((mo + mf) * this.cstarAt(of)) / At);
      }
      if (pt - pc < sp.dpMin * pc) { end = 'starved'; break; }
      const up = Math.min(1, t / 0.25), f = sp.cf * (pc - 1e5) * At * up;
      F.push(f); P.push(pc); OF.push(of); R.push(r); I += f * dt; if (pc > peak) peak = pc;
      // the rocket this would be, flown straight up: thrust, drag and gravity on what is left of the launch mass
      const rho = 1.225 * Math.exp(-h / 8000), drag = 0.5 * rho * v * v * sp.flight.cd * area; v += ((f - drag) / m - 9.81) * dt; if (v < 0) v = 0; h += v * dt; m -= (mo + mf) * dt;
      const G = mo / (n * Math.PI * r * r); r += a * G ** sp.n * dt; mox -= mo * dt; burnt += mf * dt; t += dt;
      if (r >= rEnd) { end = 'through'; break; }
      if (mox <= 0) { mox = 0; end = 'dry'; break; }
    }
    F.push(0); P.push(1e5); OF.push(OF[OF.length - 1] || 0); R.push(r);
    const sound = 340 - 45 * clamp(h / 11000, 0, 1);                // the speed of sound falls with height, to about 295 m/s at 11 km
    return { dt, F, P, OF, R, end, tb: t, impulse: I, peak, mach: v / sound, sliver: clamp(1 - burnt / fuel0, 0, 1), oxLeft: mox / m0, fuel0, launch, r1: r };
  }
  judge(tr: HTrace): HVerdict {
    const sp = this.sp, through = tr.end === 'through', machOk = tr.mach >= sp.flight.mach, peakOk = tr.peak <= sp.pLimit;
    const q3 = tr.sliver <= sp.stars.sliver3 && tr.oxLeft <= sp.stars.ox3;
    const why = through ? 'the fuel web burned through' : !peakOk ? 'over the chamber’s pressure limit' : !machOk ? 'too little impulse for Mach ' + sp.flight.mach : '';
    const margin = through ? -1 : Math.min((tr.mach - sp.flight.mach) / sp.flight.mach, (sp.pLimit - tr.peak) / sp.pLimit);
    return { ok: !through && machOk && peakOk, machOk, peakOk, through, q3, why, margin };
  }
  predict(d = this.d, a = this.aEst()) { return this.fire(d, a); }
  /** Stars for a passing firing: three want little sliver, little oxidiser left, and few firings. */
  stars(tr: HTrace, fires = this.fires) { const v = this.judge(tr), s = this.sp.stars; return !v.ok ? 0 : v.q3 && fires <= s.fires3 ? 3 : fires <= s.fires2 ? 2 : 1; }
  /** The design that passes with the least left over at regression coefficient `a` (the bot's, and the last hint's). */
  plan(a = this.aEst()): { d: HDesign; score: number } {
    const sp = this.sp; let best: HDesign = { ...sp.start }, bs = -1e9;
    for (let ports = 0; ports < sp.ports.length; ports++) for (let port = 0; port < sp.port.length; port++) for (let length = 0; length < sp.length.length; length++) for (let ox = 0; ox < sp.ox.length; ox++) {
      const d0: HDesign = { ports, port, length, inj: 0, ox }; if (!this.fits(d0) || !this.light(d0)) continue;
      for (let inj = 0; inj < sp.inj.length; inj++) {
        const d = { ...d0, inj }, tr = this.fire(d, a), v = this.judge(tr);
        // three stars' quality first, then how far it is from every limit (so a plan made on a guess survives the guess being off)
        const safe = Math.min(v.margin, (this.rEnd(sp.ports[ports]) - sp.wMin - tr.r1) / sp.rg + (tr.end === 'dry' ? 0 : -0.02));
        const s = (v.ok ? 10 : 0) + (v.ok && v.q3 ? 10 : 0) + clamp(safe, -1, 0.2) * 20 - tr.sliver - tr.oxLeft;
        if (s > bs) { bs = s; best = d; }
      }
    }
    return { d: best, score: bs };
  }
}
