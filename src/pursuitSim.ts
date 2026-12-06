// The pursuit's rules and its physics, pure TypeScript with no Phaser: scenes/Pursuit.ts plays it, scenes/pursuit3d.ts
// draws it in XG, and scripts/pursuit-sim.mjs flies it headless with the bot (`npm run pursuit`).
//
// Two spacecraft in nearly the same low orbit move, seen from one of them, by the Clohessy–Wiltshire (Hill) equations:
// in a frame that rides a circular reference orbit, with r up (away from the Earth) and a ahead along the track,
//   r'' = 3n²r + 2n a' + ur,   a'' = −2n r' + ua.
// Their solution is exact for impulses, so each step is an impulse and then the closed-form drift. What it teaches is
// what makes rendezvous hard: a push towards the target lifts you into a higher, slower orbit and you fall behind; to
// catch something up you drop below it, and to stop you climb back.
import { MU, RE } from './launchSim';

/** A craft's state in the reference frame: metres up and ahead of the reference point, and how fast each changes, m/s. */
export interface St { r: number; a: number; vr: number; va: number }
/** The reference orbit's height, m (a game value: no orbit has been published for VICTUS HAZE). */
export const ALT = 520e3;
export const N = Math.sqrt(MU / (RE + ALT) ** 3), ORBIT = (2 * Math.PI) / N; // mean motion, rad/s; period, s (about 95 min)
export const HOUR = 3600;

/** The state after t seconds of drift. */
export function prop(s: St, t: number): St {
  const n = N, c = Math.cos(n * t), sn = Math.sin(n * t);
  return {
    r: (4 - 3 * c) * s.r + (sn / n) * s.vr + (2 / n) * (1 - c) * s.va,
    a: 6 * (sn - n * t) * s.r + s.a - (2 / n) * (1 - c) * s.vr + ((4 * sn - 3 * n * t) / n) * s.va,
    vr: 3 * n * sn * s.r + c * s.vr + 2 * sn * s.va,
    va: -6 * n * (1 - c) * s.r - 2 * sn * s.vr + (4 * c - 3) * s.va,
  };
}
export const sub = (p: St, q: St): St => ({ r: p.r - q.r, a: p.a - q.a, vr: p.vr - q.vr, va: p.va - q.va });
export const range = (s: St) => Math.hypot(s.r, s.a);
export const rate = (s: St) => (s.r * s.vr + s.a * s.va) / Math.max(1, range(s)); // + opening
export const speed = (s: St) => Math.hypot(s.vr, s.va);

/**
 * The two burns that take a relative state to a point (aim) after tof seconds, arriving at rest there: the velocity
 * change now and the one on arrival. Undefined where there is no answer (a whole number of orbits).
 */
export function transfer(s: St, aim: { r: number; a: number }, tof: number) {
  const n = N, c = Math.cos(n * tof), sn = Math.sin(n * tof), t = tof;
  // position after tof = Prr·r0 + Prv·v0, with v0 = (vr, va)
  const a11 = sn / n, a12 = (2 / n) * (1 - c), a21 = -(2 / n) * (1 - c), a22 = (4 * sn - 3 * n * t) / n;
  const pr = (4 - 3 * c) * s.r, pa = 6 * (sn - n * t) * s.r + s.a;
  const det = a11 * a22 - a12 * a21; if (Math.abs(det) < 1e-3) return undefined;
  const br = aim.r - pr, ba = aim.a - pa, vr = (a22 * br - a12 * ba) / det, va = (-a21 * br + a11 * ba) / det;
  const end = prop({ r: s.r, a: s.a, vr, va }, tof);
  const dv1 = { r: vr - s.vr, a: va - s.va }, dv2 = { r: -end.vr, a: -end.va };
  return { dv1, dv2, tof, cost: Math.hypot(dv1.r, dv1.a) + Math.hypot(dv2.r, dv2.a) };
}
/** The cheapest transfer to aim that arrives between tMin and tMax seconds from now. */
export function plan(s: St, aim: { r: number; a: number }, tMin: number, tMax: number) {
  let best: ReturnType<typeof transfer>;
  for (let t = tMin; t <= tMax; t += ORBIT / 24) { const p = transfer(s, aim, t); if (p && (!best || p.cost < best.cost)) best = p; }
  return best;
}

