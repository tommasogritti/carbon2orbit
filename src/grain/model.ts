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
  slot: number; rodBore: number; // a slot's half width, m; how many times the BORE row's value a rod and tube's bore is
  rho: number; cstar: number; cf: number; n: number; a: number; aGuess: number; aBand: [number, number];   // kg/m³, m/s, –, –, the burn-rate coefficient (m/s per Paⁿ), what is guessed before a firing, and how wide the guess is
  pAmb: number; pLimit: number; pBurst: number;   // Pa
  band: Band; impulse: number;   // the envelope: thrust (N) between lo and hi from t0 to t1 s, never over hi, over by `end`; and the least total impulse, N·s
  weeks: { first: number; cycle: number; budget: number; s3: number; s2: number };
  start: Design;
}
export interface Trace { dt: number; F: number[]; P: number[]; W: number[]; tb: number; impulse: number; peak: number; burst: number; wMax: number }
/** A design that meets the envelope: its least clearance, and whether it also passes at both ends of the guessed burn rate. */
export interface SPass { d: Design; margin: number; robust: boolean }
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
  private cache = new Map<string, Geo>(); private big = new Map<string, Geo>(); private finders = new Map<string, Finder<Design, SPass>>();
  constructor(sp: SolidSpec) { this.sp = sp; this.d = { ...sp.start }; this.weeks = sp.weeks.first; }
  /** The burn rate the predictions use: the guess until a firing has measured it. */
  aEst() { return this.aKnown ? this.sp.a : this.sp.aGuess; }
  kind(d = this.d) { return this.sp.cores[d.core]; }
  /** The bore's radius (m). A rod and tube's is `rodBore` times the row's value: its port is the ring between the rod and the tube, so it wants a wide one. */
  rb(d = this.d) { return (this.sp.bore[d.bore] / 2) * (this.kind(d) === 'rod' ? this.sp.rodBore : 1); }
  /** How far the points, slots or rod reach (m): a star's tips and a slot's ends from the centre; a rod's radius. */
  ro(d = this.d) { const sp = this.sp, rb = this.rb(d), k = sp.depth[d.depth]; return this.kind(d) === 'rod' ? (0.3 + 0.5 * k) * rb : rb + k * (sp.rc - rb); }
  at(d = this.d) { const t = this.sp.throat[d.throat]; return (Math.PI * t * t) / 4; }
  /** The cross-section's field and its perimeter table, on a grid G cells across (kept per shape). */
  geo(d = this.d, G = 192): Geo {
    const sp = this.sp, kind = this.kind(d), rb = this.rb(d), ro = this.ro(d), n = sp.points[d.points];
    const key = `${kind}|${rb}|${kind === 'tube' ? 0 : ro}|${kind === 'tube' || kind === 'rod' ? 0 : n}|${G}`, hit = this.cache.get(key) || this.big.get(key); if (hit) return hit;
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
    if (G > 128) { this.big.set(key, g); if (this.big.size > 3) this.big.delete(this.big.keys().next().value!); } else { if (this.cache.size > 900) this.cache.clear(); this.cache.set(key, g); }
    return g;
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
  /** Whether a design meets the envelope at burn rate `a`: the same sums as `fire` and `judge`, but it stops at the first limit broken. */
  passes(d: Design, a: number): boolean {
    const sp = this.sp, bd = sp.band, g = this.geo(d, 96), L = sp.length[d.length], At = this.at(d), dt = 0.005, ex = 1 / (1 - sp.n), late = 0.1 * bd.lo;
    let w = 0, t = 0, I = 0, k = 0;
    while (t < 9) {
      let p = Math.max(sp.pAmb, (sp.rho * a * sp.cstar * ((this.perim(g, w) * L) / At)) ** ex); p = sp.pAmb + (p - sp.pAmb) * Math.min(1, t / 0.06);
      if (p > sp.pLimit) return false;
      const f = sp.cf * (p - sp.pAmb) * At, tk = k * dt; if (f > bd.hi || (tk >= bd.t0 && tk <= bd.t1 && f < bd.lo) || (tk >= bd.end && f >= late)) return false;
      I += f * dt; w += a * p ** sp.n * dt; t += dt; k++;
      if (w > g.wMax + g.h) break;
    }
    return k * dt > bd.t1 && I >= sp.impulse;
  }
  /** Every design that can be cast. */
  all(): Design[] {
    const sp = this.sp, out: Design[] = [];
    for (let core = 0; core < sp.cores.length; core++) {
      const k = sp.cores[core], np = k === 'tube' || k === 'rod' ? 1 : sp.points.length, nd = k === 'tube' ? 1 : sp.depth.length;
      for (let bore = 0; bore < sp.bore.length; bore++) for (let points = 0; points < np; points++) for (let depth = 0; depth < nd; depth++) {
        const d0: Design = { core, bore, points, depth, length: 0, throat: 0 }; if (!this.fits(d0)) continue;
        for (let length = 0; length < sp.length.length; length++) for (let throat = 0; throat < sp.throat.length; throat++) out.push({ ...d0, length, throat });
      }
    }
    return out;
  }
  /** The designs that meet the envelope at burn rate `a`, with their clearances, found a little at a time (the scene steps it between frames). With `band`, `robust` says the design also passes six tenths of the way to each end of the guess. */
  finder(a = this.aEst(), band?: [number, number]): Finder<Design, SPass> {
    const key = a + (band ? '|' + band.join() : ''); let f = this.finders.get(key); if (f) return f;
    f = new Finder(this.all(), (d) => { if (!this.passes(d, a)) return undefined; const v = this.judge(this.fire(d, [], a, 96)); return v.ok ? { d, margin: v.margin, robust: !band || (this.passes(d, a * (1 - 0.6 * (1 - band[0]))) && this.passes(d, a * (1 + 0.6 * (band[1] - 1)))) } : undefined; });
    this.finders.set(key, f); return f;
  }
  /** The band the guess is drawn with, while the burn rate is a guess. */
  private band() { return this.aKnown ? undefined : this.sp.aBand; }
  /** The search the hints and the bot read, for the burn rate as far as it is known: the scene steps it between frames. */
  search() { return this.finder(this.aEst(), this.band()); }
  /** The design that clears the envelope by most (the bot's): while the burn rate is a guess, one that passes at both ends of the guess if there is one. */
  plan(): { d: Design; margin: number } {
    let best: SPass | undefined; for (const p of this.finder(this.aEst(), this.band()).finish()) if (!best || (p.robust ? 1 : 0) + p.margin > (best.robust ? 1 : 0) + best.margin) best = p;
    return best ? { d: best.d, margin: best.margin } : { d: { ...this.sp.start }, margin: -1 };
  }
  /** How many rows, and how many steps, apart two designs are (the core counts as one step; rows a core does not have do not count). */
  apart(p: Design, q: Design) {
    const kq = this.kind(q); let rows = 0, steps = 0;
    for (const k of ['core', 'bore', 'points', 'depth', 'length', 'throat'] as const) { if (p[k] === q[k] || (k === 'points' && (kq === 'tube' || kq === 'rod')) || (k === 'depth' && kq === 'tube')) continue; rows++; steps += k === 'core' ? 1 : Math.abs(p[k] - q[k]); }
    return rows * 10 + steps;
  }
  /** The passing design the fewest changes from `d` (the last hint's); while the burn rate is a guess, among those that pass at both ends of it if any do. */
  nearest(d = this.d): SPass | undefined {
    const list = this.finder(this.aEst(), this.band()).finish(), any = list.some((p) => p.robust);
    let best: SPass | undefined, bc = 1e9; for (const p of list) { if (any && !p.robust) continue; const c = this.apart(d, p.d) - p.margin; if (c < bc) { bc = c; best = p; } }
    return best;
  }
  /** A core must leave some web: its points or slots stop short of the case, and a rod is thinner than its tube. */
  fits(d: Design) { const k = this.kind(d); return k === 'tube' ? true : k === 'rod' ? this.rb(d) <= this.sp.rc - 0.004 : this.ro(d) <= this.sp.rc - 0.002; }
}

