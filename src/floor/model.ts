// Feed the Line: the rules (docs/PROJECT_SPEC.md, the `floor` mechanic). No Phaser here, so node runs it (npm run floor).
// One tug on a floor of straight lanes, one thing in its hands. Stations turn what they are fed into parts; the line in
// the middle takes the parts in build order. Metres: x to the right along the line, z towards the camera.
export interface Stop { id: string; at: [number, number]; kind: 'source' | 'work' | 'line'; name: string; gives?: string; takes?: string; time?: number; /** how many deliveries a work station needs before it starts (1) */ count?: number }
export interface FloorSpec {
  lanes: [number, number, number, number][];              // x0, z0, x1, z1: each along x or along z
  stops: Stop[]; start: [number, number];
  items: Record<string, { name: string; long?: boolean }>;
  build: string[]; on: number[]; ahead: number;           // what the line takes, in order; what each bolts onto (its place in the build, -1 nothing); how many of the next it will take now (one that comes before what it bolts onto waits beside the line)
  speed: number; slow: number; shift: number; three: number; // m/s empty or with a small load, m/s with a long one; the shift and the three-star mark (s)
  tour?: { at: number; dur: number; box: [number, number, number, number] }; // the visitors crossing a lane: when, how long, where (x0, z0, x1, z1)
}
export interface Station { stop: Stop; in: number; left: number; out: number; made: number; flash: number }
export interface In { x: number; z: number; a: boolean }
export interface Ev { k: 'pick' | 'drop' | 'back' | 'deny' | 'start' | 'ready' | 'fit' | 'wait' | 'tour' | 'done'; id: string; item?: string }
const REACH = 1.6, EPS = 1e-6;