// ------------------------------------------------------------------ the rules (game values, spec §10.26)
/** Act one: how far behind the target the chase starts, m; the propellant, as Δv, m/s; the camera's reach, m; how slowly Pioneer must be moving relative to the target to take a sharp picture, m/s; the keep-out sphere and contact, m. */
export const GAP = 1.9e6, BUDGET = 40, CAM = 2000, STILL = 1.2, KOS = 150, HIT = 12;
/** Where the target is when it moves (hours after the first image), and the velocity change it makes (retrograde: it drops and runs ahead), m/s. */
export const MOVE_AFTER = 3.2, MOVE_DV = -2.6;
/** Act one's clock: the Space Force deadline in this game (unpublished: a game value), and the real time Rocket Lab reported, hours. */
export const DEADLINE = 104, REAL_H = 94;
/** The mission zone: act one ends once Pioneer has opened the range past this, m. */
export const ZONE = 10e3;
/** Act two: where Pioneer holds (behind the target on its track), the box it holds in (± along, ± up), m; how long, hours (“two days”); the drag that pulls Pioneer down and forward, m/s²; one puff of the thrusters, m/s; the cold gas each puff and each hour of pointing uses, of the tank. */
export const HOLD = { a: -250, r: 0 }, BOX = { a: 80, r: 40 }, HOLD_H = 48, DRAG = -1.6e-7, PUFF = 0.0025, PUFF_GAS = 0.0016, HOUR_GAS = 0.004;
/** Game seconds per real second: coasting, speeding up (Enter, or the guide while it says to coast) far out and inside 5 km, burning, and the hold. */
export const R_COAST = ORBIT / 6, R_WARP = ORBIT / 0.8, R_WARP_NEAR = ORBIT / 2.5, R_BURN = ORBIT / 60, R_HOLD = ORBIT / 2.2;
/** How much velocity a held burn adds in a real second, far off and inside 5 km, m/s. */
export const DV_FAR = 1.0, DV_NEAR = 0.12;

export type Phase = 'chase1' | 'track' | 'chase2' | 'exit' | 'between' | 'approach' | 'hold' | 'away' | 'won' | 'lost';
export interface Input { ur: number; ua: number; warp: boolean; act: boolean }
export interface Img { t: number; range: number; n: number }

