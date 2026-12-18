import Phaser from 'phaser';
import { overlayOpen } from '../core';
import { getEngine, Engine, Frame, V3, norm } from '../gfx3d/engine';
import { HoverModel, SUN, VMAX, CAMP, SOCK } from '../hover/model';
import { shadowSteps } from '../hover/land';
import { runAll } from '../slice';
import type { HoverTex } from '../gfx3d/engine';
/** What the 3D tier hands the program for the land and the oaks (Hover3D.tableSteps), and the hay bales, which it places itself. */
export interface HoverTables { tex: HoverTex; bales: [number, number, number][] }

const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
const wrap = (a: number) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** A camera's axes (right, up, forward) looking along `f`, level with the horizon, rolled by `roll`. */
function basis(f: V3, roll = 0): number[] {
  let r = cross(f, [0, 1, 0]); const l = Math.hypot(r[0], r[1], r[2]); r = l > 1e-4 ? [r[0] / l, r[1] / l, r[2] / l] : [1, 0, 0];
  let u = cross(r, f); const c = Math.cos(roll), s = Math.sin(roll);
  [r, u] = [[r[0] * c + u[0] * s, r[1] * c + u[1] * s, r[2] * c + u[2] * s], [u[0] * c - r[0] * s, u[1] * c - r[1] * s, u[2] * c - r[2] * s]];
  return [...r, ...u, ...f];
}
/** Distance to a polyline on a grid. Unsigned: a signed one has to change sign somewhere past the line's ends too, and the
 *  GPU's interpolation then draws a phantom of the line there. Close to a line the shader works it out exactly (uPath). */
function lineDist(n: number, half: number, cell: number, line: number[][], out: Float32Array, stride: number, off: number) {
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = -half + i * cell, z = -half + j * cell; let best = 1e9;
    for (let s = 0; s + 1 < line.length; s++) {
      const [ax, az] = line[s], [bx, bz] = line[s + 1], dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
      const ex = x - ax - dx * t, ez = z - az - dz * t; best = Math.min(best, ex * ex + ez * ez);
    }
    out[(j * n + i) * stride + off] = Math.sqrt(best);
  }
}
/** The road (6 points), the creek (8) and the fire break (6), two points to a vec4, for the shader's exact distances. */
function paths(sp: { road: number[][]; creek: number[][]; firebreak: number[][] }): Float32Array {
  const out = new Float32Array(40), put = (line: number[][], at: number, n: number) => { for (let k = 0; k < n; k++) { const p = line[Math.min(k, line.length - 1)]; out[(at + k) * 2] = p[0]; out[(at + k) * 2 + 1] = p[1]; } };
  put(sp.road, 0, 6); put(sp.creek, 6, 8); put(sp.firebreak, 14, 6);
  return out;
}

/**
 * The first flight drawn by the 3D renderer, for XG graphics (gfx3d/hover.ts): the valley of src/hover/land.ts with its
 * oaks, the course, the camp and the cattle, and the aircraft as the rules have it this frame, under Phaser's clear
 * canvas, which keeps the HUD.
 *
 * The camera rides behind the aircraft on a boom that trails its heading, pulls back and widens with speed, rolls a little
 * into turns, and comes in short rather than pass through an oak's crown. Before the motors start it stands off the
 * aircraft's front quarter, so the pilot and the machine are seen first; once the flight is over it circles it slowly.
 */
