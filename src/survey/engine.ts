/**
 * The trail bike's engine, as sound (the open ride: scenes/Survey.ts). No recording: a small model of a four-stroke single,
 * run sample by sample in an audio worklet.
 *
 * Once in two turns of the crank the exhaust valve opens and the cylinder empties into the header pipe: a pulse of gas with
 * a sharp front and a slower tail, carrying the gas's own noise. The pipe is shut at the valve and open to the silencer, so
 * what reaches its end comes back upside down and rings the pipe (a quarter-wave: about 160 Hz and its odd multiples). The
 * silencer lets the low part through and a little of the rest, more of it the harder the engine works; its box booms near
 * 100 Hz. What is heard at the pipe's mouth is how fast that flow changes. Beside it: the air drawn in past the carburettor
 * (a growl from the airbox, and a hiss, both by how far the throttle is open), the knock of each firing through the barrel
 * and its fins, the valves' tick, the tyres on the grass and the wind, and in a slide the tyres tearing across the turf.
 *
 * No two strokes are alike: each firing's strength wanders, more at idle; with the throttle shut and the wheel driving the
 * engine it fires weakly and unevenly and now and then pops. `Revs` says what the crank is doing: locked to the back wheel
 * through five gears, ahead of it while the clutch slips pulling away, free of it in the air.
 *
 * `ENGINE_SRC` is the worklet's text (plain JavaScript, kept in a string so that it ships inside the bundle and loads from
 * a blob); `scripts` and tests can run `makeEngine` from it without a browser.
 */
import { sfxOut, type Loop } from '../audio';