// ------------------------------------------------------------------ casting
/** What the casting step is made of (seconds are the player's, not a process's). */
export interface CastSpec { degas: number; pot: number; thick: number; pour: number; up: number; down: number; ok: number; kGas: number; kFast: number; kThick: number; clean: number }
export const CAST: CastSpec = { degas: 1.8, pot: 17, thick: 0.78, pour: 2.2, up: 0.6, down: 1.8, ok: 0.55, kGas: 0.8, kFast: 3.6, kThick: 1.4, clean: 0.03 };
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

// ------------------------------------------------------------------ finding designs
/** Tries every design of a list, a few milliseconds at a time (`step`), so a frame never stalls on it; `finish` does what is left at once. */
export class Finder<D, R> {
  out: R[] = []; done = false; private i = 0; private all: D[]; private test: (d: D) => R | undefined;
  constructor(all: D[], test: (d: D) => R | undefined) { this.all = all; this.test = test; }
  step(ms: number) { const t0 = Date.now(); while (this.i < this.all.length) { const r = this.test(this.all[this.i++]); if (r) this.out.push(r); if ((this.i & 7) === 0 && Date.now() - t0 >= ms) return false; } return (this.done = true); }
  finish() { this.step(1e9); return this.out; }
}

// ------------------------------------------------------------------ act two
export interface HDesign { ports: number; port: number; length: number; inj: number; ox: number }
export interface HybridSpec {
  rg: number;                    // the fuel grain's outer radius, m
  ports: number[]; ring: number[]; port: number[]; length: number[]; inj: number[]; ox: number[];   // ports (1, 3 or 4; 7 is one and six) and how far from the middle each count's ring of ports sits (a share of rg); a port's starting diameter (m), the grain's length (m), the injector's flow area Cd·A (m²), the oxidiser loaded (kg)
  rhoF: number; rhoOx: number; a: number; aGuess: number; aBand: [number, number]; n: number;   // kg/m³; r = a·Gⁿ in m/s with G in kg/m²s
  p0: number; blow: number;      // the tank's pressure full (Pa), and the share of it lost by the time it is empty
  cstar: number; of: number; lean: number; rich: number; cf: number; throat: number;   // c* at the best mixture ratio (m/s), that ratio, how fast c* falls on either side, the thrust coefficient, the throat's diameter (m)
  pLimit: number; dpMin: number; wMin: number;   // the chamber's limit (Pa); the least injector pressure drop, as a share of the chamber's pressure; the least fuel left between a port and the case (m)
  mass: { launch: number; dart: number; fixed: number; tank: number; case: number };   // kg: the launch mass allowed, the dart, the fittings, tank per kg of oxidiser, case per metre of grain
  flight: { cd: number; d: number; mach: number };   // the drag coefficient and diameter (m) of the rocket flown straight up, and the Mach number wanted when the booster is spent
  stars: { sliver3: number; ox3: number; light3: number; fires3: number; fires2: number };   // three stars' quality is clean (that share of the fuel or less left, and of the oxidiser) or light (that launch mass or less, kg); and how many firings after the measuring one for three stars, and for two
  speed: number;                 // how many times faster than life a firing is shown
  start: HDesign;
}
export interface HTrace { dt: number; F: number[]; P: number[]; OF: number[]; R: number[]; M: number[]; end: 'dry' | 'starved' | 'through'; tb: number; impulse: number; peak: number; mach: number; sliver: number; oxLeft: number; fuel0: number; launch: number; r1: number }
export interface HVerdict { ok: boolean; machOk: boolean; peakOk: boolean; through: boolean; q3: boolean; clean: boolean; lightOk: boolean; why: string; margin: number }
/** The fuel grain's cross-section: the burning perimeter (m) and the ports' area (m²) against the web burnt, and the web between a port and the case. */
export interface HGeo { h: number; perim: Float32Array; port: Float32Array; wCase: number }
/** A design that passes, with what its firing gave, and whether it also passes at both ends of the guessed regression rate. */
export interface HPass { d: HDesign; mach: number; sliver: number; oxLeft: number; q3: boolean; score: number; robust: boolean }

