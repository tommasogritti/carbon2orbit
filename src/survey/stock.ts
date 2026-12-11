// The stock on the open ride's pasture: mobs of sheep and herds of beef cattle, each a group that does things together. A group
// grazes a patch, every animal in her own place in it, biting, taking a step or two, looking up, and some lying down. Every minute
// or two one of them sets off for new grass and the rest come after her, one by one, in loose strings. When the bike comes they
// lift their heads and draw together; when it is going to pass close they run off its line, the nearest first, each on the side
// she is on and never across it; then they stop, look back, and come together again. (The design, and the numbers it was tried
// with, are in the spec, §10.30.) Nothing here knows about Phaser or the renderer, and every draw is from a group's own seed.
import { at, heightAt, type Land } from './land';
import { girth, propAt, solid, type Props } from './props';

/** What she is at: biting, taking a step as she grazes, standing with her head up, lying, walking, trotting, running. */
type Act = 'bite' | 'step' | 'stand' | 'lie' | 'walk' | 'trot' | 'run';
/** A head of stock: `kind` 0 a sheep, 1 an Angus cow, 2 a black baldy (Angus by Hereford), 3 a Hereford. */
export interface Beast {
  x: number; z: number; hd: number; v: number; kind: number;
  /** For the picture: her place in her stride (cycles), her gait (0 standing, 1 walking, 2 trotting, 3 galloping), how high her
   *  head is (0 grazing, 1 looking), how far she is down (0 standing, 1 lying), her size (1 the breed's), and a number of her own. */
  step: number; gait: number; head: number; lie: number; size: number; seed: number;
  act: Act;
  /** Which group she is of. */
  of: number;
  /** Her place in the group (m from its middle); how long she is at this (s), and how long before she takes notice (s); the side
   *  of the bike's line she runs to; how quick she is; the way she steps as she grazes. */
  ox: number; oz: number; tm: number; wait: number; side: number; pace: number; ca: number;
}
/** What a group is at: grazing, on the way to new grass, heads up at the bike, running from it, and stopped, looking back. */
const GRAZE = 0, MOVE = 1, ALERT = 2, FLIGHT = 3, LOOK = 4;
interface Group {
  cow: boolean; hx: number; hz: number;   // where its ground is
  ax: number; az: number; way: number;    // where it grazes now, and the way it drifts as it does
  mode: number; tm: number; next: number; side: number; open: number; rnd: () => number; a: Beast[];
}
/** The bike, as the stock sees it: where it is, the way it is going, and how fast. */
export interface Rider { x: number; z: number; crs: number; v: number; air: boolean; down: boolean }

/**
 * How sheep go, then cattle. Distances in metres, times in seconds, speeds in m/s, turns in rad/s.
 * gap: between neighbours grazing; bunch: drawn together; body: the room each keeps. creep, walk, trot, run and acc: how fast, and
 * how fast she gets there. turn: grazing, walking, running. drift: of the whole group as it grazes. home: how far it strays.
 * alert: how near a bike that is coming lifts their heads. off: they go when it will be with them in this many seconds, if it
 * would pass within `miss` of the group, or whenever it is `near` it. hit: how close is into one.
 */
const K = [
  { gap: 3.5, bunch: 1.8, body: 0.9, creep: 0.25, walk: 1.1, trot: 2.6, run: 6.5, acc: 5, turn: [1.5, 2.5, 5], drift: 0.06, home: 28, alert: 110, off: 3, miss: 12, near: 9, hit: 1.1, react: [0.1, 0.45], look: [5, 9], lies: 0.12, rise: 0.8 },
  { gap: 5.5, bunch: 2.8, body: 1.9, creep: 0.2, walk: 1.1, trot: 3.4, run: 5.5, acc: 3, turn: [1.2, 1.8, 3], drift: 0.04, home: 34, alert: 80, off: 4, miss: 9, near: 8, hit: 1.7, react: [0.3, 0.8], look: [6, 12], lies: 0.16, rise: 1.3 },
];
const TAU = Math.PI * 2, clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const wrap = (a: number) => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };
const to = (x: number, z: number, tx: number, tz: number) => Math.atan2(tx - x, -(tz - z));
function rng(seed: number) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** How far she goes in one stride (m), at a speed: longer the faster, so her feet do not race. */
export const stride = (cow: boolean, v: number) => (cow ? 1.2 + 0.2 * v : 0.6 + 0.19 * v);