export const ENGINE_SRC = `
function makeEngine(sr, opt) {
  const P = Object.assign({
    pipe: 0.0031,
    refl: 0.5,
    muff: 400,
    open: 450,
    dull: 1100,
    leak: 0.02,
    rasp: 0.6,
    jit: 0.008,
    boom: 0.5,
    intake: 1,
    mech: 1,
    amb: 1,
    skid: 1,
    vol: 1,
    solo: ''
  }, opt || {});
  const TAU = 6.283185307179586;
  let seed = 0x9e3779b9;
  const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 4294967296; };
  const gauss = () => (rnd() + rnd() + rnd() - 1.5) * 2;
  // two-pole filters: kind 0 lets the lows through, kind 1 a band (its peak at 1)
  const filt = () => ({ b0: 1, b1: 0, b2: 0, a1: 0, a2: 0, z1: 0, z2: 0 });
  const tune = (k, kind, f, q) => {
    const w = TAU * Math.min(f, 0.45 * sr) / sr, al = Math.sin(w) / (2 * q), c = Math.cos(w), a0 = 1 + al;
    if (kind === 0) { k.b0 = (1 - c) / 2 / a0; k.b1 = (1 - c) / a0; k.b2 = k.b0; } else { k.b0 = al / a0; k.b1 = 0; k.b2 = -al / a0; }
    k.a1 = -2 * c / a0; k.a2 = (1 - al) / a0; return k;
  };
  const run = (k, x) => { const y = k.b0 * x + k.z1; k.z1 = k.b1 * x - k.a1 * y + k.z2; k.z2 = k.b2 * x - k.a2 * y; return y; };
  const pole = (hz) => 1 - Math.exp(-TAU * hz / sr);
  const fall = (s) => Math.exp(-1 / (sr * s));
  // an all-pass: it keeps every pitch as loud as it was and spreads a pulse out in time, as the silencer's chambers do
  const chamber = (secs) => ({ b: new Float32Array(1024), d: Math.max(1, Math.round(sr * secs)), i: 0 });
  const pass = (a, x) => { const z = a.b[(a.i - a.d) & 1023], v = x - 0.5 * z; a.b[a.i] = v; a.i = (a.i + 1) & 1023; return z + 0.5 * v; };

  const D = Math.max(16, Math.round(sr * P.pipe)), buf = new Float32Array(2048);
  const kc = 1 - fall(0.012), kslow = 1 - fall(0.08), klp = pole(2600), knh = pole(1100), kleak = pole(3200), kkn = fall(0.0022), ktk = fall(0.0005), kgs = 1 - fall(0.3);
  const dk = sr / (TAU * 250), c1 = chamber(0.0009), c2 = chamber(0.0017), c3 = chamber(0.0029);
  const muf = filt(), boom = tune(filt(), 1, 96, 1.4), in1 = tune(filt(), 1, 205, 2.2), in2 = tune(filt(), 1, 460, 2.4), in3 = tune(filt(), 1, 1700, 0.8);
  const me1 = tune(filt(), 1, 1050, 1.4), me2 = tune(filt(), 1, 2500, 2.2), tk = tune(filt(), 1, 3400, 2), top = tune(filt(), 0, 4600, 0.7), ty = filt(), wd = tune(filt(), 0, 420, 0.6);
  const sk1 = tune(filt(), 1, 850, 0.9), sk2 = tune(filt(), 1, 2400, 1.3), kgr = pole(90);
  let wi = 0, back = 0, ph = 0.2, amp = 0, charge = 0, evo = 0.685, fired = true, knocked = true, t1 = true, t2 = true;
  let ea = 0, eb = 0, kn = 0, tke = 0, nh = 0, mPrev = 0, iPrev = 0, lkS = 0, exS = 0, tyS = 0, gust = 1, gt = 1, gc = 0;
  let rpm = 0, load = 0, on = 0, sp = 0, gr = 1, sk = 0, sg = 0, sgt = 0, sc = 0;

  // a new turn of the cycle: how hard this one fires
  const cycle = () => {
    fired = false; knocked = false; t1 = false; t2 = false;
    const over = load < 0.1 && rpm > 2400;
    let a = 0.26 + 0.74 * Math.pow(load, 0.75);
    if (over) { a = 0.3 * (0.5 + rnd()); if (rnd() < 0.05) a *= 2.2; } else a *= 1 + (0.08 + 0.1 * (1 - load)) * gauss();
    if (rpm > 8100 && rnd() < 0.45) a *= 0.08;
    amp = Math.max(0, a) * on; charge = (0.2 + 0.8 * load) * on; evo = 0.685 + P.jit * gauss();
  };

  return (out, n, rpmT, loadT, onT, spT, grT, skT) => {
    // once a block: what follows the revs and the load
    const T = 120 / Math.max(rpm, 400), td = Math.min(0.05 * T, 0.0024), tr = 0.00032 - 0.00017 * load;
    const kd = fall(td), kr = fall(tr), tp = Math.log(td / tr) * td * tr / (td - tr), qn = 1 / (Math.exp(-tp / td) - Math.exp(-tp / tr));
    tune(muf, 0, P.muff + P.open * load, 0.75); tune(ty, 1, 300 + 350 * sp, 0.8); const kdull = pole(P.dull * (1 + 0.6 * load));
    const leak = P.leak * (0.3 + 0.7 * load), rasp = P.rasp * (0.35 + 0.65 * load), r = Math.min(1, Math.max(0, (rpm - 1400) / 6000));
    const lvl = P.vol * 0.18 / (0.55 + 0.6 * r), dph = 1 / (120 * sr), solo = P.solo;
    for (let i = 0; i < n; i++) {
      rpm += (rpmT - rpm) * kc; load += (loadT - load) * kc; on += (onT - on) * kc; sp += (spT - sp) * kslow; gr += (grT - gr) * kc;
      ph += rpm * dph; if (ph >= 1) { ph -= 1; cycle(); }
      const w = rnd() * 2 - 1; nh += (w - nh) * knh; const hiss = w - nh;
      // the exhaust: the cylinder emptying into the pipe as the valve opens, then the piston pushing out the rest
      if (!fired && ph >= evo) { fired = true; ea += amp; eb += amp; }
      ea *= kd; eb *= kr;
      const q = (ea - eb) * qn, push = ph > 0.75 ? Math.sin((ph - 0.75) * 12.566370614) : 0;
      const src = q + 0.12 * amp * push + 1.6 * rasp * q * q * hiss;
      // the header pipe: what comes back from its open end comes back upside down, and duller
      back += (buf[(wi - D) & 2047] - back) * klp;
      const y = src - P.refl * back; buf[wi] = y; wi = (wi + 1) & 2047;
      // the silencer, its box, and what gets past them; then the pipe's mouth, which gives the air the flow's change
      lkS += (y - lkS) * kleak;
      const m = pass(c3, pass(c2, pass(c1, run(muf, y) + leak * lkS))) + P.boom * run(boom, y); exS += ((m - mPrev) * dk - exS) * kdull; mPrev = m; const ex = exS;
      // the intake: air drawn in while the inlet valve is open, ringing the airbox, with its hiss
      const iv = ph < 0.27 ? Math.sin(ph * 11.6355) : 0, flow = iv * iv * charge, di = (flow - iPrev) * dk; iPrev = flow;
      const ib = P.intake * (1.3 * run(in1, di) + 0.9 * run(in2, di) + 0.25 * run(in3, hiss * flow));
      // the engine itself: each firing knocking through the barrel, and the valves shutting
      if (!knocked && ph >= 0.5) { knocked = true; kn += (0.25 + 0.75 * load) * amp + 0.04 * on; }
      if (!t1 && ph >= 0.03) { t1 = true; tke += 0.5 * on; }
      if (!t2 && ph >= 0.3) { t2 = true; tke += 0.35 * on; }
      kn *= kkn; tke *= ktk;
      const mech = P.mech * (1.5 * run(me1, kn * w) + 0.5 * run(me2, kn * w) + 0.3 * run(tk, tke * w));
      let e = (solo === 'ex' ? ex : solo === 'in' ? ib : solo === 'me' ? mech : ex + ib + mech) * lvl;
      e = run(top, e / Math.sqrt(1 + e * e));
      // the tyres on the grass and the wind past the rider
      if (--gc <= 0) { gc = Math.round(sr * 0.22); gt = 0.65 + 0.7 * rnd(); }
      gust += (gt - gust) * kgs;
      const w2 = rnd() * 2 - 1; tyS += (run(ty, w2) - tyS) * 0.18; const amb = P.amb * (0.11 * sp * gr * tyS + 0.2 * sp * sp * gust * run(wd, w2));
      // a slide: the tyres tearing sideways across the turf, a rough hiss with the grit and the clods it throws up in it
      if (--sc <= 0) { sc = Math.round(sr * (0.003 + 0.02 * rnd())); sgt = rnd() < 0.25 ? 1.8 : 0.25 + 0.6 * rnd(); }
      sg += (sgt - sg) * kgr; sk += ((skT || 0) - sk) * kc;
      const skd = sk > 1e-4 ? P.skid * sk * (0.12 * run(sk1, w2) * sg + 0.05 * run(sk2, w2) + 0.24 * tyS) : 0;
      out[i] = solo === 'amb' ? amb : solo === 'skid' ? skd : solo ? e : e + amb + skd;
    }
  };
}
class BikeEngine extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return ['rpm', 'load', 'run', 'speed', 'ground', 'skid'].map((name) => ({ name, defaultValue: name === 'ground' ? 1 : 0, minValue: 0, maxValue: name === 'rpm' ? 12000 : 1, automationRate: 'k-rate' }));
  }
  constructor(o) {
    super();
    this.render = makeEngine(sampleRate, o && o.processorOptions); this.live = true;
    this.port.onmessage = (e) => { if (e.data === 'stop') this.live = false; };
  }
  process(inputs, outputs, p) {
    const o = outputs[0] && outputs[0][0];
    if (o) this.render(o, o.length, p.rpm[0], p.load[0], p.run[0], p.speed[0], p.ground[0], p.skid[0]);
    return this.live;
  }
}
registerProcessor('bike-engine', BikeEngine);
`;