export class HybridModel {
  sp: HybridSpec; d: HDesign; aKnown = false; fires = 0;
  /** The firings made since one measured the regression rate: the ones the stars count. */
  counted = 0;
  private geos = new Map<string, HGeo>(); private finders = new Map<string, Finder<HDesign, HPass>>();
  constructor(sp: HybridSpec) { this.sp = sp; this.d = { ...sp.start }; }
  aEst() { return this.aKnown ? this.sp.a : this.sp.aGuess; }
  /** Where the ports are in the cross-section (m): one in the middle; three or four on a ring; seven as one and six. */
  centres(n: number): [number, number][] {
    const sp = this.sp; if (n <= 1) return [[0, 0]];
    const ring = n === 7 ? 6 : n, rho = sp.ring[sp.ports.indexOf(n)] * sp.rg, out: [number, number][] = n === 7 ? [[0, 0]] : [];
    for (let k = 0; k < ring; k++) { const a = (k * 2 * Math.PI) / ring + Math.PI / 2; out.push([rho * Math.cos(a), rho * Math.sin(a)]); }
    return out;
  }
  /** The fuel between a port's wall and the case when it is cast (m): what there is to burn before the flame is at the case. */
  web(d = this.d) { const sp = this.sp, n = sp.ports[d.ports]; return sp.rg - (n <= 1 ? 0 : sp.ring[d.ports] * sp.rg) - sp.port[d.port] / 2; }
  /** How far apart two neighbouring ports' walls are when cast (m); a great deal for one port. */
  gap(d = this.d) { const sp = this.sp, n = sp.ports[d.ports]; if (n <= 1) return 1; const rho = sp.ring[d.ports] * sp.rg, ring = n === 7 ? 6 : n; return Math.min(2 * rho * Math.sin(Math.PI / ring), n === 7 ? rho : 9) - sp.port[d.port]; }
  /** The cross-section as a distance field, as act one's is: the ports may burn into one another, and what is left between them when the flame reaches the case is sliver. */
  geo(d = this.d): HGeo {
    const sp = this.sp, n = sp.ports[d.ports], r0 = sp.port[d.port] / 2, key = n + '|' + r0, hit = this.geos.get(key); if (hit) return hit;
    const G = 224, rg = sp.rg, cell = (2 * rg) / G, h = cell, nb = Math.ceil((2 * rg) / h) + 3, cnt = new Float32Array(nb), cs = this.centres(n); let a0 = 0;
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
      const x = (i + 0.5) * cell - rg, y = (j + 0.5) * cell - rg; if (x * x + y * y > rg * rg) continue;
      let dm = 1e9; for (const c of cs) { const q = Math.hypot(x - c[0], y - c[1]); if (q < dm) dm = q; }
      dm -= r0; if (dm < 0) a0 += cell * cell; else cnt[Math.min(nb - 1, Math.floor(dm / h))]++;
    }
    const raw = new Float32Array(nb), perim = new Float32Array(nb), port = new Float32Array(nb + 1); port[0] = a0;
    for (let b = 0; b < nb; b++) { raw[b] = (cnt[b] * cell * cell) / h; port[b + 1] = port[b] + cnt[b] * cell * cell; }
    for (let b = 0; b < nb; b++) perim[b] = b === 0 ? (3 * raw[0] + raw[1]) / 4 : (raw[b - 1] + 2 * raw[b] + raw[Math.min(nb - 1, b + 1)]) / 4;
    const g: HGeo = { h, perim, port, wCase: this.web(d) }; this.geos.set(key, g); return g;
  }
  fuel(d = this.d) { const sp = this.sp, n = sp.ports[d.ports], r0 = sp.port[d.port] / 2; return sp.rhoF * Math.PI * (sp.rg * sp.rg - n * r0 * r0) * sp.length[d.length]; }
  /** The launch mass a design makes, kg. */
  launch(d = this.d) { const m = this.sp.mass; return m.dart + m.fixed + m.tank * this.sp.ox[d.ox] + m.case * this.sp.length[d.length] + this.fuel(d) + this.sp.ox[d.ox]; }
  /** A design can be cast: its ports are apart, and there is fuel between them and the case. */
  fits(d = this.d) { return this.gap(d) >= 0.002 && this.web(d) >= this.sp.wMin + 0.004; }
  light(d = this.d) { return this.launch(d) <= this.sp.mass.launch + 1e-9; }
  cstarAt(of: number) { const sp = this.sp, x = (of - sp.of) / sp.of; return sp.cstar * Math.max(0.55, 1 - (x < 0 ? sp.rich : sp.lean) * x * x); }
  /** Fire a design on the stand, and fly its impulse on the rocket. */
  fire(d: HDesign, a: number): HTrace {
    const sp = this.sp, L = sp.length[d.length], cda = sp.inj[d.inj], m0 = sp.ox[d.ox], At = (Math.PI * sp.throat * sp.throat) / 4, dt = 0.02, g = this.geo(d), r0 = sp.port[d.port] / 2;
    const wEnd = g.wCase - sp.wMin, fuel0 = this.fuel(d), launch = this.launch(d), area = (Math.PI * sp.flight.d * sp.flight.d) / 4, nb = g.perim.length;
    const F: number[] = [], P: number[] = [], OF: number[] = [], R: number[] = [], M: number[] = [];
    let w = 0, mox = m0, pc = 1e5, t = 0, I = 0, peak = 0, burnt = 0, end: HTrace['end'] = 'dry', v = 0, h = 0, m = launch;
    while (t < 90) {
      const pt = sp.p0 * (1 - sp.blow * (1 - mox / m0)); let mo = 0, mf = 0, of = 0, wd = 0;
      const u = w / g.h, b = Math.min(nb - 2, Math.floor(u)), fr = u - b, Ap = g.port[b] * (1 - fr) + g.port[b + 1] * fr, ub = u - 0.5, bb = Math.max(0, Math.min(nb - 2, Math.floor(ub))), fb = Math.max(0, ub - bb), per = g.perim[bb] * (1 - fb) + g.perim[bb + 1] * fb;
      for (let k = 0; k < 4; k++) {                                // the chamber's pressure and the flow through the injector settle each other
        mo = cda * Math.sqrt(2 * sp.rhoOx * Math.max(pt - pc, 0));
        wd = a * (mo / Ap) ** sp.n; mf = sp.rhoF * per * L * wd; of = mo / Math.max(mf, 1e-9);
        pc = 0.5 * pc + 0.5 * Math.max(1e5, ((mo + mf) * this.cstarAt(of)) / At);
      }
      if (pt - pc < sp.dpMin * pc) { end = 'starved'; break; }
      const up = Math.min(1, t / 0.25), f = sp.cf * (pc - 1e5) * At * up;
      // the rocket this would be, flown straight up: thrust, drag and gravity on what is left of the launch mass
      const rho = 1.225 * Math.exp(-h / 8000), drag = 0.5 * rho * v * v * sp.flight.cd * area; v += ((f - drag) / m - 9.81) * dt; if (v < 0) v = 0; h += v * dt; m -= (mo + mf) * dt;
      F.push(f); P.push(pc); OF.push(of); R.push(r0 + w); M.push(v / (340 - 45 * clamp(h / 11000, 0, 1))); I += f * dt; if (pc > peak) peak = pc;
      w += wd * dt; mox -= mo * dt; burnt += mf * dt; t += dt;
      if (w >= wEnd) { end = 'through'; break; }
      if (mox <= 0) { mox = 0; end = 'dry'; break; }
    }
    const mach = v / (340 - 45 * clamp(h / 11000, 0, 1));          // the speed of sound falls with height, to about 295 m/s at 11 km
    F.push(0); P.push(1e5); OF.push(OF[OF.length - 1] || 0); R.push(r0 + w); M.push(mach);
    return { dt, F, P, OF, R, M, end, tb: t, impulse: I, peak, mach, sliver: clamp(1 - burnt / fuel0, 0, 1), oxLeft: mox / m0, fuel0, launch, r1: r0 + w };
  }
  judge(tr: HTrace): HVerdict {
    const sp = this.sp, through = tr.end === 'through', machOk = tr.mach >= sp.flight.mach, peakOk = tr.peak <= sp.pLimit;
    const clean = tr.sliver <= sp.stars.sliver3 && tr.oxLeft <= sp.stars.ox3, lightOk = tr.launch <= sp.stars.light3 + 1e-9, q3 = clean || lightOk;
    const why = through ? 'the flame reaches the case' : !peakOk ? 'over the chamber’s pressure limit' : !machOk ? 'too little impulse for Mach ' + sp.flight.mach : '';
    const margin = through ? -1 : Math.min((tr.mach - sp.flight.mach) / sp.flight.mach, (sp.pLimit - tr.peak) / sp.pLimit);
    return { ok: !through && machOk && peakOk, machOk, peakOk, through, q3, clean, lightOk, why, margin };
  }
  predict(d = this.d, a = this.aEst()) { return this.fire(d, a); }
  /** Stars for a passing firing. Three want a clean or a light booster, few firings since the rate was measured (`fires`: the measuring one is not counted), and a firing the model `called`: one it said would pass, so a lucky one on a guessed rate has two. */
  stars(tr: HTrace, fires = this.counted, called = true) { const v = this.judge(tr), s = this.sp.stars; return !v.ok ? 0 : v.q3 && called && fires <= s.fires3 ? 3 : fires <= s.fires2 ? 2 : 1; }
  /** Every design that can be cast and is within the launch mass. */
  all(): HDesign[] {
    const sp = this.sp, out: HDesign[] = [];
    for (let ports = 0; ports < sp.ports.length; ports++) for (let port = 0; port < sp.port.length; port++) for (let length = 0; length < sp.length.length; length++) for (let ox = 0; ox < sp.ox.length; ox++) {
      const d0: HDesign = { ports, port, length, inj: 0, ox }; if (!this.fits(d0) || !this.light(d0)) continue;
      for (let inj = 0; inj < sp.inj.length; inj++) out.push({ ...d0, inj });
    }
    return out;
  }
  /** The designs that pass at regression coefficient `a`, found a little at a time (the scene steps it between frames). With `band`, `robust` says the design also passes six tenths of the way to each end of the guess. */
  finder(a = this.aEst(), band?: [number, number]): Finder<HDesign, HPass> {
    const key = a + (band ? '|' + band.join() : ''); let f = this.finders.get(key); if (f) return f;
    f = new Finder(this.all(), (d) => {
      const tr = this.fire(d, a), v = this.judge(tr); if (!v.ok) return undefined;
      // three stars' quality first, then how far it is from every limit
      const safe = Math.min(v.margin, (this.web(d) - this.sp.wMin - (tr.r1 - this.sp.port[d.port] / 2)) / this.sp.rg + (tr.end === 'dry' ? 0 : -0.02));
      return { d, mach: tr.mach, sliver: tr.sliver, oxLeft: tr.oxLeft, q3: v.q3, score: (v.q3 ? 10 : 0) + clamp(safe, -1, 0.2) * 20 - tr.sliver - tr.oxLeft, robust: !band || (this.judge(this.fire(d, a * (1 - 0.6 * (1 - band[0])))).ok && this.judge(this.fire(d, a * (1 + 0.6 * (band[1] - 1)))).ok) };
    });
    this.finders.set(key, f); return f;
  }
  private band() { return this.aKnown ? undefined : this.sp.aBand; }
  /** The search the hints and the bot read, for the regression rate as far as it is known: the scene steps it between frames. */
  search() { return this.finder(this.aEst(), this.band()); }
  /** The design that passes with the least left over (the bot's): while the regression rate is a guess, one that passes at both ends of the guess if there is one. */
  plan(): { d: HDesign; score: number } {
    let best: HPass | undefined; for (const p of this.finder(this.aEst(), this.band()).finish()) if (!best || (p.robust ? 100 : 0) + p.score > (best.robust ? 100 : 0) + best.score) best = p;
    return best ? { d: best.d, score: best.score } : { d: { ...this.sp.start }, score: -1e9 };
  }
  /** How many rows, and how many steps, apart two designs are. */
  apart(p: HDesign, q: HDesign) { let rows = 0, steps = 0; for (const k of ['ports', 'port', 'length', 'inj', 'ox'] as const) if (p[k] !== q[k]) { rows++; steps += Math.abs(p[k] - q[k]); } return rows * 10 + steps; }
  /** The passing design the fewest changes from `d` (the last hint's): `q3` to want three stars' quality too. While the rate is a guess, among those that pass at both ends of it if any do. */
  nearest(d = this.d, q3 = false): HPass | undefined {
    const list = this.finder(this.aEst(), this.band()).finish().filter((p) => !q3 || p.q3), any = list.some((p) => p.robust);
    let best: HPass | undefined, bc = 1e9; for (const p of list) { if (any && !p.robust) continue; const c = this.apart(d, p.d) - p.score * 0.01; if (c < bc) { bc = c; best = p; } }
    return best;
  }
}