export class Stock {
  all: Beast[] = []; private groups: Group[] = [];
  constructor(private L: Land, private props: Props, flocks: [number, number, number][] = [], herds: [number, number, number][] = []) {
    flocks.forEach((f, i) => this.group(f, false, i)); herds.forEach((h, i) => this.group(h, true, i));
  }
  private group([hx, hz, n]: [number, number, number], cow: boolean, i: number) {
    const k = K[cow ? 1 : 0], rnd = rng((cow ? 19300601 : 20150601) + 7919 * (i + 1));
    const g: Group = { cow, hx, hz, ax: hx, az: hz, way: rnd() * TAU, mode: GRAZE, tm: 0, next: 25 + 100 * rnd(), side: rnd() < 0.5 ? 1 : -1, open: 1, rnd, a: [] };
    for (let j = 0; j < n; j++) {
      const b = rnd(), lie = rnd() < k.lies, q: Beast = { x: hx, z: hz, hd: g.way + (rnd() - 0.5) * 1.8, v: 0, kind: !cow ? 0 : b < 0.55 ? 1 : b < 0.85 ? 2 : 3, step: rnd(), gait: 0, head: lie ? 0.8 : 0, lie: lie ? 1 : 0,
        size: cow ? 0.9 + 0.18 * rnd() : 0.92 + 0.16 * rnd(), seed: Math.floor(rnd() * 64), act: lie ? 'lie' : 'bite', of: this.groups.length, ox: 0, oz: 0, tm: lie ? 20 + 90 * rnd() : 5 * rnd(), wait: 0, side: 0, pace: 0.85 + 0.3 * rnd(), ca: 0 };
      this.place(g, q, n); q.x += q.ox; q.z += q.oz; g.a.push(q); this.all.push(q);
    }
    this.groups.push(g);
  }
  /** A place of her own in the group: anywhere in it, but not on top of another's. */
  private place(g: Group, q: Beast, n: number) {
    const gap = K[g.cow ? 1 : 0].gap, R = gap * 0.75 * Math.sqrt(n);
    for (let t = 0; t < 60; t++) { const an = g.rnd() * TAU, r = R * Math.sqrt(g.rnd()); q.ox = Math.cos(an) * r; q.oz = Math.sin(an) * r; if (g.a.every((o) => o === q || Math.hypot(o.ox - q.ox, o.oz - q.oz) >= 0.7 * gap)) break; }
  }
  /** Ground she can step onto from where she is: dry, back from the edge, not too steep, and nothing standing there. */
  private can(x: number, z: number, q: Beast, d: number) {
    const [h, coast] = at(this.L, x, z); if (h <= 2 || coast <= 25 || Math.abs(h - heightAt(this.L, q.x, q.z)) >= 0.9 * d + 0.01) return false;
    const [k, px, pz, ps] = propAt(this.props, x, z); return !(k > 0 && Math.hypot(px - x, pz - z) < girth(k, ps) * (solid(k) ? 1 : 0.6) + 0.3);
  }
  /** On by dt. Says which of them the bike ran into, if it did. */
  step(dt: number, b: Rider): Beast | undefined { let hit: Beast | undefined; for (const g of this.groups) hit = this.on(g, dt, b) || hit; return hit; }

