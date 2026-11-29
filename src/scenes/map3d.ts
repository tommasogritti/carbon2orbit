import Phaser from 'phaser';
import { W, H, overlayOpen } from '../core';
import { D, S, MAPW, MAPH, drawMap } from '../art';
import { sheet } from '../hifi';
import { landFields, coastFields, landReady, landStep } from '../looks/map';
import { getEngine, Engine, Frame, V3, MapTex } from '../gfx3d/engine';
import type { MapScene } from './Map';

const DEG = Math.PI / 180, clamp = Phaser.Math.Clamp;
/** km to the chart unit (Aotearoa is drawn true to shape at about this scale), the planet's radius, and chart units to the radian. */
const K = 6.2, RG = 6360, CPR = RG / K;
/** The chart point that lies at longitude and latitude 0: its middle. */
const U0 = MAPW / 2, V0 = MAPH / 2;
/** km of ground to the HD look's unit of height; the shell the relief stands in, km; how much steeper the light makes the slopes. */
const HS = 5.5, HMAX = 7.5, BUMP = 1.6;
/** The plain map draws space above this line of the chart: what stands above it is drawn in the sky. */
const SKY = 150;
/** How the main camera shows the map (Map.ts): screen pixels to the unit. */
const ZOOM = 2.5, PX = W * D, PY = H * D;

type V = [number, number, number];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm = (a: V): V => mul(a, 1 / (Math.hypot(a[0], a[1], a[2]) || 1));
/** Where a chart point is on the planet (a unit vector), and its east, up and south there. */
function frameAt(u: number, v: number): [V, V, V] {
  const lon = (u - U0) / CPR, lat = -(v - V0) / CPR, cl = Math.cos(lat), sl = Math.sin(lat), co = Math.cos(lon), so = Math.sin(lon);
  return [[co, 0, -so], [cl * so, sl, cl * co], [sl * so, -cl, sl * co]];
}

/** Whether the 3D map can be made at once: its land takes about half a second to work out, the first time. */
export const map3dReady = landReady;
/** Work on the 3D map's land for about `ms` milliseconds; true once it can be made at once. */
export const prepare3d = landStep;

/** Draws into a canvas as the map's trails are drawn into Phaser's graphics (Map.ts), so they can be painted on the chart. */
export interface Painter { fillStyle(color: number, alpha?: number): Painter; fillCircle(x: number, y: number, r: number): Painter }
type Thing = Phaser.GameObjects.GameObject & { x: number; y: number; scaleX: number; scaleY: number; visible: boolean };
type Pt = { x: number; y: number };

/**
 * The world map drawn by the game's own 3D renderer (src/gfx3d), for XG graphics: the chart seen from orbit, with the
 * planet's air, cloud and sea over it. The scene keeps everything else: its nodes, trails, marker and tags are its own,
 * in chart units, and its HUD is untouched. Each frame this places the camera over the marker, and for the moment the
 * scene is drawn moves each of its things to where its point of the chart is seen (and puts it back afterwards, so the
 * scene's tweens and walks never know). The trails, names and pins are painted on the chart itself.
 * The 3D picture is drawn under Phaser's canvas, which is left clear while the map is shown.
 */
