import Phaser from 'phaser';
import { overlayOpen } from '../core';
import { getEngine, Engine, Frame, V3, norm } from '../gfx3d/engine';
import type { GrainScene } from './Grain';

const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
/** A view: where the camera is, what it looks at, its field of view (degrees, vertical), and where on the screen (units) the point it looks at is put by the lens shift, clear of the HUD. */
interface View { cam: V3; at: V3; fov: number; to: [number, number]; exp: number }
const VIEWS: View[] = [
  { cam: [1.4, 1.5, 10.3], at: [0.1, 1.25, -2], fov: 40, to: [206, 77], exp: 0.92 },          // the lab, from well back through a long lens
  { cam: [0.56, 1.1, 0.95], at: [0.25, 0.9, 0], fov: 30, to: [200, 70], exp: 0.95 },          // the cell: close on the motor, a little from its nozzle's side and above
  { cam: [0.5, 1.16, 2.0], at: [-0.33, 1.0, 0], fov: 38, to: [206, 68], exp: 0.85 },          // the stand: close on the fuel grain and the nozzle, nearly side-on, the horizon in the picture
  { cam: [-0.3, 1.62, 1.5], at: [-0.45, 1.16, -1.6], fov: 42, to: [186, 76], exp: 0.8 },          // the lab again, close on the bench for the cast: the bell jar, the pump, the mould
];
/** Things in the lab the scene asks about, metres (gfx3d/grain.ts labMap): where Peter stands, the rocket pack on the shelf (the egg), and the foot of the mould on the casting stand. */
const PETER: V3 = [1.55, 0, -0.95], PETER_SAFE: V3 = [1.7, 0, -0.95], PACK: V3 = [-0.75, 1.77, -2.48], MOULD: V3 = [0.3, 0.945, -1.6];

/**
 * The grey bar drawn by the 3D renderer, for XG graphics (gfx3d/grain.ts), under Phaser's clear canvas, which keeps the
 * HUD, the section through the grain, Peter, and his gloved hand and the beaker while he casts.
 *
 * Three sets and four cameras, none of which moves: the laboratory from well back (the turn's picture too), the same
 * room close on the bench while casting and curing, the test cell with the motor cut away along its length, and the
 * stand with the booster cut away. The rules hand over the design, how far it has burnt and how hard it burns; the
 * picture is shifted on the lens so that what matters sits where the HUD is not. The scene asks where things are on the
 * screen (`peter`, `pack`, `mould`) to put its own drawings on them.
 */