/** One play of the level: both acts. The scene steps it with real time and the keys; the bot can stand in for the keys. */
export class Pursuit {
  act = 1; phase: Phase = 'chase1'; t = 0; t2 = 0; P: St; T: St; used = 0; gas = 1;
  imgs: Img[] = []; moveT = -1; moved = false; reportT = -1; kos = 0; inKos = false; why = '';
  exitH = 0; holdStart = -1; inBox = 0; boxT = 0; away = -1; report2 = -1; firstBox = false;
  burning = false; puffs = 0; /** The velocity the burns have added so far, up and along, m/s (the guide counts a burn down with it). */ applied = { r: 0, a: 0 }; ev: string[] = []; trail: [number, number][] = []; trailT = 0;
  constructor() { this.P = { r: 0, a: -GAP, vr: 0, va: 0 }; this.T = { r: 0, a: 0, vr: 0, va: 0 }; }
  get rel() { return sub(this.P, this.T); }
  get hours() { return this.t / HOUR; }
  get near() { return range(this.rel) < 5000; }
  /** Fine control: close in, and already nearly matched to the target. */
  get fine() { return this.near && speed(this.rel) < 0.8; }
  get chasing() { return this.phase === 'chase1' || this.phase === 'chase2'; }
  /** Pioneer is close enough, and still enough, for a sharp picture. */
  get canImage() { const s = this.rel; return this.chasing && range(s) < CAM && range(s) > KOS && speed(s) < STILL; }
  /** A move by the target has been seen and not yet reported. */
  get alert() { return (this.moved && this.reportT < 0 && this.act === 1) || (this.away >= 0 && this.report2 < 0); }
  inBoxNow() { const s = this.rel; return Math.abs(s.a - HOLD.a) < BOX.a && Math.abs(s.r - HOLD.r) < BOX.r; }
  /** Game seconds that pass in a real second now. */
  rate(inp: Input) {
    if (this.act === 2) return this.phase === 'hold' ? R_HOLD : this.phase === 'away' ? R_COAST * 0.7 : R_COAST;
    if (this.burning) return R_BURN;
    return inp.warp && !this.alert ? (this.near ? R_WARP_NEAR : R_WARP) : R_COAST;
  }
  /** One puff of the cold-gas thrusters (act two): a small step in velocity, up (r) or along (a). */
  puff(dr: number, da: number) {
    if (this.act !== 2 || this.gas <= 0 || this.over) return;
    this.P.vr += dr * PUFF; this.P.va += da * PUFF; this.gas -= PUFF_GAS; this.puffs++; this.ev.push('puff');
  }
  get over() { return this.phase === 'won' || this.phase === 'lost' || this.phase === 'between'; }
  step(dtReal: number, inp: Input) {
    if (this.over) return;
    const burn = this.act === 1 && (inp.ur || inp.ua) && this.used < BUDGET ? 1 : 0;
    if (burn && !this.burning) this.ev.push('burnOn'); if (!burn && this.burning) this.ev.push('burnOff');
    this.burning = !!burn;
    const R = this.rate(inp), dt = dtReal * R;
    // the burn, as the velocity it adds over this step, spread over the sub-steps
    let ar = 0, aa = 0;
    if (burn) { const k = (this.fine ? DV_NEAR : DV_FAR) / R, m = Math.hypot(inp.ur, inp.ua) || 1; ar = (inp.ur / m) * k; aa = (inp.ua / m) * k; }
    const drag = this.act === 2 && this.phase !== 'approach' ? DRAG : this.act === 2 ? DRAG * 0.5 : 0;
    const nSub = Math.max(1, Math.ceil(dt / 30)), h = dt / nSub;
    for (let i = 0; i < nSub; i++) {
      this.P.vr += ar * h; this.P.va += (aa + drag) * h; this.used += Math.hypot(ar, aa) * h; this.applied.r += ar * h; this.applied.a += aa * h;
      this.P = prop(this.P, h); this.T = prop(this.T, h); this.t += h; if (this.act === 2) this.t2 += h;
      this.rules(h);
      if (this.over) break;
    }
    if (this.act === 2) this.gas = Math.max(0, this.gas - (HOUR_GAS * dt) / HOUR);
    // the trail, in the target's frame
    this.trailT -= dtReal; if (this.trailT <= 0) { this.trailT = 0.05; const s = this.rel; this.trail.push([s.a, s.r]); if (this.trail.length > 600) this.trail.shift(); }
    if (inp.act) this.action();
  }
  /** Space: take the picture, or report the target's move. */
  action() {
    if (this.over) return;
    if (this.alert) { if (this.act === 1) { this.reportT = this.t; this.ev.push('report'); } else { this.report2 = this.t2; this.ev.push('report'); } return; }
    if (this.chasing) {
      if (!this.canImage) { this.ev.push('deny'); return; }
      this.imgs.push({ t: this.t, range: range(this.rel), n: this.imgs.length + 1 }); this.ev.push('image');
      if (this.phase === 'chase1') { this.phase = 'track'; this.moveT = this.t + MOVE_AFTER * HOUR; }
      else { this.phase = 'exit'; this.ev.push('phase'); }
    }
  }
  private rules(h: number) {
    const s = this.rel, d = range(s);
    if (d < HIT) { this.phase = 'lost'; this.why = 'contact'; this.ev.push('lost'); return; }
    if (d < KOS) { if (!this.inKos) { this.kos++; this.ev.push('kos'); } this.inKos = true; } else if (d > KOS * 1.1) this.inKos = false;
    if (this.act === 1) {
      if (this.hours > DEADLINE) { this.phase = 'lost'; this.why = 'deadline'; this.ev.push('lost'); return; }
      if (this.phase === 'track' && this.t >= this.moveT && !this.moved) { this.T.va += MOVE_DV; this.moved = true; this.phase = 'chase2'; this.ev.push('move'); }
      if (this.phase === 'exit' && d > ZONE) { this.exitH = this.hours; this.phase = 'between'; this.ev.push('act1'); }
    } else {
      if (this.phase === 'approach' && this.inBoxNow() && speed(s) < 0.03) { this.phase = 'hold'; this.holdStart = this.t2; this.ev.push('phase'); }
      if (this.phase === 'hold') {
        this.boxT += h; if (this.inBoxNow()) this.inBox += h;
        if (this.t2 - this.holdStart >= HOLD_H * HOUR) { this.T.va += 1.4; this.phase = 'away'; this.away = this.t2; this.ev.push('move'); }
      }
      if (this.phase === 'away' && this.t2 - this.away > 1.6 * HOUR) { this.phase = 'won'; this.ev.push('won'); }
    }
  }
  /** Act two: Pioneer has moved on from the first target; a second spacecraft, met 900 m behind it on its track. */
  startAct2() {
    this.act = 2; this.phase = 'approach'; this.t2 = 0; this.trail = [];
    this.T = { r: 0, a: 0, vr: 0, va: 0 }; this.P = { r: 0, a: -900, vr: 0, va: 0 };
  }
  share() { return this.boxT > 0 ? this.inBox / this.boxT : 0; }
  /** The result: stars, and what each part earned. */
  score() {
    const late1 = this.reportT < 0 ? 99 : (this.reportT - (this.moveT)) / HOUR, late2 = this.report2 < 0 ? 99 : (this.report2 - this.away) / HOUR;
    const fast = this.exitH <= REAL_H, held = this.share(), ok1 = fast && !this.kos && late1 <= 1, ok2 = held >= 0.9 && late2 <= 1 && this.gas > 0;
    const stars = ok1 && ok2 ? 3 : held >= 0.6 && this.exitH <= DEADLINE ? 2 : 1;
    return { stars, fast, held, late1, late2, kos: this.kos, egg: this.exitH > 0 && this.exitH <= REAL_H - 10 && held >= 0.97 };
  }
  /** What the craft will do over the next span of seconds if nothing is fired: points [along, up] in the target's frame. */
  ahead(span: number, n = 90): [number, number][] {
    const o: [number, number][] = []; let P = { ...this.P }, T = { ...this.T }; const h = span / n, drag = this.act === 2 ? DRAG : 0;
    for (let i = 0; i <= n; i++) { const s = sub(P, T); o.push([s.a, s.r]); P.va += drag * h; P = prop(P, h); T = prop(T, h); }
    return o;
  }
  /** The closest the craft comes to the target in the next span of seconds, coasting: distance, m, and when, s. */
  closest(span: number) { let best = Infinity, at = 0; let P = { ...this.P }, T = { ...this.T }; const h = span / 240; for (let i = 0; i <= 240; i++) { const d = range(sub(P, T)); if (d < best) { best = d; at = i * h; } P = prop(P, h); T = prop(T, h); } return { d: best, at }; }
}

