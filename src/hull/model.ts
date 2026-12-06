// Quiet the hull: the rules of the `resonance` mechanic, with no Phaser in it, so every graphics tier (and a script)
// plays the same game. Two acts, each a small piece of real vibration engineering kept honest and simple.
//
// ACT ONE, a hull. A yacht's engine, propeller and generator shake her structure at frequencies set by their speeds: the
// engine at whole multiples of its revolutions ("orders": once a turn for what is out of balance, three times a turn for
// a six-cylinder four-stroke's firing), the propeller at its blade rate, the generator at its own fixed speed. Each panel
// of plating rings at its own natural frequency (one mode each, here) and is damped a little. Where a source's frequency
// meets a panel's mode, that panel resonates and radiates into the cabin. On a Campbell plot (frequency against engine
// speed) the panels' modes are horizontal lines, the engine's and propeller's orders rays from the origin, the generator's
// lines horizontal too; a crossing inside the speeds the engine is run at is a resonance. The fixes, each with its weight:
//   - a stiffener raises a panel's mode (stiffness up a lot, mass up a little: f = f0·√(k/m)) and lowers its response;
//   - a damping tile (a constrained viscoelastic layer) adds damping, which lowers the peak, and mass, which lowers the mode;
//   - resilient engine mounts isolate the engine above √2 times their own frequency and amplify near it, so they bring a
//     resonance of their own where the first engine order crosses it;
//   - very soft mounts under a raft carry the generator as well as the engine, and isolate both;
//   - the generator can be run at 1500 rpm (50 Hz) or 1800 rpm (60 Hz), which moves its lines.
// Each panel is a single degree of freedom driven by a force: its velocity per unit force is r/|1 − r² + 2iζr| divided by
// √(km) (r the frequency over the mode's). The cabin hears the sum of every panel's velocity, each through its own share
// (`c`), and the tones add in power since they are at different frequencies. Levels are in dB, unweighted, against a
// reference chosen so the numbers look like a cabin's; the target and the budget are the game's own.
//
// ACT TWO, a carbon panel on a bench. A rectangular plate, simply supported, laid up ply by ply: classical laminate
// theory gives its bending stiffnesses D11, D22, D12, D66 from each ply's angle and its distance from the middle (outer
// plies count most), and the plate's modes are ω_mn = π²√((D11(m/a)⁴ + 2(D12 + 2D66)(m/a)²(n/b)² + D22(n/b)⁴) / ρh) (the
// bend–twist terms D16 and D26 left out). A shaker drives it with a steady hum and broadband noise. A piezo patch senses
// and pushes back through a controller with a gain and a phase, and a small delay: each mode's damping changes by
// g·φ²·sin(θ − ωτ)/(2ω²). The controller is late (τ turns each mode's push round by ωτ), so the phase has to lead it, past
// +90° towards 180°, for the low modes to gain damping; with the wrong phase, or too much gain on a high mode the delay has
// turned round, a mode's damping goes below zero and the panel squeals.
// The gain margin is how far the gain could rise before that happens.
//
// Units: Hz, rpm, kg, seconds; act two in metres, pascals, kg/m³.

export const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
const db = (x: number) => 20 * Math.log10(Math.max(x, 1e-12));

// =================================================================== ACT ONE: the hull
/** What shakes the hull. `kind` decides what turns it (the engine, the propeller off the engine's gearbox, or the generator) and whether the mounts isolate it. */
export interface Source { id: string; name: string; kind: 'engine' | 'prop' | 'gen'; order: number; amp: number }
/** A panel of the hull: its mode (Hz) and damping ratio when bare; the weight of one stiffener and one tile on it (kg); how strongly
 *  each kind of source reaches it (`c`) and how much of its motion the cabin hears (`cab`); where it is in the cut-away (metres from the
 *  transom, up from the keel: x, y, width, height); and how many of each fix it can take. */
