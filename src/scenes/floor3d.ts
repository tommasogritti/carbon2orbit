import Phaser from 'phaser';
import { overlayOpen } from '../core';
import { getEngine, Engine, Frame, V3 } from '../gfx3d/engine';
import { Group, group, hall, ANDON, ANDON_Y } from '../floor/set';
import { actors, headAt, Show, tugAt } from '../floor/actors';
import { AHEAD, RIGHT, UP } from '../floor/view';
import type { FloorSpec } from '../floor/model';
import { signs } from '../floor/atlas';

/** Solids as the shader reads them (gfx3d/floor.ts): two texels a group (its box, where its solids start, how many), then four a solid. */
export function pack(gs: Group[], rows?: number): Float32Array {
  const total = gs.length * 2 + gs.reduce((a, g) => a + g.p.length * 4, 0), d = new Float32Array((rows || Math.ceil(total / 1024)) * 4096); let q = gs.length * 2;
  if (total * 4 > d.length) throw new Error('floor3d: too many solids');
  const K = { box: 0, cx: 1, cy: 2, cz: 3, ball: 4 };
  gs.forEach((g, i) => { d.set([...g.lo, q, ...g.hi, g.p.length], i * 8); for (const p of g.p) { d.set([...p.c, K[p.k], ...p.h, p.m, ...p.col, p.yaw, ...(p.uv || [0, 0, 0, 0])], q * 4); q += 4; } });
  return d;
}
/** The samples each layer of light is given: the high-bays, the daylight, the rooms. */
const SPP = [300, 130, 150], FIRST = [120, 0, 40];
/** What the lamps say, in the picture: a colour for each state of a station. */
export const LAMP: Record<string, V3> = { wants: [2.6, 1.1, 0.06], working: [0.15, 0.7, 3.0], ready: [0.12, 2.4, 0.4], full: [3.2, 0.14, 0.06], idle: [0, 0, 0] };