// ------------------------------------------------------------------ the burn guide
/**
 * Act one's flight computer, always on: it works out a two-burn approach as the bot does, and then, each frame, what is
 * still to fly of it from where Pioneer really is: the burn to hold now (which arrows, and how much), or a coast to the
 * arrival time, or the burn that matches the target's motion on arrival. It replans when there is no plan, the aim
 * changes, or the player has flown far off it. While it says to coast far out, the scene lets time run fast.
 */
export type GuideLeg = 'drift' | 'brake' | 'close';
export type GuideStage = 'burn' | 'coast' | 'stop' | 'image' | 'report' | 'none';
export class Guide {
  stage: GuideStage = 'none'; dv = { r: 0, a: 0 }; left = 0; arrive = -1; aim = { r: 0, a: 0 };
  constructor(public g: Pursuit) {}
  /** The arrows that fly the burn now: ua and ur in −1, 0, 1, the small part of a burn left out until the big part is done. */
  keys() {
    if (this.stage !== 'burn' && this.stage !== 'stop') return { ua: 0, ur: 0 };
    const { r, a } = this.dv, m = Math.max(Math.abs(r), Math.abs(a)), tol = this.tol();
    return { ua: Math.abs(a) > Math.max(tol, m * 0.25) ? Math.sign(a) : 0, ur: Math.abs(r) > Math.max(tol, m * 0.25) ? Math.sign(r) : 0 };
  }
  /** How small a burn is not worth asking for, m/s. */
  tol() { return this.g.fine ? 0.01 : this.g.near ? 0.03 : 0.06; }
  update() {
    const g = this.g, s = g.rel, d = range(s), now = g.t;
    if (g.act !== 1 || g.over) { this.stage = 'none'; this.arrive = -1; return; }
    if (g.alert) { this.stage = 'report'; this.arrive = -1; this.want = undefined; return; }
    if (g.canImage) { this.stage = 'image'; this.arrive = -1; this.want = undefined; return; }
    const tol = this.tol();
    // a planned burn: fixed when it starts, then counted down by what the thrusters have really added
    const fixed = (st: 'burn' | 'stop', want: { r: number; a: number }) => { this.want = { ...want }; this.at = { ...g.applied }; this.dv = { ...want }; this.begin(st); };
    const counting = () => {
      if ((this.stage !== 'burn' && this.stage !== 'stop') || !this.want) return false;
      this.dv = { r: this.want.r - (g.applied.r - this.at.r), a: this.want.a - (g.applied.a - this.at.a) };
      if (Math.hypot(this.dv.r, this.dv.a) > tol && !this.turned()) return true;
      this.want = undefined; if (this.stage === 'stop') { this.arrive = -1; if (this.leg === 'brake') this.leg = 'close'; } this.stage = 'coast'; return true;
    };
    if (g.phase === 'exit') {
      // leave the zone: a prograde burn of about a metre a second lifts Pioneer above the target, and it falls behind
      this.left = 0; if (counting()) return;
      const drift = -6 * N * s.r - 3 * s.va; if (drift > -2.2) fixed('burn', { r: 0, a: (drift + 3) / 3 }); else this.stage = 'coast';
      return;
    }
    // the legs: a long drift to close the gap, two burns that stop 8 km behind, two more that stop 900 m behind
    const drift = -6 * N * s.r - 3 * s.va, gapT = drift > 0 ? (-8000 - s.a) / drift : Infinity; // the secular along-track rate, m/s, and how long it takes to close to 8 km
    const leg: GuideLeg = this.leg === 'brake' && this.arrive >= 0 ? 'brake' : d <= 30e3 ? 'close' : gapT < ORBIT * 2.2 ? 'brake' : 'drift'; // a braking leg is flown to its end
    if (leg !== this.leg) { this.arrive = -1; if (this.stage === 'stop' || this.stage === 'burn') this.stage = 'coast'; }
    this.leg = leg;
    const aim = leg === 'close' ? { r: 0, a: -900 } : { r: 0, a: -8000 };
    // a burn: start it when it is worth it, and end it when it is done or what is left points back the other way
    const steer = (dv: { r: number; a: number }, start: number) => {
      this.dv = dv; const big = Math.hypot(dv.r, dv.a);
      if (this.stage === 'burn') { if (big <= tol || this.turned()) this.stage = 'coast'; }
      else if (big > start) this.begin('burn'); else this.stage = 'coast';
    };
    if (counting()) return;
    if (leg === 'drift') {
      // far out, only the drift matters: the along-track rate that closes the gap in good time, set with → and ←
      // (an exact two-point transfer over days asks for big up and down corrections for the smallest slip). Any rate
      // from a little under the plan's to a third over it will do, since only the arrival moves; outside that, burn back to it
      if (this.arrive < 0 || now > this.arrive - ORBIT * 2) { const p = plan(s, aim, ORBIT * 3, Math.max(ORBIT * 5, Math.min(ORBIT * 38, d / 5))); if (!p) { this.stage = 'none'; return; } this.arrive = now + p.tof; }
      const want = (aim.a - s.a) / (this.arrive - now), inBand = drift > want * 0.85 && drift < want * 1.35;
      this.left = Math.min(gapT, this.arrive - now) + ORBIT * 1.5;
      steer({ r: 0, a: this.stage === 'burn' || !inBand ? (drift - want) / 3 : 0 }, 0);
      if (this.stage === 'burn' && Math.abs(drift - want) < want * 0.05) this.stage = 'coast';
      return;
    }
    // two burns to a point behind the target, as the bot flies them: the first, one correction on the way, and on arrival the
    // burn that matches the target's motion
    if (this.arrive >= 0 && now >= this.arrive) { this.left = 0; if (speed(s) > tol) fixed('stop', { r: -s.vr, a: -s.va }); else { this.arrive = -1; if (leg === 'brake') this.leg = 'close'; } return; }
    if (this.arrive < 0) {
      const p = leg === 'brake' ? plan(s, aim, ORBIT * 0.6, ORBIT * 2.2) : plan(s, aim, ORBIT * 0.9, ORBIT * 1.9); if (!p) { this.stage = 'none'; return; }
      this.arrive = now + p.tof; this.left = p.tof; this.fixedOnce = false;
      if (Math.hypot(p.dv1.r, p.dv1.a) > tol) fixed('burn', p.dv1); else this.stage = 'coast';
      return;
    }
    this.left = this.arrive - now; this.stage = 'coast'; this.dv = { r: 0, a: 0 };
    if (!this.fixedOnce && this.left < ORBIT * 1.2 && this.left > ORBIT * 0.4) {
      this.fixedOnce = true; const p = transfer(s, aim, this.left); if (p && Math.hypot(p.dv1.r, p.dv1.a) > tol * 2) fixed('burn', p.dv1);
    }
  }
  /** The burn being flown: as planned, and the thrusters' total when it started. */
  want?: { r: number; a: number }; at = { r: 0, a: 0 }; fixedOnce = false;
  /** Which part of the chase the guide is flying. */
  leg: GuideLeg = 'drift';
  /** The arrows a burn started with: it ends when what is left of it points the other way (the player let go late). */
  dir = { ua: 0, ur: 0 };
  /** How big the burn being flown was when it started, m/s (for the guide's bar). */
  total = 0;
  private begin(st: 'burn' | 'stop') { this.stage = st; this.dir = this.keys(); this.total = Math.hypot(this.dv.r, this.dv.a); }
  private turned() { const k = this.keys(); return (!k.ua && !k.ur) || (k.ua !== 0 && this.dir.ua !== 0 && k.ua !== this.dir.ua) || (k.ur !== 0 && this.dir.ur !== 0 && k.ur !== this.dir.ur); }
  /** Whether time may run fast now: coasting, and not about to arrive. */
  get warp() { return this.stage === 'coast' && (this.leg === 'drift' || this.left > ORBIT * 0.3 || this.g.phase === 'exit' || this.g.phase === 'track'); }
}