  private on(g: Group, dt: number, b: Rider): Beast | undefined {
    const k = K[g.cow ? 1 : 0], a = g.a, n = a.length, rnd = g.rnd, far = (q: Beast) => Math.hypot(q.x - b.x, q.z - b.z); if (!n) return;
    let cx = 0, cz = 0, rad = 0; for (const q of a) { cx += q.x / n; cz += q.z / n; } for (const q of a) rad = Math.max(rad, Math.hypot(q.x - cx, q.z - cz));
    // ---- the bike: (fx, fz) the way it is going, (rx, rz) to its right; how far on the group is (A), how far to the side (S), how far off (D)
    const v = Math.abs(b.v), moving = v > 1.5 && !b.down, fx = Math.sin(b.crs), fz = -Math.cos(b.crs), rx = -fz, rz = fx;
    const A = (cx - b.x) * fx + (cz - b.z) * fz, S = (cx - b.x) * rx + (cz - b.z) * rz, D = Math.hypot(cx - b.x, cz - b.z);
    const threat = moving && A > -(rad + 6) && (((A - rad) / v < k.off && Math.abs(S) < k.miss + rad) || D < k.near + rad);
    // ---- what the group is at
    g.tm -= dt;
    if (threat) {
      if (g.mode !== FLIGHT) { g.mode = FLIGHT; if (Math.abs(S) > 1) g.side = Math.sign(S); a.slice().sort((p, q) => far(p) - far(q)).forEach((q, i) => { q.wait = k.react[0] + (k.react[1] - k.react[0]) * rnd() + i * 0.07; q.side = 0; }); }
      g.tm = 1.2;
    } else if (g.mode === FLIGHT) { if (g.tm < 0) { g.mode = LOOK; g.tm = k.look[0] + (k.look[1] - k.look[0]) * rnd(); g.ax = cx; g.az = cz; } }
    else if (moving && D < k.alert && A > 0 && g.mode < ALERT) { g.mode = ALERT; for (const q of a) q.wait = 0.2 + 1.3 * rnd(); }
    else if (g.mode === ALERT && (!moving || D > k.alert + 20 || A < -20)) { g.mode = LOOK; g.tm = 3 + 3 * rnd(); }
    else if (g.mode === LOOK && g.tm < 0) {   // back to grazing where they stopped, or toward their own ground if they were driven off it
      const d = Math.hypot(g.hx - g.ax, g.hz - g.az), u = d > k.home ? (d - k.home * 0.5) / d : 0; this.setOff(g, g.ax + (g.hx - g.ax) * u, g.az + (g.hz - g.az) * u);
    } else if (g.mode === GRAZE && (g.next -= dt) < 0) {
      g.next = 70 + 90 * rnd();
      for (let t = 0; t < 6; t++) {   // on to new grass: ahead of them if it is good there, and not far from their ground
        const an = g.way + (rnd() - 0.5) * 1.6 + t * 1.05, r = 18 + 17 * rnd(), x = g.ax + Math.sin(an) * r, z = g.az - Math.cos(an) * r, [h, coast, grow] = at(this.L, x, z);
        if (Math.hypot(x - g.hx, z - g.hz) < k.home && h > 3 && coast > 60 && grow < 0.3) { g.way = an; this.setOff(g, x, z); break; } }
    } else if (g.mode === MOVE && (g.tm < 0 || a.every((q) => Math.hypot(g.ax + q.ox * g.open - q.x, g.az + q.oz * g.open - q.z) < k.gap * 0.6))) g.mode = GRAZE;
    // how open they stand: drawn together at once, spread out again slowly as they graze
    const want = g.mode >= ALERT ? k.bunch / k.gap : 1; g.open += (want - g.open) * (1 - Math.exp(-dt / (want < g.open ? 0.8 : 12)));
    if (g.mode === GRAZE) {
      g.ax += Math.sin(g.way) * k.drift * dt; g.az -= Math.cos(g.way) * k.drift * dt;
      if (Math.hypot(g.ax - g.hx, g.az - g.hz) > k.home * 0.6) g.way = wrap(g.way + clamp(wrap(to(g.ax, g.az, g.hx, g.hz) - g.way), -0.05 * dt, 0.05 * dt));
    } else if (g.mode === ALERT || g.mode === FLIGHT) { g.ax = cx; g.az = cz; }
    // ---- and what each of them does about it
    let hit: Beast | undefined;
    a.forEach((q, i) => {
      const tx = g.ax + q.ox * g.open, tz = g.az + q.oz * g.open, dT = Math.hypot(tx - q.x, tz - q.z); q.wait -= dt; q.tm -= dt;
      let wx = 0, wz = 0, sp = 0, turn = k.turn[0], face: number | undefined; const go = (x: number, z: number, s: number, act: Act) => { wx = x; wz = z; sp = s; q.act = act; };
      const graze = () => {
        if (q.act === 'lie' && q.tm > 0) return;
        if (q.act === 'walk' || q.act === 'trot' || q.act === 'run' || q.tm < 0) { const u = rnd(), back = dT > 0.35 * k.gap;
          if (q.act === 'lie') { q.act = 'stand'; q.tm = 2 + 3 * rnd(); } else if (u < k.lies * 0.045) { q.act = 'lie'; q.tm = 40 + 90 * rnd(); } else if (u < 0.09) { q.act = 'stand'; q.tm = 2 + 3 * rnd(); }
          else if (back || u < 0.5) { q.act = 'step'; q.tm = 1 + 1.5 * rnd(); q.ca = back ? to(q.x, q.z, tx, tz) + (rnd() - 0.5) * 0.6 : g.way + (rnd() - 0.5) * 1.6; } else { q.act = 'bite'; q.tm = 2 + 4 * rnd(); } }
        if (q.act === 'step') { wx = Math.sin(q.ca); wz = -Math.cos(q.ca); sp = k.creep * q.pace; }
      };
      if (g.mode === FLIGHT && q.wait <= 0) {   // off its line, on the side she is on, and in with the others there; no part of it toward the line
        const li = (q.x - b.x) * rx + (q.z - b.z) * rz, ai = (q.x - b.x) * fx + (q.z - b.z) * fz;
        if (!q.side) q.side = Math.abs(li) > 2 ? Math.sign(li) : g.side; if (li * q.side < -0.5) q.side = Math.sign(li);
        let sx = 0, sz = 0, c = 0; for (const o of a) if (o.side === q.side) { sx += o.x; sz += o.z; c++; } sx = sx / c - q.x; sz = sz / c - q.z; const sl = Math.hypot(sx, sz) || 1;
        let x = rx * q.side + fx * 0.35 + (0.3 * sx) / sl, z = rz * q.side + fz * 0.35 + (0.3 * sz) / sl; const back = -(x * rx + z * rz) * q.side; if (back > 0) { x += rx * q.side * back; z += rz * q.side * back; }
        const easy = Math.abs(li) > k.miss + 5 || (g.cow && far(q) > 18 && ai / Math.max(v, 1) > 1.6); go(x, z, (easy ? k.trot : k.run) * q.pace, easy ? 'trot' : 'run'); turn = k.turn[2];
      } else if (g.mode >= ALERT) {   // heads up, facing the bike, and in closer to the rest
        if (q.wait <= 0 && g.mode !== FLIGHT && dT > k.bunch * 0.8) { go(tx - q.x, tz - q.z, k.walk * q.pace, 'walk'); turn = k.turn[1]; }
        else if (q.wait <= 0 || g.mode === FLIGHT) { face = to(q.x, q.z, b.x, b.z); q.act = 'stand'; }
      } else if (g.mode === MOVE && q.wait <= 0 && dT > 0.35 * k.gap) {   // after the one in front until they are nearly there, then to her own place: they string out
        let x = (tx - q.x) / dT, z = (tz - q.z) / dT; const o = a[i - 1];
        if (o && dT > 7) { const ox = o.x - q.x, oz = o.z - q.z, od = Math.hypot(ox, oz); if (od > 1.6 * k.body && ox * x + oz * z > 0) { x += (1.1 * ox) / od; z += (1.1 * oz) / od; } }
        const s = 0.3 * Math.sin(q.seed + g.tm * 0.5); go(x - z * s, z + x * s, k.walk * q.pace * (dT > 14 ? 1.3 : 1), 'walk'); turn = k.turn[1];
      } else if (g.mode === GRAZE && q.act !== 'lie' && dT > 2 * k.gap) { go(tx - q.x, tz - q.z, k.walk * q.pace, 'walk'); turn = k.turn[1]; }   // left behind: she catches up
      else graze();
      // room between them: she keeps wide of the others as she goes, and two that are touching shoulder each other apart
      for (const o of a) { if (o === q) continue; const dx = q.x - o.x, dz = q.z - o.z, d = Math.hypot(dx, dz), need = k.body * (sp > 1.4 ? 1.1 : 1.5); if (d >= need || d < 1e-3) continue;
        if (d < 0.9 * k.body && q.act !== 'lie') { const s = Math.min(0.9 * k.body - d, 0.7 * dt), x = q.x + (dx / d) * s, z = q.z + (dz / d) * s; if (this.can(x, z, q, s)) { q.x = x; q.z = z; } }
        if (sp > 0) { const l = Math.hypot(wx, wz) || 1, p = (1.5 * (need - d)) / need / d; wx = wx / l + dx * p; wz = wz / l + dz * p; } }
      // up first, if she was lying; then round to the way she is going, slower the further she has to turn
      q.lie = clamp(q.lie + (q.act === 'lie' ? dt / 2 : -dt / k.rise), 0, 1); if (q.lie > 0.25) sp = 0;
      const turnTo = sp > 0 ? Math.atan2(wx, -wz) : q.lie > 0.25 ? undefined : face;
      if (turnTo !== undefined) { const e = wrap(turnTo - q.hd); q.hd = wrap(q.hd + clamp(e, -turn * dt, turn * dt)); sp *= Math.max(0.15, Math.cos(e)); }
      q.v += clamp(sp - q.v, -1.5 * k.acc * dt, k.acc * dt);
      if (q.v > 0.01) { let gone = false;
        for (const off of [0, 0.9, -0.9]) {   // straight on, or round what is in the way (running, never nearer the bike's line)
          const d = q.v * dt, x = q.x + Math.sin(q.hd + off) * d, z = q.z - Math.cos(q.hd + off) * d;
          if (off && g.mode === FLIGHT && Math.abs((x - b.x) * rx + (z - b.z) * rz) < Math.abs((q.x - b.x) * rx + (q.z - b.z) * rz)) continue;
          if (this.can(x, z, q, d)) { q.x = x; q.z = z; q.hd = wrap(q.hd + off * Math.min(1, dt * 6)); gone = true; break; } }
        if (gone) q.step = (q.step + (q.v * dt) / stride(g.cow, q.v)) % 1; else q.v = 0;
      }
      // how she holds herself: eased, so nothing about her jumps
      const gait = q.v < 0.02 ? 0 : q.v < k.walk * 1.5 ? Math.min(1, 0.35 + q.v / k.walk) : q.v < k.trot * 1.25 ? 2 : 3; q.gait += (gait - q.gait) * Math.min(1, dt * 5);
      const head = q.act === 'bite' || q.act === 'step' ? 0 : q.act === 'walk' ? 0.55 : q.act === 'lie' ? 0.8 : q.act === 'run' ? 0.8 : 1; q.head += (head - q.head) * Math.min(1, dt * (head > q.head ? 4.5 : 2));
      if (far(q) < k.hit && v > 8 && !b.air && !b.down) hit = q;
    });
    return hit;
  }
  /** To another place: one leads off, and the others take it up from her, the nearest first. Their places in the group shift as they go. */
  private setOff(g: Group, x: number, z: number) {
    const k = K[g.cow ? 1 : 0], far = (q: Beast) => Math.hypot(x - q.x, z - q.z), rnd = g.rnd; g.ax = x; g.az = z; g.mode = MOVE; g.tm = 75;
    g.a.sort((p, q) => far(p) - far(q)); const first = g.a[0], t = (rnd() - 0.5) * 1.4, c = Math.cos(t), s = Math.sin(t);
    for (const q of g.a) { const ox = q.ox * c - q.oz * s + (rnd() - 0.5) * 0.6 * k.gap, oz = q.ox * s + q.oz * c + (rnd() - 0.5) * 0.6 * k.gap;
      if (g.a.every((o) => o === q || Math.hypot(o.ox - ox, o.oz - oz) > 0.6 * k.gap)) { q.ox = ox; q.oz = oz; } }
    for (const q of g.a) q.wait = q === first ? 0 : 0.6 + Math.hypot(q.x - first.x, q.z - first.z) * 0.35 * (0.7 + 0.6 * rnd()) + (q.act === 'lie' ? 2 + 5 * rnd() : 0);
  }
}