/** Feed the Line drawn by the 3D renderer, for XG graphics (gfx3d/floor.ts), under Phaser's clear canvas, which keeps the words. */
export class Floor3D {
  eng: Engine; box!: HTMLDivElement; off = false; frames = 0; bakeMs = 0; private bg0: any; private grabFn?: (c: HTMLCanvasElement) => void; private done = [0, 0, 0];
  private show?: Show; private lamps: Record<string, string> = {}; private time = 0; private room: V3 = [1, 1, 1]; private lp = new Float32Array(32); private lc = new Float32Array(32);
  /** Builds the programs and starts on the hall's light: throws when the browser cannot. */
  constructor(private sc: Phaser.Scene, private sp: FloorSpec) {
    this.eng = getEngine(); this.eng.floor(); this.eng.setPlat(signs());
    this.light(this.size(sc.game.canvas.getBoundingClientRect()));
  }
  /** Hand the engine the hall, and start its light afresh, at a size in pixels. */
  private light([w, h]: [number, number], seed = 0) {
    const sp = this.sp, lanes = new Float32Array(32).fill(999); sp.lanes.slice(0, 8).forEach((l, i) => lanes.set([Math.min(l[0], l[2]), Math.min(l[1], l[3]), Math.max(l[0], l[2]), Math.max(l[1], l[3])], i * 4));
    const g = hall();
    this.mine = this.eng.setFloor(pack(g), g.length, lanes, w, h, seed); this.lit = [w, h]; this.done = this.done.map((d) => Math.min(d, seed)); this.band = 0;
  }
  private mine?: object; private slow = 0; private grew = 0; private was = 1;
  /** Let the hall go, unless another run's has taken its place. */
  drop() { this.eng.dropFloor(this.mine); }
  /** The first of the light, behind the loading card: a few samples a frame, so the card keeps moving. */
  *first(stop: () => boolean): Generator<number, void> { for (let l = 0; l < 3; l++) while (this.done[l] < FIRST[l] && !stop()) { const t = performance.now(); this.done[l] = this.eng.bakeFloor(l); this.eng.sync(); this.bakeMs = performance.now() - t; yield this.bakeMs; } }
  /** The rest of it while the level runs, the layer furthest behind first, until each has its share: a sample in as many bands as keep each to about half a frame, so that play stays even. */
  private more() {
    const now = performance.now(), gap = Math.min(100, now - this.last); this.last = now; this.gap += (gap - this.gap) * 0.1; this.best = Math.max(8, Math.min(this.best, this.gap));
    this.slow = this.gap > 30 ? this.slow + gap : 0; if (this.slow > 2500) this.done = [...SPP];   // a slow card: what light there is will do, and the engine may draw smaller
    this.eng.hold = this.baked < 0.999 && this.gap < 30; if (this.baked >= 0.999) return;
    if (this.band === 0) { let k = 1; for (let l = 0; l < 3; l++) { const q = this.done[l] / SPP[l]; if (q < k) { k = q; this.layer = l; } } this.bands = Math.max(1, Math.min(24, Math.ceil(this.bakeMs / (this.best * 0.5)))); }
    const n = this.eng.bakeFloor(this.layer, this.band, this.bands); this.band = (this.band + 1) % this.bands; if (this.band === 0) this.done[this.layer] = n;
  }
  private last = 0; private gap = 16; private best = 16.7; private layer = 0; private band = 0; private bands = 1; private lit: [number, number] = [0, 0];
  get baked() { return this.done.reduce((a, b) => a + b, 0) / SPP.reduce((a, b) => a + b, 0); }
  /** The scene has made everything: lay the canvas under Phaser's. */
  ready() {
    const sc = this.sc, box = (this.box = document.createElement('div')); box.id = 'gfx3d';
    box.style.cssText = 'position:absolute;z-index:-1;pointer-events:none;overflow:hidden;background:#000';
    this.eng.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block'; box.appendChild(this.eng.canvas);
    document.getElementById('stage')!.appendChild(box); this.fit(); this.was = this.eng.scale; this.eng.scale = Math.max(this.eng.scale, 1); this.eng.cut(); this.eng.setPatch(null);
    const r = sc.game.renderer as any; this.bg0 = r.config?.backgroundColor; if (r.config) r.config.backgroundColor = new Phaser.Display.Color(0, 0, 0, 0);
    sc.cameras.main.setBackgroundColor('rgba(0,0,0,0)'); sc.game.canvas.style.background = 'transparent';
    const draw = () => this.present(); sc.game.events.on('postrender', draw);
    sc.events.once('shutdown', () => { sc.game.events.off('postrender', draw); box.remove(); this.off = true; this.eng.hold = false; this.eng.scale = Math.min(this.was, this.eng.scale); this.drop(); if (r.config && this.bg0) r.config.backgroundColor = this.bg0; sc.game.canvas.style.background = ''; });
  }
  private fit() {
    const box = this.box, r = this.sc.game.canvas.getBoundingClientRect(), s = document.getElementById('stage')!.getBoundingClientRect(), key = `${r.left - s.left}|${r.top - s.top}|${r.width}|${r.height}`;
    if (this.grew && performance.now() - this.grew > 300) { this.grew = 0; this.light(this.size(r), 24); }   // full screen, a turned phone, a dragged edge: once it holds still, the light goes on from what there is, at the new size
    if (box.dataset.k === key) return; box.dataset.k = key; Object.assign(box.style, { left: r.left - s.left + 'px', top: r.top - s.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    const z = this.size(r); this.eng.resize(...z); this.grew = z[0] !== this.lit[0] || z[1] !== this.lit[1] ? performance.now() : 0;
  }
  /** The picture's size in pixels, and the baked light's: the same, so that one is read straight into the other. */
  private size(r: DOMRect): [number, number] { const dpr = Math.min(window.devicePixelRatio || 1, 2), k = Math.min(1, 1920 / Math.max(1, r.width * dpr)); return [Math.round(Math.max(320, r.width * dpr * k)), Math.round(Math.max(180, r.height * dpr * k))]; }
  /** What there is to see this step, and each station's lamp. */
  zoom: V3 = [0.5, 0.5, 1];
  set(show: Show, lamps: Record<string, string>, time: number, zoom: V3) { this.zoom = zoom; this.show = show; this.lamps = lamps; this.time = time; }
  present() {
    if (this.off || !this.show) return; this.fit(); this.more();
    if (overlayOpen() && this.frames > 40 && this.baked >= 1) return;   // a card is over the level and the light is finished: the picture stands still under it
    this.eng.render(this.frame(this.show)); this.frames++;
    if (this.grabFn) { const c = document.createElement('canvas'); c.width = this.eng.canvas.width; c.height = this.eng.canvas.height; c.getContext('2d')!.drawImage(this.eng.canvas, 0, 0); const g = this.grabFn; this.grabFn = undefined; g(c); }
  }
  frame(s: Show): Frame {
    const gs = actors(s, this.sp, true).map((a) => group(a.make().map((p) => ({ ...p, c: [p.c[0] + a.at[0], p.c[1] + a.at[1], p.c[2] + a.at[2]] as V3 }))));
    this.lp.fill(0); let k = 0; const lit = (p: V3, reach: number, c: V3, f = 1) => { if (k < 8) { this.lp.set([...p, reach], k * 4); this.lc.set([c[0] * f, c[1] * f, c[2] * f, 0], k * 4); k++; } }, t = this.time;
    const at: Record<string, number> = { full: 2, wants: 1, ready: 0, working: 0 }, glow: Group['p'] = [];
    for (const [id, [x, z]] of Object.entries(ANDON)) { const st = this.lamps[id] || 'idle', on = LAMP[st], beat = st === 'full' || st === 'ready' ? 0.75 + 0.25 * Math.sin(t * 6) : 1;
      ANDON_Y.forEach((y, i) => { const lit2 = st !== 'idle' && at[st] === i, dim: V3 = i === 2 ? [0.12, 0.01, 0.01] : i === 1 ? [0.12, 0.06, 0.005] : [0.01, 0.09, 0.03]; glow.push({ k: 'cy', c: [x, y, z], h: [0.1, 0.075, 0.1], yaw: 0, m: 5, col: lit2 ? [on[0] * 3 * beat, on[1] * 3 * beat, on[2] * 3 * beat] : dim }); });
      if (st !== 'idle') lit([x, 2.75, z + 0.35], 4.5, on, 0.55 * beat); }
    gs.push(group(glow));
    const R = s.st.rosie; if (R?.left > 0) { const u = 1 - R.left / R.time, x = headAt(R.left, R.time); void u; lit([x, 2.0, -10.9], 3.6, [1.5, 1.9, 2.4], 1.2); }
    if (s.x < 900) { const c = Math.cos(s.h), q = Math.sin(s.h), tow = !!this.sp.items[s.carry]?.long, [tx, , z] = tugAt(s, tow); lit([tx + c * 2.1, 0.5, z + q * 2.1], 2.6, [1.0, 0.92, 0.75], 0.55); lit([tx - c * 0.9 - q * 0.3, 2.4, z - q * 0.9 + c * 0.3], 3.2, [1.4, 0.55, 0.04], Math.max(0, Math.sin(t * 7)) * 0.8); }
    if (s.door > 0) { lit([s.dx - 3, 3.4, 3.2], 8, [2.2, 2.05, 1.8], s.door); lit([s.dx + 3.5, 3.4, 3.2], 8, [2.2, 2.05, 1.8], s.door); }   // light that goes with the rocket, so that its name reads all the way out
    s.fit.forEach((f, i) => { const a = f.age - 1.2; if (s.fitted[i] && a > 0 && a < 0.6) lit([f.x * 0.2, 2.2, 1.2], 6, [2.4, 2.0, 1.2], 1 - a / 0.6); });   // a part has gone home
    const want: V3 = [s.st.laminate?.left > 0 ? 1.1 : 0.7, R?.left > 0 ? 0.95 : 0.6, s.st.mech?.left > 0 ? 1.1 : 0.7]; this.room = this.room.map((v, i) => v + (want[i] - v) * 0.06) as V3;
    return {
      time: t, cam: [0, 0, 0], look: [...AHEAD] as V3, fov: 40, roll: 0, shake: 0, alt: 0, travel: [0, 0], drop: 0, speed: [0, 0], sun: [0, 1, 0], body: [1, 0, 0, 0, 1, 0, 0, 0, 1], vel: [0, 1, 0], hot: 0, scorch: 0, glow: 0, rcs: [0, 0, 0, 0], chuteAxis: [0, 1, 0], drogue: 0, main: 0, splash: -1, s2: [0, 1, 0, 0], ship: null,
      exposure: 0.97 - 0.1 * s.door, flash: 0, camM: [...RIGHT, ...UP, ...AHEAD], taa: [1.2, 0.12],
      grade: [0.18, 1.04, 1.0, 0.3], tone: [[0.95, 0.98, 1.06, 0.01], [1.04, 1.0, 0.94, 0.25]], lens: [0, 0, 0, 1],
      floor: { dyn: pack(gs, 4), n: gs.length, k: [0.92 - 0.44 * s.door, s.door, 1, s.door], room: this.room, zoom: [this.zoom[0], 1 - this.zoom[1], this.zoom[2]], lp: this.lp, lc: this.lc },
    };
  }
  /** For checking by hand: the 3D picture with the scene's own drawn over it, as a JPEG data URL. */
  shot(): Promise<string> { return new Promise((done) => { this.grabFn = (c) => (this.sc.game.renderer as any).snapshot((img: HTMLImageElement) => { const g = c.getContext('2d')!; g.drawImage(img, 0, 0, c.width, c.height); done(c.toDataURL('image/jpeg', 0.92)); }); }); }
}