// ------------------------------------------------------------------ the bot
/**
 * Plays to three stars: plans each approach as two burns (Δv now, Δv on arrival) to a point behind the target, flies
 * the first, corrects once on the way, flies the second, takes the picture, reports each move at once, and in act two
 * keeps the hold point with puffs, looking half an orbit ahead.
 */
export class Bot {
  want = { r: 0, a: 0 }; arrive = 0; stage: 'idle' | 'go' | 'coast' | 'stop' = 'idle'; fixed = false; puffT = 0;
  /** Act two: the puffs to make this frame, (dr, da) each. */
  puffs: [number, number][] = [];
  constructor(public g: Pursuit) {}
  step(dt: number): Input {
    const g = this.g, o: Input = { ur: 0, ua: 0, warp: false, act: false }, s = g.rel; this.puffs = [];
    if (g.alert) { o.act = true; this.stage = 'idle'; return o; }
    if (g.canImage) { o.act = true; this.stage = 'idle'; return o; }
    if (g.phase === 'exit') { if (s.va < 1.1 && g.used < BUDGET) o.ua = 1; o.warp = true; return o; } // open the range: climb a little, and fall behind
    if (g.phase === 'track') { this.stage = 'idle'; return o; }
    if (g.chasing) { const d = range(s); return d > 30e3 ? this.fly(dt, { r: 0, a: -8000 }, ORBIT * 3, Math.max(ORBIT * 5, Math.min(ORBIT * 38, d / 5))) : this.fly(dt, { r: 0, a: -900 }, ORBIT * 0.9, ORBIT * 1.9); }
    if (g.phase === 'hold' || g.phase === 'away' || g.phase === 'approach') {
      // hops to the hold point: a burst of puffs to start each hop, and one to stop it when it gets there
      if (g.phase === 'away') return o;
      if (this.stage === 'coast') { if (g.t2 >= this.arrive) { this.burst(-s.vr, -s.va); this.stage = 'idle'; this.puffT = 0.4; } return o; }
      this.puffT -= dt; if (this.puffT > 0) return o;
      const f = prop(s, ORBIT * 0.35); f.va += DRAG * ORBIT * 0.35;
      const off = g.phase === 'approach' ? (speed(s) < 0.03 ? 2 : 0) : Math.max(Math.abs(f.a - HOLD.a) / (BOX.a * 0.45), Math.abs(f.r - HOLD.r) / (BOX.r * 0.45));
      const hop = g.phase === 'approach' ? ORBIT * 0.8 : ORBIT * 0.5;
      if (off > 1) { const p = transfer(s, { r: HOLD.r, a: HOLD.a + 20 }, hop); if (p) { this.burst(p.dv1.r, p.dv1.a); this.arrive = g.t2 + hop; this.stage = 'coast'; } }
      this.puffT = 0.3;
    }
    return o;
  }
  /** Two burns to a point: plan, fly the first, correct once, coast, then match the target's motion on arrival. */
  fly(dt: number, aim: { r: number; a: number }, lo: number, hi: number): Input {
    const g = this.g, s = g.rel, o: Input = { ur: 0, ua: 0, warp: false, act: false }, now = g.act === 1 ? g.t : g.t2;
    if (this.stage === 'idle') {
      const p = plan(s, aim, lo, hi); if (!p) return o;
      this.want = { ...p.dv1 }; this.arrive = now + p.tof; this.stage = 'go'; this.fixed = false;
    }
    if (this.stage === 'stop' && this.want.r === 0 && this.want.a === 0) this.want = { r: -s.vr, a: -s.va };
    if (this.stage === 'go' || this.stage === 'stop') {
      // burn along the planned change until it is spent: what is left is the plan less what the thrust has added
      const e = Math.hypot(this.want.r, this.want.a), rate = (g.fine ? DV_NEAR : DV_FAR) * dt, tol = g.fine ? 0.003 : 0.02;
      if (e < tol || g.used >= BUDGET) { this.stage = this.stage === 'go' ? 'coast' : 'idle'; this.want = { r: 0, a: 0 }; return o; }
      const k = Math.min(1, e / rate); o.ur = (this.want.r / e) * k; o.ua = (this.want.a / e) * k;
      const done = Math.min(e, rate); this.want.r -= (this.want.r / e) * done; this.want.a -= (this.want.a / e) * done; return o;
    }
    const left = this.arrive - now;
    if (!this.fixed && left < ORBIT * 1.2 && left > ORBIT * 0.4) { // one correction on the way in
      this.fixed = true; const p = transfer(s, aim, left);
      if (p && Math.hypot(p.dv1.r, p.dv1.a) > 0.02) { this.want = { ...p.dv1 }; this.stage = 'go'; return o; }
    }
    if (left <= 0) { this.want = { r: 0, a: 0 }; this.stage = 'stop'; return this.fly(dt, aim, lo, hi); } // arrive: match the target's motion
    o.warp = left > ORBIT * 0.8; return o;
  }
  /** Velocity changes in the hold are made in puffs: as many as it takes, up to max. */
  burst(dr: number, da: number, max = 400) {
    const nr = Math.round(dr / PUFF), na = Math.round(da / PUFF);
    for (let i = 0; i < Math.min(max, Math.max(Math.abs(nr), Math.abs(na))); i++) this.puffs.push([i < Math.abs(nr) ? Math.sign(nr) : 0, i < Math.abs(na) ? Math.sign(na) : 0]);
  }
}