export class Grain3D {
  eng: Engine; box!: HTMLDivElement; off = false; frames = 0; bg0: any; view = -1; t = 0;
  /** Which camera is on: 0 the lab, 1 the cell, 2 the stand, 3 the lab's bench close up (while casting and curing). */
  ci = 0;
  private sc: GrainScene; private grabFn?: (c: HTMLCanvasElement) => void; private f?: NonNullable<Frame['grain']>; private boom = 0;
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
  /** Where a point of a view's set is on the screen (units), and how many units a metre is there. */
  project(view: number, P: V3) {
    const v = VIEWS[view], m = this.m[view], d = [P[0] - v.cam[0], P[1] - v.cam[1], P[2] - v.cam[2]], z = d[0] * m.f[0] + d[1] * m.f[1] + d[2] * m.f[2];
    const px = (d[0] * m.r[0] + d[1] * m.r[1] + d[2] * m.r[2]) / z / m.tan - m.sx, py = (d[0] * m.u[0] + d[1] * m.u[1] + d[2] * m.u[2]) / z / m.tan - m.sy;
    return { x: 160 + px * 90, y: 90 - py * 90, k: 90 / (z * m.tan) };
  }
  /** The lab's places on the screen: Peter's feet (at the bench, or by the safe in the turn; none in the close-up), the egg, the mould's foot. */
  peter(safe = false) { return this.ci === 0 ? this.project(0, safe ? PETER_SAFE : PETER) : undefined; }
  pack() { const p = this.project(this.ci === 3 ? 3 : 0, PACK); return { x: p.x, y: p.y, r: 0.36 * p.k }; }
  mould() { return this.project(this.ci === 3 ? 3 : 0, MOULD); }
  /** The rules' state this step, as the shader wants it. */
  set(sc: GrainScene, view: number, burn: number) {
    this.t = sc.t; this.boom = sc.boomT >= 0 ? Math.max(0, 1 - sc.boomT / 1.4) : 0;
    const firing = sc.phase === 'fire' && sc.fireT >= 0, i = sc.fireIdx();
    let a: [number, number, number, number] = [0, 0, 0, 0], b: [number, number, number, number] = [0, 0, 0, 0], c: [number, number, number, number] = [0, 0, 0, 0], thrust = 0, lit = 0;
    if (view === 1) {
      const sp = sc.p.solid, m = sc.sm, d = m.d, tr = sc.fired!, burst = sc.boomT >= 0;
      lit = firing && sc.fireT <= tr.tb && !burst ? 1 : 0; thrust = lit ? clamp(tr.F[i] / sp.band.hi, 0, 1.4) : 0;
      a = [d.core, m.rb(), m.ro(), sp.points[d.points]]; b = [sc.fireT < 0 ? 0 : tr.W[i], sp.length[d.length], sp.throat[d.throat] / 2, sp.slot]; c = [1, burst ? 1 : 0, 0, sp.rc];
    } else if (view === 2) {
      const sp = sc.p.hybrid, d = sc.hm.d, tr = sc.hfired, shown = (sc.phase === 'fire' || sc.showFired || sc.phase === 'sign') && !!tr;
      lit = firing && sc.fireT < tr!.tb ? 1 : 0; thrust = lit ? clamp(tr!.F[i] / (sp.cf * sp.pLimit * Math.PI * sp.throat * sp.throat / 4), 0, 1.3) : 0;
      const frac = !shown ? 1 : sc.phase === 'fire' ? 1 - (1 - tr!.oxLeft) * clamp(sc.fireT / tr!.tb, 0, 1) : tr!.oxLeft, rNow = !shown ? sp.port[d.port] / 2 : tr!.R[sc.phase === 'fire' ? i : tr!.R.length - 1];
      const through = shown && tr!.end === 'through' && (sc.phase !== 'fire' || sc.fireT >= tr!.tb);
      a = [sp.ports[d.ports], rNow, sp.length[d.length], sp.ox[d.ox] / (sp.rhoOx * Math.PI * sp.rg * sp.rg)]; b = [frac, shown && !lit ? 1 : 0, 0, through ? 1 : 0]; c = [sp.rg, sp.throat / 2, 0, 0];
    } else { const cs = sc.cast, on = !!cs && sc.act === 'solid' && (sc.phase === 'cast' || sc.phase === 'cure'); c = [on ? cs!.poured : 0, on && sc.phase === 'cast' ? cs!.gas * (1 - cs!.poured) : 0, sc.pouring ? 1 : 0, on ? clamp(cs!.trapped / 1.2, 0, 1) * cs!.poured : 0]; }
    const ci = view === 0 && sc.act === 'solid' && (sc.phase === 'cast' || sc.phase === 'cure') ? 3 : view, m = this.m[ci];
    this.f = { k: [view, 0, burn, this.boom], s: [m.sx, m.sy, thrust, lit], a, b, c };
    if (ci !== this.ci || view !== this.view) { this.eng.cut(); this.view = view; this.ci = ci; }
  }
  present() {
    if (this.off) return;
    this.fit();
    if (overlayOpen() && this.frames > 40) return; // a card is over the level: the picture stands still under it
    const f = this.frame(); if (!f) return;
    this.eng.render(f); this.frames++;
    if (this.grabFn) { const c = document.createElement('canvas'); c.width = this.eng.canvas.width; c.height = this.eng.canvas.height; c.getContext('2d')!.drawImage(this.eng.canvas, 0, 0); const g = this.grabFn; this.grabFn = undefined; g(c); }
  }
  frame(): Frame | undefined {
    const g = this.f; if (!g || this.view < 0) return undefined;
    const v = VIEWS[this.ci], m = this.m[this.ci], boom = this.boom;
    return {
      time: this.t, cam: v.cam, look: v.at, fov: v.fov, roll: 0, shake: boom > 0.6 ? (boom - 0.6) * 0.02 : 0, alt: 0, travel: [0, 0], drop: 0, speed: [0, 0],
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