export interface PanelSpec {
  id: string; name: string; f: number; zeta: number; kg: [stiff: number, tile: number];
  c: { engine: number; prop: number; gen: number }; cab: number; at: [number, number, number, number]; max: number;
}
/** Engine mounts: their own frequency and damping, and their weight. `raft`: the engine and the generator share one raft on these mounts, so the generator is isolated too. */
export interface MountSpec { id: string; name: string; f: number; zeta: number; kg: number; raft?: boolean }
export interface HullSpec {
  rpm: [idle: number, top: number]; range: [lo: number, hi: number];  // the engine's speeds; the speeds it is run at (the shaded band)
  gen: [number, number];                                               // the generator's two speeds (rpm): 50 Hz and 60 Hz
  sources: Source[]; panels: PanelSpec[]; mounts: MountSpec[];
  air: number; bed: number; ref: number;                               // the engine's airborne noise through the bulkhead (at full speed); how much of the force the mounts let through reaches the cabin
                                                                       // through the stiff hull itself, below every panel's mode (the boom of a mount's own resonance); dB of a unit response
  seat?: number;                                                       // the panel the engine sits on (its bed): its stiffeners stiffen the seating, and below every mode the
                                                                       // force that reaches the hull through it falls as 1/k (a stiffness-controlled path)
  target: number; budget: number;                                      // the cabin's target (dB) across the band; the weight the owner allows (kg)
  stars: { kg3: number; kg2: number };                                 // three stars at or under kg3, two under kg2
}
/** What has been done to the hull: per panel, stiffeners and tiles; which mounts; which generator speed (0: 50 Hz, 1: 60 Hz). */
export interface HullFix { stiff: number[]; tile: number[]; mount: number; gen: number }

const STIFF_K = 0.8, STIFF_M = 0.08, TILE_Z = 0.022, TILE_M = 0.07;   // per stiffener: stiffness +80%, mass +8%; per tile: damping ratio +0.022, mass +7%

/** A panel with its fixes: its mode, damping ratio, and how much it moves for a given force at resonance (1 when bare). */
export function panelNow(p: PanelSpec, s: number, t: number) {
  const k = 1 + STIFF_K * s, m = 1 + STIFF_M * s + TILE_M * t;
  return { f: p.f * Math.sqrt(k / m), zeta: p.zeta + TILE_Z * t, amp: 1 / Math.sqrt(k * m) };
}
/** Velocity per unit force of a single mode, as a share of its stiffness: r / |1 − r² + 2iζr|. */
export function mobility(r: number, zeta: number) { return r / Math.sqrt((1 - r * r) ** 2 + (2 * zeta * r) ** 2); }
/** What a resilient mount lets through at a frequency: the transmissibility √((1 + (2ζr)²) / ((1 − r²)² + (2ζr)²)). */
export function transmit(f: number, m: MountSpec | undefined) {
  if (!m || m.f <= 0) return 1;
  const r = f / m.f, z = 2 * m.zeta * r;
  return Math.sqrt((1 + z * z) / ((1 - r * r) ** 2 + z * z));
}