const IDLE = 1450, LIMIT = 8200;
/** The crank's revs at the bike's top speed in each of the five gears, were it to reach them. Top gear is chosen so that flat out
 *  on level ground (18.5 m/s) the engine fires 41 times a second, an E: the level's score is in E minor (score.ts), and an
 *  engine droning a semitone or a tritone off the key is what a rider hears as wrong. */
const GEAR = [27000, 17500, 12600, 9600, 7200];
/** The speeds (of the top speed) at which the rider changes up out of each gear, and down into it. */
const UP = [0.233, 0.36, 0.5, 0.655], DOWN = [0.16, 0.26, 0.37, 0.52];
/**
 * What the crank is doing. `step(dt, level, speed)`: level is the throttle 0..1 (1..2: the same with the back wheel off the
 * ground; below 0: the engine is dead), speed 0..1 of the bike's top speed. The revs are the wheel's through the gear (the
 * rider changes up near 6,300 rpm, and the throttle eases for the change), with the clutch slipping below about 4 m/s; a dead
 * engine that is switched on is turned over, catches with a flare of revs and settles to its idle; in
 * the air the wheel is free: the revs climb a little over what they were at the take-off and hold there.
 */
export class Revs {
  gear = 0; rpm = 0; load = 0; run = 0; private shift = 0; private off = -1; private woke = 0;
  step(dt: number, level: number, speed: number): this {
    const air = level > 1, thr = Math.max(0, Math.min(1, air ? level - 1 : level)), sp = Math.max(0, Math.min(1, speed));
    if (level < 0) { this.rpm += (0 - this.rpm) * Math.min(1, dt / 0.16); this.load = 0; this.run = 0; this.gear = 0; this.shift = 0; return this; }
    if (!this.run) this.woke = 0;
    this.run = 1; this.woke += dt;
    // started: the engine is turned over, catches with a flare of revs, and settles
    if (this.woke < 0.45) { this.rpm += (620 - this.rpm) * Math.min(1, dt / 0.05); this.load = 0; this.gear = 0; return this; }
    const flare = this.woke < 0.8;
    if (!air) { this.off = -1; if (this.gear < 4 && sp > UP[this.gear]) { this.gear++; this.shift = 0.18; } else if (this.gear > 0 && sp < DOWN[this.gear - 1]) { this.gear--; this.shift = 0.14; } }
    this.shift = Math.max(0, this.shift - dt);
    if (air) {   // the wheel spins up, and the rider eases off: the revs climb a little over the take-off's and hold
      if (this.off < 0) this.off = this.rpm;
      const to = thr > 0.05 ? Math.min(LIMIT - 600, this.off + 1500 * thr) : Math.max(IDLE, this.off - 1800);
      this.rpm += (to - this.rpm) * Math.min(1, dt / (thr > 0.05 ? 0.22 : 0.5)); this.load = 0.35 * thr; return this;
    }
    const slip = this.gear === 0 ? IDLE + 2700 * thr * Math.max(0, 1 - sp / 0.14) : 0, want = Math.max(flare ? 2600 : IDLE, sp * GEAR[this.gear], slip);
    this.rpm += (want - this.rpm) * Math.min(1, dt / (this.shift > 0 ? 0.07 : 0.09));
    this.load = Math.max(flare ? 0.5 : 0, thr * (this.shift > 0.05 ? 0.35 : 1));
    return this;
  }
}