export class FloorModel {
  t = 0; x: number; z: number; v = 0; dir: [number, number] = [1, 0]; head = 0; carry = ''; from = '';
  st: Record<string, Station> = {}; fitted: boolean[]; done = false; ev: Ev[] = []; /** Which parts of the build have been fitted, in the order they were. */ order: number[] = [];
  /** Which parts of the build have been delivered to the line, and when and from where each was fitted (for the picture). */ given: boolean[]; fitAt: { t: number; x: number; z: number; slot: number }[] = [];
  /** Which one of its kind the tug carries (0 the first made: stage one); how far the tug has pulled ahead of a load it tows (m). */ cn = 0; hitch = 0;
  /** The shift ten times a second (the tug: x, z, heading; how many parts are fitted; what it carries and which; each station's seconds left, waiting, ready, made), for the replay. */
  log: { x: number; z: number; h: number; n: number; c: string; cn: number; st: Record<string, [number, number, number, number]> }[] = [];
  private toured = false;
  constructor(readonly sp: FloorSpec) {
    [this.x, this.z] = sp.start; this.fitted = sp.build.map(() => false); this.given = sp.build.map(() => false);
    for (const s of sp.stops) this.st[s.id] = { stop: s, in: 0, left: 0, out: 0, made: 0, flash: 0 };
  }
  // ---------------------------------------------------------------- what is wanted
  /** The parts the line will take now: the next few of the build that are not fitted. */
  wanted(): number[] { return this.sp.build.map((_, i) => i).filter((i) => !this.given[i]).slice(0, this.sp.ahead); }
  wants(): string[] { return this.wanted().map((i) => this.sp.build[i]); }
  need(item: string) { return this.sp.build.filter((b, i) => b === item && !this.given[i]).length; }
  /** How many of a thing the rest of the build still calls for that nothing on the floor is already turning into. */
  short(item: string): number {
    const held = (it: string) => (this.carry === it ? 1 : 0);
    const maker = this.sp.stops.find((s) => s.kind === 'work' && s.takes === item);
    if (!maker) return this.need(item) - held(item);
    const s = this.st[maker.id], n = maker.count || 1;
    return (this.short(maker.gives!) - (s.left > 0 ? 1 : 0) - s.out) * n - s.in - held(item);
  }
  takes(s: Stop, item: string): boolean {
    if (!item) return false;
    if (s.kind === 'line') return this.wants().includes(item);
    return s.kind === 'work' && s.takes === item && this.st[s.id].in < (s.count || 1) && this.short(item) + (this.carry === item ? 1 : 0) > 0;
  }
  /** Is there something to collect here? A source keeps only as much as the build still needs. */
  has(s: Stop): boolean { return s.kind === 'source' ? this.short(s.gives!) > 0 : this.st[s.id].out > 0; }
  /** A station's verdict: what its tag says. */
  state(s: Stop): 'wants' | 'working' | 'ready' | 'full' | 'idle' {
    const q = this.st[s.id];
    if (s.kind === 'line') return this.done ? 'idle' : 'wants';
    if (s.kind === 'source') return this.has(s) ? 'ready' : 'idle';
    if (q.out > 0) return q.in >= (s.count || 1) ? 'full' : 'ready';
    if (q.left > 0) return 'working';
    return this.short(s.takes!) + (this.carry === s.takes ? 1 : 0) > 0 ? 'wants' : 'idle';
  }
  // ---------------------------------------------------------------- the lanes
  private on(l: [number, number, number, number], x: number, z: number, r = 0.05) { return x >= Math.min(l[0], l[2]) - r && x <= Math.max(l[0], l[2]) + r && z >= Math.min(l[1], l[3]) - r && z <= Math.max(l[1], l[3]) + r; }
  /** How far the tug can go from a point one way along the lanes. */
  room(x: number, z: number, dx: number, dz: number): number {
    if (dz && this.long()) return 0;   // a stage is too long for the corners: it keeps to the lane it is on
    let far = 0; for (const l of this.sp.lanes) { const alongX = l[1] === l[3]; if (alongX !== (dx !== 0) || !this.on(l, x, z)) continue;
      far = Math.max(far, dx ? (dx > 0 ? Math.max(l[0], l[2]) - x : x - Math.min(l[0], l[2])) : dz > 0 ? Math.max(l[1], l[3]) - z : z - Math.min(l[1], l[3])); }
    return far;
  }
  /** The nearest place on this lane where the tug could turn the way asked, as a signed distance along it (the way it is going first). */
  private turnAt(wx: number, wz: number): number | undefined {
    const along = this.dir[0] !== 0; let best: number | undefined, cost = 1e9;
    for (const l of this.sp.lanes) { const lx = l[1] === l[3]; if (lx === along) continue;
      const jx = along ? l[0] : this.x, jz = along ? this.z : l[1]; if (!this.on(l, jx, jz)) continue;
      if (this.room(jx, jz, wx, wz) < 0.2) continue;
      const d = along ? jx - this.x : jz - this.z, s = Math.sign(d) || 1; if (this.room(this.x, this.z, along ? s : 0, along ? 0 : s) < Math.abs(d) - 0.05) continue;
      const c = Math.abs(d) + (d * (along ? this.dir[0] : this.dir[1]) < 0 ? 6 : 0); if (c < cost) { cost = c; best = d; } }
    return best;
  }
  blocked(x: number, z: number) { const q = this.sp.tour; if (!q || this.t < q.at || this.t > q.at + q.dur) return false; const [a, b, c, d] = q.box; return x > a && x < c && z > b && z < d; }
  /** Is it towing something too long for the corners? (Only the first of a long kind is: stage two is short.) */
  long() { return !!this.sp.items[this.carry]?.long && this.cn === 0; }
  /** How many parts the stations have finished so far. */
  made() { return Object.values(this.st).reduce((a, q) => a + q.made, 0); }
  tows() { return !!this.sp.items[this.carry]?.long; }
  /** The stop in reach of the tug, if any (the one that matters most, where two are). */
  near(): Stop | undefined {
    let b: Stop | undefined, bd = REACH; for (const s of this.sp.stops) { const d = Math.hypot(s.at[0] - this.x, s.at[1] - this.z); if (d < bd) { bd = d; b = s; } } return b;
  }
  // ---------------------------------------------------------------- a step
  step(dt: number, i: In) {
    if (this.done) return; this.t += dt;
    this.drive(dt, i.x, i.z); if (i.a) this.act();
    for (const s of this.sp.stops) { const q = this.st[s.id]; q.flash = Math.max(0, q.flash - dt); if (s.kind !== 'work') continue;
      if (q.left > 0) { q.left -= dt; if (q.left <= 0) { q.left = 0; q.out++; q.made++; q.flash = 1; this.ev.push({ k: 'ready', id: s.id, item: s.gives }); } }
      if (q.left <= 0 && q.in >= (s.count || 1) && q.out === 0) { q.in -= s.count || 1; q.left = s.time!; q.flash = 1; this.ev.push({ k: 'start', id: s.id }); } }
    if (this.sp.tour && !this.toured && this.t >= this.sp.tour.at) { this.toured = true; this.ev.push({ k: 'tour', id: '' }); }
    while (this.log.length <= this.t * 10) this.log.push({ x: this.x, z: this.z, h: this.head, n: this.fitted.filter(Boolean).length, c: this.carry, cn: this.cn, st: Object.fromEntries(this.sp.stops.filter((s) => s.kind === 'work').map((s) => { const q = this.st[s.id]; return [s.id, [q.left, q.in, q.out, q.made]]; })) });
    const pull = this.tows() ? (this.long() ? 6.9 : 2.5) : 0; this.hitch += (pull - this.hitch) * Math.min(1, dt * 4);
  }
  private drive(dt: number, ix: number, iz: number) {
    const top = this.long() ? this.sp.slow : this.tows() ? (this.sp.slow + this.sp.speed) / 2 : this.sp.speed; let go: [number, number] | undefined;
    if (ix && iz) { if (this.dir[0]) { if (this.room(this.x, this.z, 0, iz) > 0.05) ix = 0; else iz = 0; } else if (this.room(this.x, this.z, ix, 0) > 0.05) iz = 0; else ix = 0; }   // two arrows: take the turning when it comes, keep on till then
    let cap = Infinity;
    if (ix || iz) {
      const r = this.room(this.x, this.z, ix, iz);
      if (r > EPS) { go = [ix, iz]; cap = r; }
      else if ((ix !== 0) !== (this.dir[0] !== 0)) { const d = this.turnAt(ix, iz); if (d !== undefined && Math.abs(d) > EPS) { const s = Math.sign(d); go = this.dir[0] ? [s, 0] : [0, s]; cap = Math.abs(d); } }   // no way through here: on to the nearest turning
    }
    if (go) {
      if (go[0] !== this.dir[0] || go[1] !== this.dir[1]) { this.v *= go[0] === -this.dir[0] && go[1] === -this.dir[1] ? 0 : this.long() ? 0.25 : 0.6; this.dir = go; }
      this.v = Math.min(top, this.v + dt * (this.long() ? 4 : 12));
    } else this.v = Math.max(0, this.v - dt * 22);
    let d = Math.min(this.v * dt, go ? cap : this.room(this.x, this.z, this.dir[0], this.dir[1]));
    if (this.blocked(this.x + this.dir[0] * (d + 1.2), this.z + this.dir[1] * (d + 1.2)) && !this.blocked(this.x, this.z)) { d = 0; this.v = 0; }
    this.x += this.dir[0] * d; this.z += this.dir[1] * d;
    const want = Math.atan2(this.dir[1], this.dir[0]); let a = want - this.head; a = Math.atan2(Math.sin(a), Math.cos(a)); this.head += a * Math.min(1, dt * (this.long() ? 4 : 11));
  }
  act() {
    const s = this.near(); if (!s) { this.ev.push({ k: 'deny', id: '' }); return; } const q = this.st[s.id];
    if (this.carry) {
      const it = this.carry;
      if (this.takes(s, it)) {
        this.carry = ''; q.flash = 1;
        if (s.kind === 'line') { const i = this.sp.build.findIndex((b, k) => b === it && !this.given[k]); this.given[i] = true; this.fitAt[i] = { t: this.t, x: this.x, z: this.z, slot: -1 }; this.fit(i, s.id); if (this.fitted.every(Boolean)) { this.done = true; this.ev.push({ k: 'done', id: s.id }); } }
        else { q.in++; this.ev.push({ k: 'drop', id: s.id, item: it }); }
      } else if (s.gives === it && (s.kind === 'source' || q.out === 0)) { this.carry = ''; if (s.kind === 'work') q.out++; this.ev.push({ k: 'back', id: s.id, item: it }); }   // put back where it came from
      else this.ev.push({ k: 'deny', id: s.id, item: it });
    } else if (this.has(s)) { this.carry = s.gives!; this.from = s.id; this.cn = 0; if (s.kind === 'work') { q.out--; this.cn = Math.max(0, q.made - q.out - 1); } q.flash = 1; this.ev.push({ k: 'pick', id: s.id, item: s.gives }); }
    else this.ev.push({ k: 'deny', id: s.id });
  }
  /** Bolt a delivered part on, and whatever was waiting for it; a part with nothing to bolt onto yet waits beside the line. */
  private fit(i: number, id: string) {
    const on = this.sp.on[i], it = this.sp.build[i];
    if (on >= 0 && !this.fitted[on]) { const used = this.fitAt.filter((f, k) => f && k !== i && this.given[k] && !this.fitted[k]).map((f) => f.slot); let q = 0; while (used.includes(q)) q++; this.fitAt[i].slot = q; this.ev.push({ k: 'wait', id, item: it }); return; }
    this.fitted[i] = true; this.fitAt[i].t = this.t; this.order.push(i); this.ev.push({ k: 'fit', id, item: it });
    let j = 0; this.sp.on.forEach((o, k) => { if (o === i && this.given[k] && !this.fitted[k]) { this.fit(k, id); this.fitAt[k].t = this.t + (this.sp.items[it].long ? 1.9 : 1) + 0.35 * j++; } });   // (they follow one after another, once it is in its place)
  }
  stars() { return !this.done ? 0 : this.t <= this.sp.three ? 3 : this.t <= this.sp.shift ? 2 : 1; }
  // ---------------------------------------------------------------- the way there, and the plan
  /** The shortest way over the lanes from the tug to a place: the corners, the place last. */
  path(to: [number, number]): [number, number][] {
    const xs = [...new Set([this.x, to[0], ...this.sp.lanes.flatMap((l) => [l[0], l[2]])])], zs = [...new Set([this.z, to[1], ...this.sp.lanes.flatMap((l) => [l[1], l[3]])])];
    const pts = xs.flatMap((x) => zs.map((z) => [x, z] as [number, number])).filter(([x, z]) => this.sp.lanes.some((l) => this.on(l, x, z)));
    const at = (x: number, z: number) => pts.findIndex((p) => Math.abs(p[0] - x) < 0.06 && Math.abs(p[1] - z) < 0.06);
    const a = at(this.x, this.z), b = at(...to), dist = pts.map(() => Infinity), prev = pts.map(() => -1), open = new Set(pts.keys()); if (a < 0 || b < 0) return [to]; dist[a] = 0;
    while (open.size) { let u = -1; for (const k of open) if (u < 0 || dist[k] < dist[u]) u = k; open.delete(u); if (u === b || dist[u] === Infinity) break;
      for (const w of open) { const same = this.sp.lanes.some((l) => this.on(l, ...pts[u]) && this.on(l, ...pts[w])); if (!same) continue; const d = dist[u] + Math.hypot(pts[w][0] - pts[u][0], pts[w][1] - pts[u][1]) + 0.01; if (d < dist[w]) { dist[w] = d; prev[w] = u; } } }
    const o: [number, number][] = []; for (let k = b; k >= 0 && k !== a; k = prev[k]) o.unshift(pts[k]); return o.length ? o : [to];
  }
  far(to: [number, number], from?: [number, number]) { const [x, z] = [this.x, this.z]; if (from) [this.x, this.z] = from; let d = 0, p: [number, number] = [this.x, this.z]; for (const q of this.path(to)) { d += Math.hypot(q[0] - p[0], q[1] - p[1]); p = q; } [this.x, this.z] = [x, z]; return d; }
  stopFor(item: string, from: [number, number] = [this.x, this.z]): Stop | undefined {
    return this.sp.stops.filter((s) => this.takes(s, item)).sort((a, b) => this.far(a.at, from) - this.far(b.at, from))[0];
  }
  /** Seconds of work a thing still has before it once it is delivered: what makes it urgent. */
  private tail(item: string): number { const m = this.sp.stops.find((s) => s.kind === 'work' && s.takes === item); return m ? m.time! + 8 + this.tail(m.gives!) : 0; }
  /** The stop to make for next. `serial`: one chain at a time, nothing started while anything is being made. */
  plan(serial = false): Stop | undefined {
    if (this.carry) return this.stopFor(this.carry) || this.sp.stops.find((s) => s.gives === this.carry);
    const busy = serial && this.sp.stops.some((s) => s.kind === 'work' && (this.st[s.id].left > 0 || this.st[s.id].in >= (s.count || 1) || (this.st[s.id].out > 0 && !!this.stopFor(s.gives!))));
    let best: Stop | undefined, bs = -Infinity;
    for (const s of this.sp.stops) { if (!s.gives || !this.has(s) || (busy && s.kind === 'source')) continue; const to = this.stopFor(s.gives, s.at); if (!to) continue;
      const v = this.tail(s.gives) - (this.far(s.at) + this.far(to.at, s.at)) / this.sp.speed * 1.2 + (s.kind === 'work' ? 6 : 0) + (this.st[s.id].in ? 12 : 0); if (v > bs) { bs = v; best = s; } }
    if (best) return best;
    return this.sp.stops.filter((s) => s.kind === 'work' && this.st[s.id].left > 0).sort((a, b) => this.st[a.id].left - this.st[b.id].left)[0];   // nothing to carry: wait by whatever is done first
  }
  bot(serial = false): In {
    const s = this.plan(serial); if (!s) return { x: 0, z: 0, a: false };
    const d = Math.hypot(s.at[0] - this.x, s.at[1] - this.z);
    if (d < 0.7) return { x: 0, z: 0, a: this.near() === s && (this.carry ? this.takes(s, this.carry) || s.gives === this.carry : this.has(s)) };
    const p = this.path(s.at)[0], dx = p[0] - this.x, dz = p[1] - this.z; return Math.abs(dx) > Math.abs(dz) ? { x: Math.sign(dx), z: 0, a: false } : { x: 0, z: Math.sign(dz), a: false };
  }
}