export class HullModel {
  sp: HullSpec; fix: HullFix;
  constructor(sp: HullSpec, fix?: HullFix) { this.sp = sp; this.fix = fix ? copyFix(fix) : bareFix(sp); }
  /** The generator's speed now (rpm). */
  genRpm(fx = this.fix) { return this.sp.gen[fx.gen]; }
  /** A source's frequency (Hz) at an engine speed. */
  freq(s: Source, rpm: number, fx = this.fix) { return (s.order * (s.kind === 'gen' ? this.genRpm(fx) : rpm)) / 60; }
  /** A source's strength at an engine speed: the engine's and propeller's grow with the square of the speed; the generator's is steady. */
  force(s: Source, rpm: number) { return s.kind === 'gen' ? s.amp : s.amp * (rpm / this.sp.rpm[1]) ** 2; }
  panel(i: number, fx = this.fix) { return panelNow(this.sp.panels[i], fx.stiff[i], fx.tile[i]); }
  mountMode(fx = this.fix) { const m = this.sp.mounts[fx.mount]; return m && m.f > 0 ? m.f : 0; }
  /** What one panel does at one source and engine speed: its velocity amplitude (arbitrary units). */
  part(i: number, s: Source, rpm: number, fx = this.fix) {
    const p = this.panel(i, fx), f = this.freq(s, rpm, fx), m = this.sp.mounts[fx.mount];
    const tr = s.kind === 'engine' || (s.kind === 'gen' && m?.raft) ? transmit(f, m) : 1;
    return this.force(s, rpm) * tr * this.sp.panels[i].c[s.kind] * p.amp * mobility(f / p.f, p.zeta);
  }
  /** The cabin's level at an engine speed (dB): every panel at every source, added in power, with the engine's airborne noise. */
  level(rpm: number, fx = this.fix) {
    let e = (this.sp.air * (rpm / this.sp.rpm[1]) ** 1.5) ** 2;
    for (const s of this.sp.sources) {
      for (let i = 0; i < this.sp.panels.length; i++) e += (this.part(i, s, rpm, fx) * this.sp.panels[i].cab) ** 2;
      if (s.kind === 'engine') e += (this.force(s, rpm) * transmit(this.freq(s, rpm, fx), this.sp.mounts[fx.mount]) * this.bedNow(fx)) ** 2;
    }
    return 10 * Math.log10(Math.max(e, 1e-12)) + this.sp.ref;
  }
  /** One panel's level at its accelerometer, at a frequency band around each source (for the spectrum), dB. */
  panelTones(i: number, rpm: number, fx = this.fix) { return this.sp.sources.map((s) => ({ s, f: this.freq(s, rpm, fx), db: db(this.part(i, s, rpm, fx)) + this.sp.ref })); }
  /** The panel's response to the broadband sea and flow noise, which shows its mode as a hump (dB at f). */
  panelFloor(i: number, f: number, fx = this.fix) { const p = this.panel(i, fx); return db(0.03 * p.amp * mobility(f / p.f, p.zeta)) + this.sp.ref; }
  /** How much of the force through the mounts reaches the cabin through the hull itself: less as the engine's seat is stiffened. */
  bedNow(fx = this.fix) { const i = this.sp.seat; return i === undefined ? this.sp.bed : this.sp.bed / (1 + STIFF_K * fx.stiff[i]); }
  /** The loudest the cabin gets across the band, and at what speed. */
  worst(fx = this.fix): { db: number; rpm: number } {
    const [lo, hi] = this.sp.range; let best = -1e9, at = lo;
    for (let r = lo; r <= hi + 1e-6; r += 10) { const l = this.level(r, fx); if (l > best) { best = l; at = r; } }
    return { db: best, rpm: at };
  }
  /** The weight the fixes add (kg). */
  weight(fx = this.fix) {
    let w = this.sp.mounts[fx.mount]?.kg || 0;
    this.sp.panels.forEach((p, i) => (w += p.kg[0] * fx.stiff[i] + p.kg[1] * fx.tile[i]));
    return w;
  }
  /** Where a mode meets a source inside the band (rpm), for the plot: every crossing of a panel's mode with an engine or propeller ray. */
  crossings(i: number, fx = this.fix) {
    const p = this.panel(i, fx), out: { s: Source; rpm: number; inBand: boolean }[] = [];
    for (const s of this.sp.sources) if (s.kind !== 'gen') { const rpm = (p.f * 60) / s.order; if (rpm > 0 && rpm < this.sp.rpm[1] * 1.15) out.push({ s, rpm, inBand: rpm >= this.sp.range[0] && rpm <= this.sp.range[1] }); }
    return out;
  }
  /** Stars for act one: none unless the target is met within the budget; then by the weight added. */
  stars(fx = this.fix) {
    const w = this.weight(fx), ok = this.worst(fx).db <= this.sp.target + 1e-9 && w <= this.sp.budget + 1e-9;
    return !ok ? 0 : w <= this.sp.stars.kg3 ? 3 : w <= this.sp.stars.kg2 ? 2 : 1;
  }
  /** The bot's plan: a set of fixes that meets the target with as little weight as it can find. A local search over single
   *  changes (one stiffener or tile more or less on one panel, the mounts, the generator), from every mount and generator speed,
   *  minimising the weight plus a heavy price for every dB over the target; then any fix that is not needed is taken off. */
  plan(): HullFix {
    const sp = this.sp, n = sp.panels.length;
    const cost = (fx: HullFix) => { const w = this.worst(fx).db; return this.weight(fx) + 400 * Math.max(0, w - sp.target) + (this.weight(fx) > sp.budget ? 1e4 : 0); };
    let best: HullFix | undefined, bestC = 1e18;
    for (let m = 0; m < sp.mounts.length; m++) for (let g = 0; g < 2; g++) {
      let fx: HullFix = { stiff: Array(n).fill(0), tile: Array(n).fill(0), mount: m, gen: g }, c = cost(fx);
      for (let step = 0; step < 60; step++) {
        let nb: HullFix | undefined, nc = c;
        for (let i = 0; i < n; i++) for (const key of ['stiff', 'tile'] as const) for (const d of [1, -1]) {
          const v = fx[key][i] + d; if (v < 0 || v > sp.panels[i].max) continue;
          const t = copyFix(fx); t[key][i] = v; const tc = cost(t); if (tc < nc - 1e-6) { nc = tc; nb = t; }
        }
        for (let mm = 0; mm < sp.mounts.length; mm++) if (mm !== fx.mount) { const t = copyFix(fx); t.mount = mm; const tc = cost(t); if (tc < nc - 1e-6) { nc = tc; nb = t; } }
        { const t = copyFix(fx); t.gen = 1 - fx.gen; const tc = cost(t); if (tc < nc - 1e-6) { nc = tc; nb = t; } }
        if (!nb) break; fx = nb; c = nc;
      }
      if (c < bestC) { bestC = c; best = fx; }
    }
    return best!;
  }
}
export function bareFix(sp: HullSpec): HullFix { const n = sp.panels.length; return { stiff: Array(n).fill(0), tile: Array(n).fill(0), mount: 0, gen: 0 }; }
export function copyFix(f: HullFix): HullFix { return { stiff: f.stiff.slice(), tile: f.tile.slice(), mount: f.mount, gen: f.gen }; }