export class Map3D {
  eng: Engine; box!: HTMLDivElement; paintC: HTMLCanvasElement; pc: CanvasRenderingContext2D; hgt: Float32Array; tw: number; th: number; cw: number;
  things: { o: Thing; lift: number }[] = []; lifts = new Map<Phaser.GameObjects.GameObject, number>(); saved: number[] = [];
  t = 0; last = -1; sky = 0; tu: number; tv: number; f?: Frame; off = false; frames = 0; ms = 0;
  /** The camera: height (km), how far below the horizontal it looks, vertical field of view (degrees). */
  alt = 380; pitch = 31 * DEG; fov = 36;
  prev?: { tr: [number, number]; alt: number };
  // what the last frame's camera was, to place the scene's things
  camW: V = [0, 0, 0]; ax: [V, V, V] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]; rt: V = [1, 0, 0]; up: V = [0, 1, 0]; fw: V = [0, 0, 1]; tan = 1; dT = 1; horY = 0;
  bg0: any;
  /** The trails to the nodes in the sky (skyTrail()), drawn where they are seen each frame rather than painted on the chart. */
  trails: { a: Pt; b: Pt; col: number; alpha: number; r: number }[] = []; trailG: Phaser.GameObjects.Graphics;
  constructor(public sc: MapScene, at: { x: number; y: number }) {
    const t0 = performance.now();
    this.eng = getEngine();
    this.tu = at.x; this.tv = Math.max(at.y, SKY + 40);
    // the land: its colour, and its height in km with the sea below zero, so the coast is where the height crosses it
    const L = landFields(), n = L.w * L.h, hgt = (this.hgt = new Float32Array(n)), hl = new Float32Array(n * 2), CW = (this.cw = L.w / L.R); this.tw = L.w; this.th = L.h; // CW: the land reaches past the chart's east edge
    for (let i = 0; i < n; i++) { const a = L.alb[i * 4 + 3] / 255; hgt[i] = -0.4 + (Math.max(L.hgt[i] * HS, 0.04) + 0.4) * a; hl[i * 2] = hgt[i]; hl[i * 2 + 1] = L.lake[i] / 255; }
    const { near, far } = coastFields(), coast = new Uint8Array(CW * MAPH * 2);
    for (let i = 0; i < CW * MAPH; i++) { coast[i * 2] = Math.round(near[i] * 255); coast[i * 2 + 1] = Math.round(far[i] * 255); }
    // what is painted on the chart: the names, pins and compass of the plain map (not those in its sky), and the names of the lands only this map has; the trails follow (painter())
    this.paintC = sheet(CW, MAPH, L.R, (c) => { c.save(); c.beginPath(); c.rect(0, SKY, CW, MAPH - SKY); c.clip(); drawMap(c, MAPW, MAPH, 4 | 64); c.restore(); });
    this.pc = this.paintC.getContext('2d')!;
    this.tex = { w: L.w, h: L.h, alb: L.alb, hgt: hl, cw: CW, ch: MAPH, coast, paint: this.paintC };
    // the Moon and Mars, as the plain map draws them, to hang in the sky
    for (const [key, x, y, w, h] of [['x3_moon', 430, 60, 64, 60], ['x3_mars', 764, 32, 40, 40]] as [string, number, number, number, number][]) {
      if (!sc.textures.exists(key)) sc.textures.addCanvas(key, sheet(w, h, D, (c) => { c.translate(w / 2 - x, h / 2 - y); drawMap(c, MAPW, MAPH, 2 | 4); }));
      sc.add.image(x, y, key).setScale(S).setDepth(1);
    }
    this.trailG = sc.add.graphics().setDepth(2.5); // over the rings, under the nodes
    this.ms = performance.now() - t0;
  }
  tex: MapTex;
  /** Something placed in chart units whose y is partly a screen offset above its node (a tag, a check mark): by how much. */
  lift<G extends Phaser.GameObjects.GameObject>(o: G, dy: number) { this.lifts.set(o, dy); return o; }
  /** The trails, painted on the chart: smaller dots than the plain map's (the camera comes closer than it does), and without their drop shadows (the sun lights this ground). */
  painter(): Painter {
    let shade = false;
    const c = this.pc, p: Painter = {
      fillStyle: (col, a = 1) => { shade = col === 0x0b0c12; c.fillStyle = `rgba(${(col >> 16) & 255},${(col >> 8) & 255},${col & 255},${a})`; return p; },
      fillCircle: (x, y, r) => { if (!shade) { c.beginPath(); c.arc(x, y, r * 0.5, 0, Math.PI * 2); c.fill(); } return p; },
    };
    return p;
  }
  /**
   * A trail with an end in the sky: it is not painted on the chart (whose sky is not ground), but drawn each frame from
   * where its ends are seen, rising from the ground like a launch, straight up and then over to the node above the
   * horizon. False, and nothing taken, when both its ends are on the ground.
   */
  skyTrail(a: Pt, b: Pt, col: number, alpha: number, r = 0.95) {
    if (a.y >= SKY && b.y >= SKY) return false;
    this.trails.push({ a, b, col, alpha, r }); return true;
  }
  /** The scene has made everything: hand the engine the chart, and start drawing. `things` is everything the main camera shows. */
  ready(things: Phaser.GameObjects.GameObject[]) {
    const sc = this.sc, t0 = performance.now();
    this.eng.setMap(this.tex);
    for (const o of things) if (o !== this.trailG && 'x' in o && 'scaleX' in o) this.things.push({ o: o as Thing, lift: this.lifts.get(o) || 0 });
    const box = (this.box = document.createElement('div')); box.id = 'gfx3d';
    box.style.cssText = 'position:absolute;z-index:-1;pointer-events:none;overflow:hidden;background:#05060c'; // under Phaser's canvas
    this.eng.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block'; box.appendChild(this.eng.canvas);
    document.getElementById('stage')!.appendChild(box); this.fit(); this.eng.cut(); this.eng.setPatch(null);
    const r = sc.game.renderer as any; this.bg0 = r.config?.backgroundColor; if (r.config) r.config.backgroundColor = new Phaser.Display.Color(0, 0, 0, 0);
    sc.game.canvas.style.background = 'transparent';
    const place = () => this.place(), back = () => this.restore(), draw = () => this.present();
    sc.events.on('prerender', place); sc.events.on('render', back); sc.game.events.on('postrender', draw);
    sc.events.once('shutdown', () => {
      sc.events.off('prerender', place); sc.events.off('render', back); sc.game.events.off('postrender', draw);
      box.remove(); this.off = true; if (r.config && this.bg0) r.config.backgroundColor = this.bg0; sc.game.canvas.style.background = '';
    });
    this.ms += performance.now() - t0;
    (window as any).__map3d = this; // for checking it by hand: the timings, the camera
  }
  fit() {
    const box = this.box, r = this.sc.game.canvas.getBoundingClientRect(), s = document.getElementById('stage')!.getBoundingClientRect();
    const key = `${r.left - s.left}|${r.top - s.top}|${r.width}|${r.height}`;
    if (box.dataset.k === key) return;
    box.dataset.k = key; Object.assign(box.style, { left: r.left - s.left + 'px', top: r.top - s.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    const dpr = Math.min(window.devicePixelRatio || 1, 2), k = Math.min(1, 2560 / Math.max(1, r.width * dpr));
    this.eng.resize(Math.max(320, r.width * dpr * k), Math.max(180, r.height * dpr * k));
  }
  /** How high the ground stands at a chart point, km (0 at sea). */
  ground(u: number, v: number) {
    const R = this.tw / this.cw, x = clamp(u * R, 0, this.tw - 1.001), y = clamp(v * R, 0, this.th - 1.001), xi = x | 0, yi = y | 0, fx = x - xi, fy = y - yi, i = yi * this.tw + xi, h = this.hgt;
    return Math.max(0, h[i] * (1 - fx) * (1 - fy) + h[i + 1] * fx * (1 - fy) + h[i + this.tw] * (1 - fx) * fy + h[i + this.tw + 1] * fx * fy);
  }
  /** Follow the marker, and set up this frame's camera. */
  step() {
    const sc = this.sc, now = sc.time.now, dt = this.last < 0 ? 1 / 60 : clamp((now - this.last) / 1000, 1e-3, 0.1); this.last = now; this.t += dt;
    const m = sc.marker, gu = m.x, gv = Math.max(m.y + 5, SKY + 40), k = 1 - Math.exp(-dt * 5); // the marker's feet stand 5 units above its node
    this.tu += (gu - this.tu) * k; this.tv += (gv - this.tv) * k;
    const up = 1 - Phaser.Math.SmoothStep(m.y + 5, SKY - 25, SKY + 15); this.sky += (up - this.sky) * (1 - Math.exp(-dt * 3)); // a node in the sky: the camera looks up to it
    const back = this.alt / Math.tan(this.pitch) / K, cu = this.tu, cv = this.tv + back, ax = (this.ax = frameAt(cu, cv)), [E, U, Sz] = ax;
    const camW = (this.camW = mul(U, RG + this.alt)), tgt = mul(frameAt(this.tu, this.tv)[1], RG + this.ground(this.tu, this.tv)), rel = sub(tgt, camW);
    const at: V = norm([dot(rel, E), dot(rel, U), dot(rel, Sz)]), side = norm(cross(at, [0, 1, 0])), a = this.sky * 24 * DEG;
    const fw = (this.fw = norm(sub(mul(at, Math.cos(a)), mul(cross(at, side), Math.sin(a))))), look: V3 = mul(fw, 1e6), rt = (this.rt = norm(cross(fw, [0, 1, 0]))); this.up = cross(rt, fw); this.tan = Math.tan((this.fov * DEG) / 2);
    this.dT = Math.hypot(rel[0], rel[1], rel[2]);
    const dip = Math.acos(RG / (RG + this.alt)), above = -dip - Math.asin(fw[1]); this.horY = (PY / 2 - (Math.tan(above) / this.tan) * (PY / 2)) / ZOOM; // where the horizon is on the screen, in the main camera's units
    const tr: [number, number] = [cu * K - 600, cv * K - 900], p = this.prev || { tr, alt: this.alt };
    this.prev = { tr, alt: this.alt };
    this.f = {
      time: this.t, cam: [0, 0, 0], look, fov: this.fov, roll: 0, shake: 0, alt: this.alt, travel: tr,
      drop: (-(this.alt - p.alt) * 1000) / dt, speed: [(tr[0] - p.tr[0]) / dt, (tr[1] - p.tr[1]) / dt],
      sun: norm([-0.5, 0.62, -0.6]), body: [1, 0, 0, 0, 1, 0, 0, 0, 1], vel: [0, 1, 0], hot: 0, scorch: 0, glow: 0, rcs: [0, 0, 0, 0],
      chuteAxis: [0, 1, 0], drogue: 0, main: 0, splash: -1, s2: [0, 1, 0, 0], ship: null, exposure: 0.34, flash: 0,
      grade: [0.3, 1.16, 1, 0.3],
      map: { globe: [...E, ...U, ...Sz], chart: [U0, V0, CPR, K], size: [this.cw, MAPH, HMAX, BUMP], paint: [2.6, 0, 0, 0], wx: [0.3, 0.6, 0, 0] },
    };
  }
  /** Where a chart point (at a height, km) is seen: in the main camera's units, and how much nearer or farther than the marker it is. */
  project(u: number, v: number, h: number) {
    const p = sub(mul(frameAt(u, v)[1], RG + h), this.camW), [E, U, Sz] = this.ax, q: V = [dot(p, E), dot(p, U), dot(p, Sz)];
    const z = dot(q, this.fw); if (z < 1) return undefined;
    return { x: (PX / 2 + (dot(q, this.rt) / (z * this.tan)) * (PY / 2)) / ZOOM, y: (PY / 2 - (dot(q, this.up) / (z * this.tan)) * (PY / 2)) / ZOOM, k: clamp(this.dT / z, 0.72, 1.3) };
  }
  /** Where a chart point is seen: on the ground, or, above the chart's sky line, in the plain map's sky fitted into what the camera sees over the horizon. */
  seen(u: number, v: number) {
    if (v >= SKY) return this.project(u, v, this.ground(u, v));
    const s = this.project(u, SKY, 0);
    return s && { x: s.x, y: this.horY - 4 - ((SKY - v) / SKY) * Math.max(this.horY - 26, 6), k: 1 };
  }
  /** Just before the scene is drawn: move its things to where they are seen, and draw the trails to the sky between them. */
  place() {
    if (this.off) return;
    this.step();
    const sv = this.saved; sv.length = 0;
    for (const { o, lift } of this.things) {
      sv.push(o.x, o.y, o.scaleX, o.scaleY, o.visible ? 1 : 0);
      const s = this.seen(o.x, o.y - lift);
      if (!s) { o.visible = false; continue; }
      o.x = s.x; o.y = s.y + lift * s.k; o.scaleX *= s.k; o.scaleY *= s.k;
    }
    const g = this.trailG.clear();
    for (const { a, b, col, alpha, r } of this.trails) {
      const pa = this.seen(a.x, a.y), pb = this.seen(b.x, b.y); if (!pa || !pb) continue;
      // from the end on the ground (if one is) straight up, then over toward the end in the sky; between two in the sky, a low arch
      const up = a.y >= SKY ? [pa, pb] : b.y >= SKY ? [pb, pa] : undefined, [p, q] = up || [pa, pb];
      const c = up ? { x: p.x, y: q.y + (p.y - q.y) * 0.3 } : { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 - Math.hypot(q.x - p.x, q.y - p.y) * 0.12 };
      const at = (t: number) => { const u = 1 - t; return { x: u * u * p.x + 2 * u * t * c.x + t * t * q.x, y: u * u * p.y + 2 * u * t * c.y + t * t * q.y }; };
      let len = 0; for (let k = 1, o: Pt = p; k <= 16; k++) { const n = at(k / 16); len += Math.hypot(n.x - o.x, n.y - o.y); o = n; }
      const n = Math.max(3, Math.round(len / 4.5)); // about as far apart as the dots painted on the ground
      for (let k = 1; k < n; k++) {
        const t = k / n, d = at(t), sz = p.k + (q.k - p.k) * t;
        g.fillStyle(col, alpha * 0.22).fillCircle(d.x, d.y, 2.1 * r * sz); g.fillStyle(col, alpha).fillCircle(d.x, d.y, 0.9 * r * sz);
      }
    }
  }
  /** Just after: put them back, for the scene's own logic and tweens. */
  restore() {
    const sv = this.saved; if (!sv.length) return;
    this.things.forEach(({ o }, i) => { o.x = sv[i * 5]; o.y = sv[i * 5 + 1]; o.scaleX = sv[i * 5 + 2]; o.scaleY = sv[i * 5 + 3]; o.visible = !!sv[i * 5 + 4]; });
    sv.length = 0;
  }
  present() {
    if (this.off || !this.f) return;
    this.fit();
    if (overlayOpen() && this.frames > 40) return; // a card is over the map: the picture stands still under it
    this.eng.render(this.f); this.frames++;
  }
}