const loaded = new WeakMap<BaseAudioContext, Promise<void>>();
let srcUrl = '';
function load(ctx: AudioContext): Promise<void> {
  let p = loaded.get(ctx);
  if (!p) { p = ctx.audioWorklet ? ctx.audioWorklet.addModule((srcUrl ||= URL.createObjectURL(new Blob([ENGINE_SRC], { type: 'application/javascript' })))) : Promise.reject(new Error('no audio worklet')); loaded.set(ctx, p); }
  return p;
}
/**
 * The engine as the scene holds it: `set(level, speed)` each frame (level as in `Revs`), `stop()` when the ride is over. It
 * plays through the game's effects bus, so the mute button and the mix apply. Where the browser has no audio worklet the
 * bike is silent.
 */
export class BikeSound implements Loop {
  readonly revs = new Revs();
  private ctx: AudioContext; private g: GainNode; private node?: AudioWorkletNode; private last: number; private gone = false;
  constructor() {
    const { ctx, bus } = sfxOut(); this.ctx = ctx; this.last = ctx.currentTime; this.g = ctx.createGain(); this.g.gain.value = 0; this.g.connect(bus);
    load(ctx).then(() => {
      if (this.gone) return;
      this.node = new AudioWorkletNode(ctx, 'bike-engine', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [1] }); this.node.connect(this.g); this.g.gain.setTargetAtTime(1, ctx.currentTime, 0.05);
    }).catch(() => { /* no worklet here: a silent bike */ });
  }
  /** `skid`: how hard the tyres are sliding across the ground (0 to 1). */
  set(level: number, speed = 0, skid = 0) {
    const n = this.ctx.currentTime, r = this.revs.step(Math.min(0.1, Math.max(0, n - this.last)), level, speed); this.last = n;
    if (!this.node) return;
    const P = this.node.parameters, put = (k: string, v: number, tc: number) => P.get(k)?.setTargetAtTime(v, n, tc);
    put('rpm', r.rpm, 0.02); put('load', r.load, 0.02); put('run', r.run, 0.03); put('speed', Math.min(1, Math.abs(speed)), 0.08); put('ground', level > 1 ? 0 : 1, 0.03); put('skid', skid, 0.04);
  }
  stop() {
    if (this.gone) return; this.gone = true;
    const n = this.ctx.currentTime; this.g.gain.setTargetAtTime(0, n, 0.05);
    setTimeout(() => { this.node?.port.postMessage('stop'); this.node?.disconnect(); this.g.disconnect(); }, 500);
  }
}