export class Hover3D {
  eng: Engine; box!: HTMLDivElement; off = false; frames = 0; bg0: any; t = 0; dt = 1 / 60;
  camHd: number; viewHd?: number; oakK = 0; orbit = -1.75; wake: [number, number, number, number, number][] = []; bales = new Float32Array(48).fill(99); passT: number[] = []; boom = 6.4; lift = 0; pull: V3 = [0, 0, 0]; eUp = 0.25; eLead = 0; eAy = 0.1; eFov = 50; eRoll = 0; propA = 0; endT = -1; cowPh: number[] = []; cowG: number[] = [];
  private grabFn?: (c: HTMLCanvasElement) => void;
  /** The land's and the oaks' tables for the program, yielding every few milliseconds' work (slice.ts): the hills' shadows are most of it. */
  static *tableSteps(m: HoverModel): Generator<void, HoverTables> {
    const L = m.land, n = L.n, sp = L.spec, land = new Float32Array(n * n * 4), aux = new Float32Array(n * n * 4);
    for (let k = 0; k < n * n; k++) land[k * 4] = L.hgt[k];
    lineDist(n, L.half, L.cell, sp.road, land, 4, 1); lineDist(n, L.half, L.cell, sp.creek, land, 4, 2); lineDist(n, L.half, L.cell, sp.firebreak, land, 4, 3);
    lineDist(n, L.half, L.cell, sp.fence, aux, 4, 0); lineDist(n, L.half, L.cell, sp.power, aux, 4, 1);
    yield;
    // the hills' shadows: the sun does not move, so each point of the land is marched towards it over the heights once, here
    const vis = yield* shadowSteps(L, SUN); for (let k = 0; k < n * n; k++) aux[k * 4 + 3] = vis[k];
    // the oaks' canopy over the ground, for the shade under them
    for (const o of L.oaks) {
      const dens = o.kind === 0 ? 0.6 : o.kind === 1 ? 0.85 : 1, i0 = Math.max(0, Math.floor((o.x - o.r + L.half) / L.cell)), i1 = Math.min(n - 1, Math.ceil((o.x + o.r + L.half) / L.cell));
      const j0 = Math.max(0, Math.floor((o.z - o.r + L.half) / L.cell)), j1 = Math.min(n - 1, Math.ceil((o.z + o.r + L.half) / L.cell));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = Math.hypot(-L.half + i * L.cell - o.x, -L.half + j * L.cell - o.z) / o.r, k = (j * n + i) * 4 + 2; if (d < 1) aux[k] = Math.max(aux[k], dens * Math.min(1, (1 - d) * 2.5)); }
    }
    // the oaks, one texel pair to a cell
    const gn = L.gn, oak = new Float32Array(gn * 2 * gn * 4); let lo = 1e9, hi = -1e9;
    for (let j = 0; j < gn; j++) for (let i = 0; i < gn; i++) {
      const k = L.grid[j * gn + i]; if (k < 0) continue;
      const o = L.oaks[k], gy = L.h(o.x, o.z) - 0.3, at = (j * gn * 2 + i * 2) * 4;
      oak.set([o.x, o.z, o.r, o.h], at); oak.set([o.hb, o.kind, o.seed, gy], at + 4);
      lo = Math.min(lo, gy); hi = Math.max(hi, gy + o.h + 1.5);
    }
    yield;
    return { bales: (sp.bales || []).slice(0, 12), tex: { n, land, cover: L.cover, aux, oak, gn, box: [-L.half - L.cell / 2, -L.half - L.cell / 2, n * L.cell], top: Math.max(L.hmax + 25, 1300), oak0: [-L.half, -L.half], oakY: [lo - 1, hi], path: paths(sp) } };
  }
  /** Builds the program and hands it the land and the oaks (`tables`, from tableSteps, or made here): throws when the browser cannot, so the scene can fall back to HD before it draws anything. */
  constructor(public sc: Phaser.Scene, public m: HoverModel, tables?: HoverTables) {
    this.eng = getEngine(); this.eng.hover();
    const t = tables || runAll(Hover3D.tableSteps(m)), L = m.land;
    t.bales.forEach(([x, z, h], i) => this.bales.set([x, L.h(x, z) - 0.05, z, (h * Math.PI) / 180], i * 4));
    this.eng.setHover(t.tex);
    this.camHd = m.hd; this.orbit = wrap(Math.atan2(SUN[0], -SUN[2]) - m.hd) - 0.45;   // from the first frame, as the start's camera wants it: the sun beyond the aircraft
  }
  /** The scene has made everything: lay the canvas under Phaser's. */
  ready() {
    const sc = this.sc;
    const box = (this.box = document.createElement('div')); box.id = 'gfx3d';
    box.style.cssText = 'position:absolute;z-index:-1;pointer-events:none;overflow:hidden;background:#000';
    this.eng.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block'; box.appendChild(this.eng.canvas);
    document.getElementById('stage')!.appendChild(box); this.fit(); this.eng.cut(); this.eng.setPatch(null);
    const r = sc.game.renderer as any; this.bg0 = r.config?.backgroundColor; if (r.config) r.config.backgroundColor = new Phaser.Display.Color(0, 0, 0, 0);
    sc.cameras.main.setBackgroundColor('rgba(0,0,0,0)'); sc.game.canvas.style.background = 'transparent';
    const draw = () => this.present();
    sc.game.events.on('postrender', draw);
    sc.events.once('shutdown', () => {
      sc.game.events.off('postrender', draw); box.remove(); this.off = true;
      if (r.config && this.bg0) r.config.backgroundColor = this.bg0; sc.game.canvas.style.background = '';
    });
  }
  fit() {
    const box = this.box, r = this.sc.game.canvas.getBoundingClientRect(), s = document.getElementById('stage')!.getBoundingClientRect();
    const key = `${r.left - s.left}|${r.top - s.top}|${r.width}|${r.height}`;
    if (box.dataset.k === key) return;
    box.dataset.k = key; Object.assign(box.style, { left: r.left - s.left + 'px', top: r.top - s.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    const dpr = Math.min(window.devicePixelRatio || 1, 2), k = Math.min(1, 2560 / Math.max(1, r.width * dpr));
    this.eng.resize(Math.max(320, r.width * dpr * k), Math.max(180, r.height * dpr * k));
  }
  /** The scene's clock, each step. */
  set(t: number, dt: number) { this.t = t; this.dt = dt; }
  present() {
    if (this.off) return;
    this.fit();
    if (overlayOpen() && this.frames > 40) return; // a card is over the level: the picture stands still under it
    this.eng.render(this.frame()); this.frames++;
    if (this.grabFn) { const c = document.createElement('canvas'); c.width = this.eng.canvas.width; c.height = this.eng.canvas.height; c.getContext('2d')!.drawImage(this.eng.canvas, 0, 0); const g = this.grabFn; this.grabFn = undefined; g(c); }
  }
  /** The camera's boom, cut short where it would pass through an oak's crown (the crown an ellipsoid, met exactly, so the
   *  length changes smoothly as the boom sweeps through one: sampled at twelve points it jumped by a twelfth at a time). */
  private clearBoom(from: V3, to: V3, len: number) {
    const L = this.m.land; let k = 1;
    for (const o of L.oaksNear((from[0] + to[0]) / 2, (from[2] + to[2]) / 2, len / 2 + 16)) {
      const gy = L.h(o.x, o.z), ry = Math.max((o.h - o.hb) * 0.5, o.r * 0.42), cy = gy + o.h - ry, R = o.r + 1.6, Ry = ry + 1.6;
      const ox = (from[0] - o.x) / R, oy = (from[1] - cy) / Ry, oz = (from[2] - o.z) / R, dx = (to[0] - from[0]) / R, dy = (to[1] - from[1]) / Ry, dz = (to[2] - from[2]) / R;
      const a = dx * dx + dy * dy + dz * dz, b = ox * dx + oy * dy + oz * dz, c = ox * ox + oy * oy + oz * oz - 1, disc = b * b - a * c;
      if (c < 0) { k = 0; break; }   // the aircraft itself is in the crown
      if (disc <= 0 || a < 1e-9) continue;
      const s0 = (-b - Math.sqrt(disc)) / a; if (s0 >= 0 && s0 < 1) k = Math.min(k, s0);
    }
    return Math.max(3.2, len * k);
  }
  frame(): Frame {
    const m = this.m, sc = m.sc, t = this.t, dt = Math.min(this.dt, 0.1), L = m.land, sp = m.speed(), ph = m.phase;
    this.propA = (this.propA + m.spin * 2 * Math.PI * 38 * dt) % (2 * Math.PI * 1000);
    // the aircraft's frame: its heading, nose down to speed up, banked into a turn
    const hd = m.hd, cp = Math.cos(m.pitch), spp = Math.sin(m.pitch), cb = Math.cos(m.bank), sb = Math.sin(m.bank);
    const f0: V3 = [Math.sin(hd), 0, -Math.cos(hd)], r0: V3 = [Math.cos(hd), 0, Math.sin(hd)];
    const f1: V3 = [f0[0] * cp, -spp, f0[2] * cp], u1: V3 = [f0[0] * spp, cp, f0[2] * spp];
    const r2: V3 = [r0[0] * cb - u1[0] * sb, -u1[1] * sb, r0[2] * cb - u1[2] * sb], u2: V3 = [u1[0] * cb + r0[0] * sb, u1[1] * cb, u1[2] * cb + r0[2] * sb];
    // the camera: low behind on a short boom that follows the way it is going, its aim pulled towards the next gate; before the
    // motors start it cranes up off the front quarter with the low sun beyond; once down it circles it slowly at head height
    const done = ph === 'done' || ph === 'landed' || ph === 'fail';
    if (done && this.endT < 0) this.endT = t; else if (!done) this.endT = -1;
    const start = ph === 'ground' && m.spin === 0, fly = !start && !done;
    const ahead = m.v[0] * f0[0] + m.v[2] * f0[2], velHd = Math.atan2(m.v[0], -m.v[2]);
    const follow = fly && sp > 4 && ahead > 0 ? hd + wrap(velHd - hd) * clamp((sp - 4) / 8, 0, 1) * 0.8 : hd;
    this.camHd += wrap(follow - this.camHd) * Math.min(1, dt * (fly ? 4.5 : 2.2));
    // the climb to the balloons: swing out towards the sun and rise over it, so the whole valley opens up under it
    const g = m.gate(), climb = g && g.kind === 'balloons' ? clamp((m.agl - 8) / 10, 0, 1) : 0;
    this.lift += (climb - this.lift) * Math.min(1, dt * 1.2);
    const sunHd = Math.atan2(SUN[0], -SUN[2]), swing = 0.35 * Math.sign(wrap(sunHd - this.camHd)) * this.lift;
    const wantOrbit = start ? wrap(sunHd - hd) - 0.45 + 0.03 * t : done ? 0.5 + 0.12 * (t - this.endT) : swing;
    this.orbit += (wantOrbit - this.orbit) * Math.min(1, dt * (start ? 2 : done ? 0.6 : 1.1));
    const a = this.camHd + this.orbit, fx = Math.sin(a), fz = -Math.cos(a);
    const tgt: V3 = [m.p[0], m.p[1] + 0.95, m.p[2]];
    let len = start ? 6.4 : done ? 6.5 : 5.0 + sp * 0.1 + this.lift * 1.5, up = start ? 0.25 + 1.1 * smoothstep(0.5, 4.5, t) : done ? 1.2 : 1.1 + sp * 0.03 + Math.min(m.agl, 20) * 0.04 * (1 - this.lift) + this.lift * 0.8;   // on the climb: level with it nearly, the craft low in the picture and the valley beyond
    // eased, so the cuts between the start, the flight and the end (the motors starting, the touchdown) are moves, not jumps
    const ee = Math.min(1, dt * 3); this.eUp += (up - this.eUp) * ee; up = this.eUp;
    const raw: V3 = [tgt[0] - fx * len, tgt[1] + up, tgt[2] - fz * len], bl = Math.hypot(len, up);
    const want = this.clearBoom(tgt, raw, bl) * (len / bl);
    this.boom += (want - this.boom) * Math.min(1, dt * (want < this.boom ? 14 : 1.5));   // in quickly ahead of a crown, out slowly: never a jump
    const k = Math.min(1, this.boom / len); len = this.boom;
    const cam: V3 = [tgt[0] - fx * len, tgt[1] + up * k, tgt[2] - fz * len];
    cam[1] = Math.max(cam[1], L.h(cam[0], cam[2]) + 0.6);
    this.eLead += ((fly ? 3 + sp * 0.35 : 0) - this.eLead) * ee; this.eAy += ((start ? 0.1 : done ? -0.2 : 0.3) - this.eAy) * ee;
    const lead = this.eLead;
    let aim: V3 = [tgt[0] + Math.sin(this.camHd) * lead, tgt[1] + this.eAy + this.lift * 1.0, tgt[2] - Math.cos(this.camHd) * lead];
    const nt = m.target(), nd = Math.hypot(nt[0] - m.p[0], nt[1] - m.p[2]), nIn = ((nt[0] - m.p[0]) * Math.sin(this.camHd) - (nt[1] - m.p[2]) * Math.cos(this.camHd)) / Math.max(nd, 1);
    // the pull, eased: at each gate the next one takes over, often already close and to one side, and the aim jumped there
    let px = 0, py = 0, pz = 0;
    if (fly && nd > 6) { const gk = (0.35 - 0.1 * this.lift) * smoothstep(m.stage === 1 ? 220 : 150, 60, nd) * clamp(nIn * 1.5, 0, 1) * smoothstep(6, 14, nd), gy = L.h(nt[0], nt[1]) + (g ? (g.lo + g.hi) / 2 : 0.5);
      px = (nt[0] - aim[0]) * gk; py = (gy - aim[1]) * gk * 0.5; pz = (nt[1] - aim[2]) * gk; }
    const pe = Math.min(1, dt * 2.5); this.pull[0] += (px - this.pull[0]) * pe; this.pull[1] += (py - this.pull[1]) * pe; this.pull[2] += (pz - this.pull[2]) * pe;
    aim = [aim[0] + this.pull[0], aim[1] + this.pull[1], aim[2] + this.pull[2]];
    // round the big oak: keep it in the picture, the aim drawn a quarter of the way to its trunk, 8 m up, while it is ahead
    const [ox, oz] = L.spec.loneOak, od = Math.hypot(ox - m.p[0], oz - m.p[2]), oIn = ((ox - m.p[0]) * Math.sin(this.camHd) - (oz - m.p[2]) * Math.cos(this.camHd)) / Math.max(od, 1);
    const ok = fly && g && Math.hypot(g.at[0] - ox, g.at[1] - oz) < 35 ? 0.25 * smoothstep(80, 40, od) * clamp(oIn * 2 + 0.4, 0, 1) : 0;
    this.oakK += (ok - this.oakK) * Math.min(1, dt * 1.5);
    if (this.oakK > 0.002) { const oy = L.h(ox, oz) + 8; aim = [aim[0] + (ox - aim[0]) * this.oakK, aim[1] + (oy - aim[1]) * this.oakK * 0.5, aim[2] + (oz - aim[2]) * this.oakK]; }
    const fwd = norm([aim[0] - cam[0], aim[1] - cam[1], aim[2] - cam[2]]), camM = basis(fwd, this.eRoll);
    // the gates, as the shader wants them
    const gate = new Float32Array(32), gateH = new Float32Array(32), gateY = new Float32Array(32);
    for (let i = 0; i < 8; i++) {
      const g = sc.gates[i]; if (!g) { gateH[i * 4 + 3] = 9; continue; }
      const dir = (g.dir * Math.PI) / 180, ax = Math.cos(dir), az = Math.sin(dir);
      gate.set([g.at[0], g.at[1], dir, g.w], i * 4);
      gateH.set([g.lo, g.hi, g.kind === 'flags' ? 0 : g.kind === 'tape' ? 1 : 2, i + 1 < m.stage ? 2 : i + 1 === m.stage ? 1 : 0], i * 4);
      if (i + 1 < m.stage && this.passT[i] === undefined) this.passT[i] = t; else if (i + 1 >= m.stage) this.passT[i] = undefined as unknown as number;
      gateY.set([L.h(g.at[0] - ax * g.w, g.at[1] - az * g.w), L.h(g.at[0] + ax * g.w, g.at[1] + az * g.w), L.h(g.at[0], g.at[1]), this.passT[i] === undefined ? 9 : Math.min(9, t - this.passT[i])], i * 4);   // w: seconds since it was flown through
    }
    const pole = new Float32Array(28 * 4), crossed = m.crossedSpans(); m.poles.slice(0, 28).forEach((p, i) => pole.set([p.x, L.h(p.x, p.z), p.z, crossed.has(i) ? 2 : 1], i * 4));   // 2: the span on to the next has marker balls
    const cow = new Float32Array(80), cowA = new Float32Array(80);
    for (let i = 0; i < 20; i++) {
      const c = m.cows[i]; if (!c) { cow[i * 4 + 3] = 99; continue; }
      this.cowPh[i] = (this.cowPh[i] || 0) + c.v * dt * 3.4; this.cowG[i] = (this.cowG[i] ?? 1) + ((c.v < 0.25 ? 1 : 0) - (this.cowG[i] ?? 1)) * Math.min(1, dt * 1.5);
      cow.set([c.x, L.h(c.x, c.z), c.z, c.hd], i * 4); cowA.set([this.cowPh[i], c.v, this.cowG[i], c.seed], i * 4);
    }
    const [cx, cz] = L.spec.camp, camp = new Float32Array(16);
    CAMP.forEach(([ox, oz, h], i) => { const x = cx + ox, z = cz + oz; camp.set([x, L.h(x, z) - 0.05, z, h], i * 4); });
    const sx = cx + SOCK[0], sz = cz + SOCK[1], sock: [number, number, number, number] = [sx, L.h(sx, sz) - 0.05, sz, SOCK[2]];
    const fence = new Float32Array(20); L.spec.fence.slice(0, 5).forEach((p, i) => fence.set([p[0], p[1], 0, 0], i * 4));
    // the downwash, and the dust it raises over bare ground and the road
    const gy = L.h(m.p[0], m.p[2]), wash = m.spin > 0.2 ? m.spin * clamp(1.2 - m.agl / 10, 0, 1) : 0;
    const bare = Math.max(L.c(m.p[0], m.p[2], 3), L.d(m.p[0], m.p[2], 0) < 4 ? 1 : 0, L.c(m.p[0], m.p[2], 1) * 0.4);
    const dust = m.spin > 0.3 ? m.spin * clamp(1 - m.agl / 7, 0, 1) * (0.3 + 0.7 * bare) : 0;
    // its wake: the grass it flattened, standing up again over a few seconds. A point every 2.5 m (or half a second) of the way, the last sixteen
    const W = this.wake, lw = W[W.length - 1];
    if (wash > 0.05 && ph === 'fly' && (!lw || Math.hypot(m.p[0] - lw[0], m.p[2] - lw[1]) > 2.5 || t - lw[2] > 0.5)) { W.push([m.p[0], m.p[2], t, wash * clamp((8 - m.agl) / 6, 0, 1), 1.6 + 0.45 * m.agl]); if (W.length > 16) W.shift(); }
    const trail = new Float32Array(64); W.forEach((w, i) => trail.set([w[0], w[1], w[3] * Math.exp(-(t - w[2]) / 8) * clamp((t - w[2]) / 0.4, 0, 1), w[4]], i * 4));
    const wl = Math.hypot(sc.wind.to[0], sc.wind.to[1]) || 1;
    const shake = ((this.sc as any).shakeK || 0) as number;
    this.viewHd = Math.atan2(fwd[0], -fwd[2]);
    this.eFov += ((start ? 50 : 58) + 14 * Math.pow(clamp(sp / VMAX, 0, 1), 1.5) + 4 * clamp(-m.v[1] / 5, 0, 1) * (fly ? 1 : 0) - this.eFov) * Math.min(1, dt * 4);
    this.eRoll += ((start || done ? 0 : -m.bank * 0.4) - this.eRoll) * Math.min(1, dt * 8);
    return {
      time: t, cam, look: [cam[0] + fwd[0], cam[1] + fwd[1], cam[2] + fwd[2]], fov: this.eFov, roll: 0, shake: shake * shake * 0.6, alt: 0, travel: [0, 0], drop: 0, speed: [0, 0],
      sun: SUN, body: [1, 0, 0, 0, 1, 0, 0, 0, 1], vel: [0, 1, 0], hot: 0, scorch: 0, glow: 0, rcs: [0, 0, 0, 0], chuteAxis: [0, 1, 0], drogue: 0, main: 0, splash: -1, s2: [0, 1, 0, 0], ship: null,
      exposure: 0.34, flash: 0, camM,
      taa: [1.35, 0.05],   // a twentieth of each frame, not a tenth: the hills' chaparral, the oaks' crowns and the wires are finer than the small picture's pixels, and a tenth let them shimmer (the owner, 16 Dec 2026)
      grade: [0.38, 1.12, 1.05, 0.32], tone: [[0.9, 0.96, 1.08, 0.01], [1.1, 1.0, 0.84, 0.35]], lens: [(0.35 + 0.25 * clamp(1 - m.agl / 6, 0, 1)) * clamp(sp / VMAX, 0, 1), Math.hypot(cam[0] - m.p[0], cam[1] - m.p[1], cam[2] - m.p[2]), 0, 0],
      hover: {
        craft: [m.p[0], m.p[1], m.p[2], this.propA], craftM: [...r2, ...u2, ...f1], craftK: [m.spin, wash, m.agl, 0],
        craft2: [sc.mat2[0], L.h(sc.mat2[0], sc.mat2[1]), sc.mat2[1], 0.4],
        mats: [sc.mat[0], sc.mat[1], sc.mat2[0], sc.mat2[1]], matK: [L.h(sc.mat[0], sc.mat[1]), L.h(sc.mat2[0], sc.mat2[1]), m.stage > sc.gates.length && ph === 'fly' ? 1 : 0, t],
        gate, gateH, gateY, pole, cow, cowA, camp, fence, trail,
        tank: [L.spec.tank[0], L.h(L.spec.tank[0], L.spec.tank[1]) - 0.1, L.spec.tank[1], 0], bale: this.bales, sock, egg: [sc.egg[0], L.h(sc.egg[0], sc.egg[1]), sc.egg[1], m.egg ? 0 : 1],
        wind: [sc.wind.to[0] / wl, sc.wind.to[1] / wl, sc.wind.speed, t], dust: [m.p[0], gy, m.p[2], dust], nav: [nt[0], nt[1], ph === 'fly' && m.stage >= 1 && nd > 10 ? 1 : 0, ph === 'fly' && m.agl > 0.7 ? m.agl : 0],
        veh: [m.p[0], m.p[1], m.p[2]],
      },
    };
  }
  /** For checking by hand: the 3D picture with the scene's own drawn over it, as a JPEG data URL. */
  shot(): Promise<string> {
    return new Promise((done) => {
      this.grabFn = (c) => (this.sc.game.renderer as any).snapshot((img: HTMLImageElement) => { const g = c.getContext('2d')!; g.drawImage(img, 0, 0, c.width, c.height); done(c.toDataURL('image/jpeg', 0.9)); });
    });
  }
}
const smoothstep = (a: number, b: number, x: number) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
