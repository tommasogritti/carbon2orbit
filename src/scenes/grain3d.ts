import Phaser from 'phaser';
import { overlayOpen } from '../core';
import { getEngine, Engine, Frame, V3, norm } from '../gfx3d/engine';
import type { GrainScene } from './Grain';
import { SIGN } from './grainDraw';

const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
/** A view: where the camera is, what it looks at, its field of view (degrees, vertical), and where on the screen (units) the point it looks at is put by the lens shift, clear of the HUD. */
interface View { cam: V3; at: V3; fov: number; to: [number, number]; exp: number }
const VIEWS: View[] = [
  { cam: [0.35, 1.45, 5.6], at: [0.35, 1.2, -1.8], fov: 50, to: [184, 65], exp: 0.84 },       // 0 the lab: the bench, the shelf over it, the trolley, the safe, the door and the yellow cabinet, in what the panels leave; wide enough that Peter's feet are over the trace's panel
  { cam: [0.58, 1.1, 1.17], at: [0.36, 0.9, 0], fov: 30, to: [160, 66], exp: 0.74 },          // 1 the cell: the motor whole, its plume and its smoke, a little from its nozzle's side and above; dark, so the plume is its light
  { cam: [-1.873, 0.75, 4.37], at: [-1.35, 1.0, 0], fov: 30, to: [194, 54], exp: 0.85 },      // 2 the stand in its quarry: the longest booster whole and clear of the panels, nearly side-on, from below its axis, so that the faces behind stand up to a rim and the sky is over it; it slides along the rail with the scene's pan
  { cam: [0.7, 1.3, 0.75], at: [1.2, 1.05, -0.7], fov: 36, to: [190, 115], exp: 0.74 },       // 3 the lab, close on the trolley: the mould, the hand and the pot over it, the bell jar and the calendar behind
  { cam: [2.42, 0.72, 0.05], at: [2.55, 0.46, -1.36], fov: 20, to: [156, 78], exp: 0.9 },     // 4 the lab, close on the open safe: the bar on its two blocks, two fifths of the picture across
  { cam: [0.3, 0.76, 3.0], at: [0.02, 0.38, 0], fov: 30, to: [160, 88], exp: 0.8 },          // 5 the stack that stands for 197 kg (a set of its own)
  { cam: [0.02, 1.42, 0.78], at: [0, 0.92, -0.02], fov: 30, to: [160, 76], exp: 0.6 },        // 6 the folder on the bench (a set of its own)
  { cam: [-0.75, 1.6, 5.6], at: [-0.75, 1.0, 0], fov: 46, to: [160, 70], exp: 0.86 },         // 7 the last picture: the jet-engine cell, from the observers' side of the window
];
/** Things in the lab the scene asks about, metres (gfx3d/grain.ts labMap): where Peter stands, the rocket pack on the shelf (the egg), the middle of the bar in the safe. */
const PETER: V3 = [0.5, 0, -0.85], PACK: V3 = [-0.75, 1.77, -2.48], BAR: V3 = [2.55, 0.46, -1.36];
/** The bar the stack's picture picks out (gfx3d/grain.ts stackMap: the sixth course, its last bar): its middle, half its length, its radius. */
const PICK = { at: [0.735, 0.42, 0.012] as V3, half: 0.196, r: 0.026 };
/** The booster is drawn twice as wide as it is, and its tank at two fifths of its length (gfx3d/grain.ts standMap); its nozzle's exit is at x = 0, and the fuel grain ends at X0. */
const WIDE = 2, TANK = 0.4, X0 = -0.16;
/** A lab picture stands only once the governor's render scale is GOV_OK, or its frame time is one the governor holds at after GOV_WARM frames, or after GOV_WAIT frames of trying. */
const GOV_OK = 0.86, GOV_WARM = 200, GOV_WAIT = 600;