// =================================================================== ACT TWO: a carbon panel with a piezo patch
/** The bench: the plate's size (m), the ply's material, the patch and the shaker, the controller's delay, the goal. */
export interface PanelBench {
  a: number; b: number;                                                   // the plate's length and width (m), simply supported all round
  ply: { E1: number; E2: number; G12: number; nu12: number; t: number; rho: number; kg: number }; // a unidirectional carbon/epoxy ply (Pa, m, kg/m³); one ply's weight on this plate (kg)
  zeta: number;                                                           // each mode's own damping ratio
  patch: [number, number]; shaker: [number, number]; mic: [number, number]; // where the patch, the shaker and the point the level is taken at are, as shares of a and b
  hum: number; humAmp: number;                                            // the shaker's steady hum (Hz) and its strength against the broadband noise
  delay: number; gainMax: number;                                         // the controller's delay (s); its largest gain
  modes?: number;                                                         // the plate modes kept, (m, n) up to this in each direction (3 if absent)
  plies: [min: number, max: number]; start: number[];                     // how few and how many plies; the layup on the bench at the start (degrees)
  ref: number; target: number;                                            // dB of a unit response; the panel's target level (dB)
  stars: { gm3: number; gm2: number; plies3: number };                    // gain margin (dB) for three and two stars; three stars also want no more than plies3 plies
}
/** The controller: gain (0..gainMax, on the knob's steps: `gainAt`), phase (degrees), on or off. */
export interface Loop { gain: number; phase: number; on: boolean }
export interface Mode { m: number; n: number; f: number; zeta: number; phi: number; w: number }
export const ANGLES = [0, 45, 90, -45];
/** The gain knob: 0 is off, then GAIN_STEPS steps of GAIN_DB dB each up to gainMax, so the knob turns in dB, like the margin, and
 *  a step is the same share of the way to the squeal for any panel. */
export const GAIN_STEPS = 20, GAIN_DB = 1.5;
export function gainAt(gainMax: number, j: number) { return j <= 0 ? 0 : gainMax * 10 ** ((-GAIN_DB * (GAIN_STEPS - Math.min(j, GAIN_STEPS))) / 20); }
/** The knob's step nearest a gain. */
export function gainStep(gainMax: number, gain: number) { return gain <= 0 ? 0 : Math.max(1, Math.min(GAIN_STEPS, Math.round(GAIN_STEPS + (20 * Math.log10(gain / gainMax)) / GAIN_DB))); }