/**
 * The grey bar drawn by the 3D renderer, for XG graphics (gfx3d/grain.ts), under Phaser's clear canvas, which keeps the
 * HUD, the section through the grain, the captions, and Peter in the lab.
 *
 * Three sets, two small ones for the turn, and eight cameras. Seven never move: the laboratory, the same room close on
 * the trolley while casting and curing, the same room close on the open safe, the stack and the folder (the turn's
 * first three pictures), the test cell with the motor cut away along its length, and the last picture's cell seen
 * through the observers' window. The eighth, on the stand in its quarry, slides along the rail with the scene's pan, so
 * the booster is whole in the design and its plume is whole in a firing. The rules hand over the design, how far it has burnt and how hard it
 * burns; the picture is shifted on the lens so that what matters sits where the HUD is not. The scene asks where things
 * are on the screen (`peter`, `pack`, `parts`, `bar`) to put its own drawings on them. While nothing in a lab picture
 * changes, it is drawn forty times (the filter's fill) and then left standing, but for one frame in ninety.
 */
export class Grain3D {
  eng: Engine; box!: HTMLDivElement; off = false; frames = 0; bg0: any; view = -1; t = 0;
  /** Which camera is on: the scene's view (grainDraw `lay`): 0 the lab, 1 the cell, 2 the stand, 3 the trolley close up, 4 the safe close up, 5 the stack, 6 the folder, 7 the last picture. */
  ci = 0;
  /** How far the stand's camera has slid along the rail, metres. */
  dx = 0;
  private sc: GrainScene; private grabFn?: (c: HTMLCanvasElement) => void; private f?: NonNullable<Frame['grain']>; private boom = 0; private key = ''; private still = 0; private skip = 0; private timed = false;
  private m: { r: V3; u: V3; f: V3; tan: number; sx: number; sy: number }[];
  /** Builds the program: throws when the browser cannot, so the scene can fall back to HD before it draws anything. */
  constructor(sc: Phaser.Scene) {
    this.sc = sc as GrainScene; this.eng = getEngine(); this.eng.grain();
    this.m = VIEWS.map((v) => { const f = norm([v.at[0] - v.cam[0], v.at[1] - v.cam[1], v.at[2] - v.cam[2]]), r = norm([-f[2], 0, f[0]]), u: V3 = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
      return { r, u, f, tan: Math.tan((v.fov * Math.PI) / 360), sx: -(v.to[0] - 160) / 90, sy: (v.to[1] - 90) / 90 }; });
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
    const draw = () => this.present(), wake = () => { this.still = 0; this.skip = 89; };
    sc.game.events.on('postrender', draw); document.addEventListener('visibilitychange', wake); window.addEventListener('focus', wake);
    sc.events.once('shutdown', () => {
      sc.game.events.off('postrender', draw); document.removeEventListener('visibilitychange', wake); window.removeEventListener('focus', wake); box.remove(); this.off = true;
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
  /** Where a point of a view's set is on the screen (units), and how many units a metre is there. */
  project(view: number, P: V3) {
    const v = VIEWS[view], m = this.m[view], d = [P[0] - v.cam[0] - (view === 2 ? this.dx : 0), P[1] - v.cam[1], P[2] - v.cam[2]], z = d[0] * m.f[0] + d[1] * m.f[1] + d[2] * m.f[2];
    const px = (d[0] * m.r[0] + d[1] * m.r[1] + d[2] * m.r[2]) / z / m.tan - m.sx, py = (d[0] * m.u[0] + d[1] * m.u[1] + d[2] * m.u[2]) / z / m.tan - m.sy;
    return { x: 160 + px * 90, y: 90 - py * 90, k: 90 / (z * m.tan) };
  }
  /** The lab's places on the screen: Peter's feet, the egg. */
  peter() { return this.project(0, PETER); }
  pack() { const p = this.project(0, PACK); return { x: p.x, y: p.y, r: 0.36 * p.k }; }
  /** The wall calendar's days are crossed off in the picture itself (uGrD.x): the scene draws none. */
  days() { return (_k: number) => undefined as [number, number, number, number] | undefined; }
  /** The stand: where the middle of the tank and of the fuel grain are on the screen, for the turn's labels. */
  parts() {
    const sp = this.sc.p.hybrid, d = this.sc.hm.d, Lg = sp.length[d.length], Lt = (sp.ox[d.ox] / (sp.rhoOx * Math.PI * sp.rg * sp.rg)) * TANK, rg = sp.rg * WIDE, xg = X0 - Lg, xi = xg - 0.03;
    const a = this.project(2, [xi - Lt * 0.5, 1 + rg * 0.35, 0]), b = this.project(2, [xg + Lg * 0.4, 1 + rg * 0.5, 0]);
    return { ox: [a.x, a.y], fuel: [b.x, b.y] };
  }
  /** The middle of the bar in the safe, in the safe's close-up. */
  bar() { const p = this.project(4, BAR); return [p.x, p.y]; }
  /** The bar the stack's picture picks out: its two ends, its height and its thickness on the screen. */
  pick(): [number, number, number, number] { const [x, y, z] = PICK.at, a = this.project(5, [x - PICK.half, y, z]), b = this.project(5, [x + PICK.half, y, z]); return [a.x, b.x, (a.y + b.y) / 2, 2 * PICK.r * a.k]; }
  /** The rules' state this step, as the shader wants it. `view` is the scene's (grainDraw `lay`). */
  set(sc: GrainScene, view: number, burn: number) {
    this.t = sc.t; this.boom = sc.boomT >= 0 ? Math.max(0, 1 - sc.boomT / 1.4) : 0;
    const firing = sc.phase === 'fire' && sc.fireT >= 0, i = sc.fireIdx(), set = view === 1 ? 1 : view === 2 || view === 7 ? 2 : 0;
    type Q = [number, number, number, number];
    let a: Q = [0, 0, 0, 0], b: Q = [0, 0, 0, 0], c: Q = [0, 0, 0, 0], d: Q = [0, 0, 0, 0], thrust = 0, lit = 0;
    if (view === 1) {
      const sp = sc.p.solid, m = sc.sm, ds = m.d, tr = sc.fired!, burst = sc.boomT >= 0, after = firing && !burst && sc.fireT > tr.tb;
      lit = firing && sc.fireT <= tr.tb && !burst ? 1 : 0; thrust = lit ? clamp(tr.F[i] / sp.band.hi, 0, 1.4) : 0;
      const smoke = !firing || burst ? 0 : after ? clamp(1 - 0.22 * (sc.fireT - tr.tb), 0.4, 1) : clamp(sc.fireT / 0.5, 0, 1);
      a = [ds.core, m.rb(), m.ro(), sp.points[ds.points]]; b = [sc.fireT < 0 ? 0 : tr.W[i], sp.length[ds.length], sp.throat[ds.throat] / 2, sp.slot]; c = [1, burst ? 1 : 0, 0, sp.rc];
      d = [burst ? sc.boomT : -1, smoke, after ? 1 : 0, firing ? Math.min(sc.fireT, 20) : 0];
    } else if (view === 2) {
      const sp = sc.p.hybrid, dh = sc.hm.d, tr = sc.hfired, dm = sc.demo, r0 = sp.port[dh.port] / 2, shown = dm < 0 && (sc.phase === 'fire' || sc.showFired) && !!tr && sc.act === 'hybrid';
      lit = shown && firing && sc.fireT < tr!.tb ? 1 : 0; thrust = lit ? clamp(tr!.F[i] / (sp.cf * sp.pLimit * Math.PI * sp.throat * sp.throat / 4), 0, 1.3) : 0;
      let frac = !shown ? 1 : sc.phase === 'fire' ? 1 - (1 - tr!.oxLeft) * clamp(sc.fireT / tr!.tb, 0, 1) : tr!.oxLeft, rNow = !shown ? r0 : tr!.R[sc.phase === 'fire' ? i : tr!.R.length - 1], fired = shown && !lit && sc.fireT >= 0;
      if (dm >= 0) {   // the turn's last picture burns it for show (as grainDraw's drawBooster does)
        const u = clamp((dm - 0.14) / 0.86, 0, 1); lit = dm > 0.14 ? 1 : 0; thrust = lit ? (0.82 - 0.2 * u) * clamp((dm - 0.14) / 0.04, 0, 1) : 0; burn = 0.6 * lit;   // it burns for as long as the caption is up: never burnt out and dark under it
        frac = 1 - 0.9 * u; rNow = r0 + Math.max(0, sc.hm.web() - sp.wMin) * 0.8 * u; fired = false;
      }
      const through = shown && tr!.end === 'through' && (sc.phase !== 'fire' || sc.fireT >= tr!.tb);
      a = [sp.ports[dh.ports], rNow * WIDE, sp.length[dh.length], (sp.ox[dh.ox] / (sp.rhoOx * Math.PI * sp.rg * sp.rg)) * TANK]; b = [frac, fired ? 1 : 0, 0, through ? 1 : 0];
      c = [sp.rg * WIDE, (sp.throat / 2) * WIDE, sp.ring[dh.ports] * sp.rg * WIDE, 0];
    } else if (view === 7) {   // the last picture: the booster whole in the jet-engine cell; a puff of grey smoke, then its plume, then quiet
      const sp = sc.p.hybrid, dh = sc.hm.d, T = sc.signT, on = clamp((T - SIGN.lit) / 0.35, 0, 1) * clamp((SIGN.out - T) / 0.25, 0, 1), t0 = SIGN.lit - 0.7;
      lit = on > 0 ? 1 : 0; thrust = 0.78 * on; burn = 0.6 * on;
      a = [sp.ports[dh.ports], (sp.port[dh.port] / 2) * WIDE, sp.length[dh.length], (sp.ox[dh.ox] / (sp.rhoOx * Math.PI * sp.rg * sp.rg)) * TANK]; b = [1, 0, 1, 0];
      c = [sp.rg * WIDE, (sp.throat / 2) * WIDE, sp.ring[dh.ports] * sp.rg * WIDE, 0]; d = [0, clamp((T - t0) / 0.4, 0, 1) * clamp(1 - (T - SIGN.lit - 0.6) / 1.8, 0, 1), clamp((T - t0) / 2.6, 0, 1), 0];
    } else {
      const cs = sc.cast, on = !!cs && view === 3, pour = on && sc.phase === 'cast' && (cs!.poured > 0 || cs!.rate > 0.01);
      c = [on ? cs!.poured : 0, on && sc.phase === 'cast' ? cs!.gas * (1 - cs!.poured) : 0, sc.pouring ? 1 : 0, on ? clamp(cs!.trapped / 0.5, 0, 1) : 0];
      d = [on && sc.phase === 'cure' ? sc.day : 0, pour ? 1 : 0, pour ? cs!.rate : 0, view === 4 ? 1 : view === 5 ? 2 : view === 6 ? 3 : 0];
    }
    const m = this.m[view], k2 = 90 / (Math.hypot(VIEWS[2].at[0] - VIEWS[2].cam[0], VIEWS[2].at[1] - VIEWS[2].cam[1], VIEWS[2].at[2] - VIEWS[2].cam[2]) * this.m[2].tan);
    this.dx = view === 2 ? -sc.pan / k2 : 0;
    this.f = { k: [set, 0, burn, this.boom], s: [m.sx, m.sy, thrust, lit], a, b, c, d };
    if (view !== this.view) { this.eng.cut(); this.view = view; this.ci = view; }
  }
  present() {
    if (this.off) return;
    this.fit();
    const f = this.frame(); if (!f) return;
    // a lab picture in which nothing moves: once the filter has filled it, it stands (the cell and the stand always move: a lamp, a liquid, a sky)
    const g = f.grain!, key = g.k[0] === 0 ? `${this.ci}|${g.c}|${g.d}|${this.box.dataset.k}|${this.eng.canvas.width}` : '';
    if (key && key === this.key) this.still++; else this.still = 0; this.key = key;
    // a card over the level stops it too. A standing picture is still drawn once in ninety frames, and at once when the tab comes back: a browser may drop a canvas nobody draws to
    // Two things about the engine's governor and a standing picture. It is not left to stand until the governor has settled (a render scale of GOV_OK or the engine's ceiling, a frame time the governor would not raise the scale on once GOV_WARM frames have warmed the GPU, no timer at all, or GOV_WAIT frames): else it stands at whatever scale the level opened with.
    // And the lone frames drawn while it stands are not let near the governor: the GPU has clocked down between them, they time at twice what the same picture costs drawn every frame, and the governor would walk the scale down for the whole level.
    if (this.eng.gpuMs > 0) this.timed = true;
    const e = this.eng, cv = e.canvas, cap = Math.sqrt(1.1e6 / Math.max(1, cv.width * cv.height));   // the engine's own ceiling on the scale, for a big canvas
    const settled = e.scale >= Math.min(GOV_OK, cap * 0.99) || (e.gpuMs >= 7.5 && this.still > GOV_WARM) || (!this.timed && this.frames > 150) || this.still > GOV_WAIT, stand = this.still > 40 && settled;
    if (((overlayOpen() && this.frames > 40) || stand) && !this.grabFn && ++this.skip % 90) return;
    const lone = stand || (overlayOpen() && this.frames > 40), gov = lone ? [e.scale, e.quality, e.gpuMs] : undefined;
    e.render(f); this.frames++;
    if (gov) [e.scale, e.quality, e.gpuMs] = gov;
    if (this.grabFn) { const c = document.createElement('canvas'); c.width = this.eng.canvas.width; c.height = this.eng.canvas.height; c.getContext('2d')!.drawImage(this.eng.canvas, 0, 0); const g = this.grabFn; this.grabFn = undefined; g(c); }
  }
  frame(): Frame | undefined {
    const g = this.f; if (!g || this.view < 0) return undefined;
    const v = VIEWS[this.ci], m = this.m[this.ci], boom = this.boom, dx = this.ci === 2 ? this.dx : 0;
    return {
      time: this.t, cam: [v.cam[0] + dx, v.cam[1], v.cam[2]], look: [v.at[0] + dx, v.at[1], v.at[2]], fov: v.fov, roll: 0, shake: boom > 0.6 ? (boom - 0.6) * 0.02 : 0, alt: 0, travel: [0, 0], drop: 0, speed: [0, 0],
      sun: [0, 1, 0], body: [1, 0, 0, 0, 1, 0, 0, 0, 1], vel: [0, 1, 0], hot: 0, scorch: 0, glow: 0, rcs: [0, 0, 0, 0], chuteAxis: [0, 1, 0], drogue: 0, main: 0, splash: -1, s2: [0, 1, 0, 0], ship: null,
      exposure: v.exp, flash: 0, camM: [...m.r, ...m.u, ...m.f],
      grade: [0.36, 1.05, 1.0, 0.3], tone: this.view === 2 ? [[0.96, 0.98, 1.04, 0.01], [1.03, 1.0, 0.95, 0.3]] : [[0.94, 0.97, 1.06, 0.01], [1.05, 1.0, 0.93, 0.3]], lens: [0, 0, 0, 1],
      grain: g,
    };
  }
  /** For checking by hand: the 3D picture with the scene's own drawn over it, as a JPEG data URL. */
  shot(): Promise<string> {
    return new Promise((done) => {
      this.grabFn = (c) => (this.sc.game.renderer as any).snapshot((img: HTMLImageElement) => { const g = c.getContext('2d')!; g.drawImage(img, 0, 0, c.width, c.height); done(c.toDataURL('image/jpeg', 0.9)); });
    });
  }
}