export class PanelModel {
  b: PanelBench; plies: number[]; loop: Loop = { gain: 0, phase: 90, on: false };
  constructor(b: PanelBench) { this.b = b; this.plies = b.start.slice(); }
  /** The plate's bending stiffnesses D11, D22, D12, D66 (N·m) from the stack, by classical laminate theory, and its mass per area. */
  stiffness(plies = this.plies) {
    const P = this.b.ply, n = plies.length, h = n * P.t, nu21 = (P.nu12 * P.E2) / P.E1, d = 1 - P.nu12 * nu21;
    const Q11 = P.E1 / d, Q22 = P.E2 / d, Q12 = (P.nu12 * P.E2) / d, Q66 = P.G12;
    let D11 = 0, D22 = 0, D12 = 0, D66 = 0;
    plies.forEach((deg, k) => {
      const th = (deg * Math.PI) / 180, c = Math.cos(th), s = Math.sin(th), c2 = c * c, s2 = s * s;
      const q11 = Q11 * c2 * c2 + 2 * (Q12 + 2 * Q66) * s2 * c2 + Q22 * s2 * s2;
      const q22 = Q11 * s2 * s2 + 2 * (Q12 + 2 * Q66) * s2 * c2 + Q22 * c2 * c2;
      const q12 = (Q11 + Q22 - 4 * Q66) * s2 * c2 + Q12 * (s2 * s2 + c2 * c2);
      const q66 = (Q11 + Q22 - 2 * Q12 - 2 * Q66) * s2 * c2 + Q66 * (s2 * s2 + c2 * c2);
      const z0 = -h / 2 + k * P.t, z1 = z0 + P.t, w = (z1 ** 3 - z0 ** 3) / 3;
      D11 += q11 * w; D22 += q22 * w; D12 += q12 * w; D66 += q66 * w;
    });
    return { D11, D22, D12, D66, rhoH: P.rho * h, h };
  }
  /** The plate's modes up to (`modes`, `modes`), (3, 3) by default: frequency, damping (with the loop, if on), the mode shape at the patch, and its weight at the shaker and the microphone. */
  modes(plies = this.plies, loop: Loop | null = this.loop): Mode[] {
    const B = this.b, S = this.stiffness(plies), out: Mode[] = [];
    const sh = (m: number, n: number, p: [number, number]) => Math.sin(m * Math.PI * p[0]) * Math.sin(n * Math.PI * p[1]);
    const NM = B.modes ?? 3; for (let m = 1; m <= NM; m++) for (let n = 1; n <= NM; n++) {
      const km = m / B.a, kn = n / B.b;
      const w0 = Math.PI ** 2 * Math.sqrt((S.D11 * km ** 4 + 2 * (S.D12 + 2 * S.D66) * km * km * kn * kn + S.D22 * kn ** 4) / S.rhoH);
      const M = (S.rhoH * B.a * B.b) / 4, phi = sh(m, n, B.patch);
      let w = w0, zeta = B.zeta;
      if (loop && loop.on && loop.gain > 0) {
        // the loop's push on this mode: a gain g with phase θ, turned back by the delay at this mode's frequency
        const g = (loop.gain * phi * phi) / M, psi = ((loop.phase * Math.PI) / 180) - w0 * B.delay;
        const w2 = Math.max(w0 * w0 * 0.05, w0 * w0 + g * Math.cos(psi)); w = Math.sqrt(w2);
        zeta = (B.zeta * w0 + (g * Math.sin(psi)) / (2 * w0)) / w;
      }
      out.push({ m, n, f: w / (2 * Math.PI), zeta, phi, w: (sh(m, n, B.shaker) * sh(m, n, B.mic)) / M });
    }
    return out.sort((x, y) => x.f - y.f);
  }
  /** The response at the microphone point at a frequency (velocity per unit force, unitless dB scale applied later). */
  resp(f: number, modes: Mode[]) {
    const w = 2 * Math.PI * f; let re = 0, im = 0;
    for (const md of modes) {
      const wn = 2 * Math.PI * md.f, a = wn * wn - w * w, b = 2 * md.zeta * wn * w, den = a * a + b * b;
      // velocity: iω × w/(a + ib)
      re += (md.w * w * b) / den; im += (md.w * w * a) / den;
    }
    return Math.hypot(re, im);
  }
  /** The spectrum the analyser shows (dB at each frequency in fs). */
  spectrum(fs: number[], modes = this.modes()) { return fs.map((f) => 20 * Math.log10(Math.max(this.resp(f, modes), 1e-12)) + this.b.ref); }
  /** The panel's level (dB): broadband noise from 20 to 600 Hz plus the hum, at the microphone. Unstable: Infinity. */
  level(modes = this.modes()) {
    if (modes.some((m) => m.zeta <= 0)) return Infinity;
    let e = 0, n = 0;
    for (let f = 20; f <= 600; f += 2) { const r = this.resp(f, modes); e += r * r; n++; }
    e = e / n + (this.b.humAmp * this.resp(this.b.hum, modes)) ** 2;
    return 10 * Math.log10(Math.max(e, 1e-24)) + this.b.ref;
  }
  /** How far the gain could rise before a mode loses all its damping (dB); Infinity if none would. Zero or less: it squeals now. */
  margin(loop = this.loop, plies = this.plies) {
    if (!loop.on || loop.gain <= 0) return Infinity;
    const B = this.b, S = this.stiffness(plies), M = (S.rhoH * B.a * B.b) / 4; let gm = Infinity;
    for (const md of this.modes(plies, null)) {
      const w0 = 2 * Math.PI * md.f, psi = ((loop.phase * Math.PI) / 180) - w0 * B.delay, s = Math.sin(psi);
      if (s >= 0) continue;
      const g = (loop.gain * md.phi * md.phi) / M, lose = -g * s / 2, have = B.zeta * w0 * w0;
      gm = Math.min(gm, 20 * Math.log10(Math.max(have / Math.max(lose, 1e-30), 1e-6)));
    }
    return gm;
  }
  /** The mode that squeals, if any: the least damped below zero. */
  squeal(modes = this.modes()) { let r: Mode | undefined; for (const m of modes) if (m.zeta <= 0 && (!r || m.zeta < r.zeta)) r = m; return r; }
  weight(plies = this.plies) { return plies.length * this.b.ply.kg; }
  stars(plies = this.plies, loop = this.loop) {
    const L = this.level(this.modes(plies, loop)), gm = this.margin(loop, plies);
    if (!(L <= this.b.target) || gm <= 0) return 0;
    return gm >= this.b.stars.gm3 && plies.length <= this.b.stars.plies3 ? 3 : gm >= this.b.stars.gm2 ? 2 : 1;
  }
  /** The bot's plan: a symmetric layup and a gain and phase that meet the target with three stars if it can. It tries every
   *  symmetric stack from the fewest plies up, and for each the scene's own grid of phases (15° steps) and gains (the knob's steps),
   *  keeping the widest margin (every ply count: a light stack driven hard to the edge should not win). */
  plan(): { plies: number[]; loop: Loop } {
    const B = this.b; let best: { plies: number[]; loop: Loop } | undefined, bestK = -1e9;
    for (let n = B.plies[0]; n <= B.plies[1]; n += 2) {
      const half = n / 2;
      for (let c = 0; c < 4 ** half; c++) {
        const top: number[] = []; let x = c; for (let i = 0; i < half; i++) { top.push(ANGLES[x % 4]); x = Math.floor(x / 4); }
        const plies = [...top, ...top.slice().reverse()];
        for (let ph = -180; ph < 180; ph += 15) for (let j = 1; j <= GAIN_STEPS; j++) {
          const loop = { gain: gainAt(B.gainMax, j), phase: ph, on: true }, st = this.stars(plies, loop); if (!st) continue;
          const k = st * 1000 + Math.min(this.margin(loop, plies), 30) * 10 - n * 5 - (this.level(this.modes(plies, loop)) - B.target);
          if (k > bestK) { bestK = k; best = { plies, loop }; }
        }
      }
    }
    return best || { plies: B.start.slice(), loop: { gain: 0, phase: 90, on: false } };
  }
}
